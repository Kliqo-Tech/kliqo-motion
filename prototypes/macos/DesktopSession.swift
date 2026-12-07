import AppKit
import AVFoundation
import IOKit.ps

enum PerformanceProfile: String, Decodable {
    case economy, balanced, performance

    var frameLimit: Int32? {
        switch self {
        case .economy: 15
        case .balanced: 30
        case .performance: nil
        }
    }

    var renderScale: Float {
        switch self {
        case .economy: 0.5
        case .balanced: 0.75
        case .performance: 1
        }
    }

}

struct DesktopPolicy: Decodable {
    var profile: PerformanceProfile = .performance
    var pauseOnBattery = false
    var pauseOnFullScreen = false
    var pauseOnLock = true
    var monitor: UInt32?
    var startPaused: Bool?
}

private extension NSScreen {
    var displayID: UInt32? {
        (deviceDescription[NSDeviceDescriptionKey("NSScreenNumber")] as? NSNumber)?.uint32Value
    }
}

struct DisplayDetails: Encodable {
    let id: UInt32
    let name: String
    let x: Int
    let y: Int
    let width: Int
    let height: Int
    let scale: Double

    @MainActor static func connected() -> [Self] {
        NSScreen.screens.compactMap { screen in
            guard let id = screen.displayID else { return nil }
            // Coordenadas globais com origem no canto superior esquerdo.
            let origin = CGDisplayBounds(id).origin
            return Self(id: id, name: screen.localizedName, x: Int(origin.x), y: Int(origin.y),
                        width: Int(screen.frame.width),
                        height: Int(screen.frame.height), scale: screen.backingScaleFactor)
        }
    }
}

@MainActor
final class ManagedDesktop {
    private struct Playback {
        let media: any MediaBackend
        let window: DesktopWindow
    }

    private let url: URL
    private let range: LoopRange?
    private let fit: WallpaperFit
    private let adjustments: WallpaperAdjustments
    private let policy: DesktopPolicy
    private var displays: [UInt32: Playback] = [:]
    private var observers: [(NotificationCenter, NSObjectProtocol)] = []
    private var lockObservers: [NSObjectProtocol] = []
    private var timer: Timer?
    private var updating = false
    private var topologyChanged = true
    private var sleeping = false
    private var displaysAsleep = false
    private var screenLocked = false
    private var inactiveSession = false
    private var manualPause = false

    init(url: URL, range: LoopRange?, fit: WallpaperFit, adjustments: WallpaperAdjustments, policy: DesktopPolicy) {
        self.url = url
        self.range = range
        self.fit = fit
        self.adjustments = adjustments
        self.policy = policy
        self.manualPause = policy.startPaused ?? false
    }

    func start() async throws {
        try await refreshDisplays()
        guard !displays.isEmpty else { throw PrototypeError.missingScreen }
        let workspace = NSWorkspace.shared.notificationCenter
        observe(.default, NSApplication.didChangeScreenParametersNotification) { $0.topologyChanged = true }
        observe(workspace, NSWorkspace.willSleepNotification) { $0.sleeping = true }
        observe(workspace, NSWorkspace.didWakeNotification) { $0.sleeping = false; $0.topologyChanged = true }
        observe(workspace, NSWorkspace.screensDidSleepNotification) { $0.displaysAsleep = true }
        observe(workspace, NSWorkspace.screensDidWakeNotification) { $0.displaysAsleep = false }
        observe(workspace, NSWorkspace.sessionDidResignActiveNotification) { $0.inactiveSession = true }
        observe(workspace, NSWorkspace.sessionDidBecomeActiveNotification) { $0.inactiveSession = false }
        let distributed = DistributedNotificationCenter.default()
        for (name, locked) in [("com.apple.screenIsLocked", true), ("com.apple.screenIsUnlocked", false)] {
            lockObservers.append(distributed.addObserver(forName: Notification.Name(name), object: nil, queue: .main) { [weak self] _ in
                MainActor.assumeIsolated {
                    self?.screenLocked = locked
                    self?.updatePlayback()
                }
            })
        }
        let timer = Timer(timeInterval: 1, repeats: true) { [weak self] _ in
            MainActor.assumeIsolated { self?.tick() }
        }
        self.timer = timer
        RunLoop.main.add(timer, forMode: .common)
        updatePlayback()
    }

    private func observe(_ center: NotificationCenter, _ name: Notification.Name,
                         action: @escaping @MainActor @Sendable (ManagedDesktop) -> Void) {
        let token = center.addObserver(forName: name, object: nil, queue: .main) { [weak self] _ in
            MainActor.assumeIsolated {
                if let self {
                    action(self)
                    self.updatePlayback()
                }
            }
        }
        observers.append((center, token))
    }

    func setManualPause(_ pause: Bool) {
        manualPause = pause
        updatePlayback()
    }

    func stop() {
        timer?.invalidate()
        for (center, token) in observers { center.removeObserver(token) }
        for token in lockObservers { DistributedNotificationCenter.default().removeObserver(token) }
        observers.removeAll()
        lockObservers.removeAll()
        for playback in displays.values {
            playback.window.close()
            playback.media.stop()
        }
        displays.removeAll()
    }

    private func tick() {
        updatePlayback()
        if displays.values.contains(where: { $0.media.failed }) {
            exit(EXIT_FAILURE)
        }
        guard topologyChanged, !updating, !sleeping else { return }
        Task {
            do { try await refreshDisplays() }
            catch { topologyChanged = true }
        }
    }

    private func refreshDisplays() async throws {
        guard !updating else { return }
        updating = true
        topologyChanged = false
        defer { updating = false }
        let screens = NSScreen.screens.filter { screen in
            guard let id = screen.displayID else { return false }
            return policy.monitor == nil || policy.monitor == id
        }
        let connected = Set(screens.compactMap(\.displayID))
        for id in Array(displays.keys) where !connected.contains(id) {
            if let playback = displays.removeValue(forKey: id) {
                playback.window.close()
                playback.media.stop()
            }
        }
        for screen in screens {
            guard let id = screen.displayID else { continue }
            if let playback = displays[id] {
                playback.window.move(to: screen)
                continue
            }
            let media: any MediaBackend = url.pathExtension.lowercased() == "gif" ? AnimatedGIF() : SilentMovie()
            try await media.prepare(url: url, range: range, adjustments: adjustments, profile: policy.profile)
            fit.configure(media.layer)
            let window = DesktopWindow(desktop: true, adjustments: adjustments, screen: screen)
            try window.attach(media.layer)
            media.play()
            do {
                let deadline = ContinuousClock.now + .seconds(8)
                while !media.isReadyForDisplay {
                    guard !media.failed, ContinuousClock.now < deadline else { throw PrototypeError.playbackFailed }
                    try await Task.sleep(for: .milliseconds(25))
                }
                displays[id] = Playback(media: media, window: window)
            } catch {
                window.close()
                media.stop()
                throw error
            }
        }
        updatePlayback()
    }

    private func updatePlayback() {
        let battery = policy.pauseOnBattery && onBattery()
        let fullscreen = policy.pauseOnFullScreen ? fullscreenDisplays() : []
        for (id, playback) in displays {
            if manualPause || sleeping || displaysAsleep || battery || fullscreen.contains(id)
                || (policy.pauseOnLock && (screenLocked || inactiveSession)) {
                playback.media.pause()
            } else {
                playback.media.play()
            }
        }
    }

    private func onBattery() -> Bool {
        guard let info = IOPSCopyPowerSourcesInfo()?.takeRetainedValue(),
              let source = IOPSGetProvidingPowerSourceType(info)?.takeUnretainedValue()
        else { return false }
        return source as String == kIOPSBatteryPowerValue
    }

    private func fullscreenDisplays() -> Set<UInt32> {
        guard let pid = NSWorkspace.shared.frontmostApplication?.processIdentifier,
              let windows = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID)
                as? [[String: Any]]
        else { return [] }
        let bounds = windows.compactMap { window -> CGRect? in
            guard window[kCGWindowOwnerPID as String] as? pid_t == pid,
                  window[kCGWindowLayer as String] as? Int == 0,
                  let values = window[kCGWindowBounds as String] as? [String: Any]
            else { return nil }
            return CGRect(dictionaryRepresentation: values as CFDictionary)
        }
        return Set(displays.keys.filter { id in
            let screen = CGDisplayBounds(id)
            return bounds.contains { window in
                abs(screen.minX - window.minX) <= 2 && abs(screen.minY - window.minY) <= 2
                    && abs(screen.width - window.width) <= 2 && abs(screen.height - window.height) <= 2
            }
        })
    }
}
