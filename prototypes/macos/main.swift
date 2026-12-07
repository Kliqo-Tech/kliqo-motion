import AppKit
import AVFoundation
import UniformTypeIdentifiers

struct LoopRange {
    let start: CMTime
    let end: CMTime

    init(startMs: Int64, endMs: Int64) throws {
        guard startMs >= 0, endMs > startMs else { throw PrototypeError.invalidRange }
        start = CMTime(value: startMs, timescale: 1000)
        end = CMTime(value: endMs, timescale: 1000)
    }
}

enum PrototypeError: LocalizedError {
    case invalidRange, invalidMedia, gifLimit, missingScreen, playbackFailed

    var errorDescription: String? {
        switch self {
        case .invalidRange: "Intervalo inválido ou além da duração do vídeo."
        case .invalidMedia: "Selecione um MP4 com vídeo ou um GIF válido."
        case .gifLimit: "O GIF excede os limites de tamanho, resolução, quadros ou memória do preview."
        case .missingScreen: "Nenhuma tela gráfica disponível."
        case .playbackFailed: "Falha ao preparar a reprodução."
        }
    }
}

@MainActor
protocol MediaBackend {
    var layer: CALayer { get }
    var isReadyForDisplay: Bool { get }
    var failed: Bool { get }
    var playbackPosition: Double { get }
    func prepare(url: URL, range: LoopRange?, adjustments: WallpaperAdjustments, profile: PerformanceProfile) async throws
    func play()
    func pause()
    func stop()
}

extension MediaBackend {
    var failed: Bool { false }

    func prepare(url: URL, range: LoopRange?, adjustments: WallpaperAdjustments = WallpaperAdjustments()) async throws {
        try await prepare(url: url, range: range, adjustments: adjustments, profile: .performance)
    }
}

@MainActor
protocol DesktopAdapter {
    func attach(_ layer: CALayer) throws
    func close()
}

@MainActor
final class SilentMovie: MediaBackend {
    let player = AVQueuePlayer()
    private lazy var videoLayer = AVPlayerLayer(player: player)
    var layer: CALayer { videoLayer }
    var isReadyForDisplay: Bool { videoLayer.isReadyForDisplay }
    var playbackPosition: Double { player.currentTime().seconds }
    var failed: Bool { player.status == .failed || looper?.status == .failed || player.currentItem?.status == .failed }
    private var looper: AVPlayerLooper?
    private var speed: Float = 1

    func prepare(url: URL, range: LoopRange?, adjustments: WallpaperAdjustments, profile: PerformanceProfile) async throws {
        guard url.isFileURL, url.pathExtension.lowercased() == "mp4",
              try url.resourceValues(forKeys: [.isRegularFileKey]).isRegularFile == true
        else { throw PrototypeError.invalidMedia }

        let asset = AVURLAsset(url: url, options: [
            AVURLAssetPreferPreciseDurationAndTimingKey: true,
            AVURLAssetReferenceRestrictionsKey: AVAssetReferenceRestrictions.forbidAll.rawValue,
        ])
        guard let video = try await asset.loadTracks(withMediaType: .video).first
        else { throw PrototypeError.invalidMedia }

        let trackRange = try await video.load(.timeRange)
        let duration = try await asset.load(.duration)
        let selected = range.map { CMTimeRange(start: $0.start, end: $0.end) } ?? trackRange
        guard selected.start >= trackRange.start, selected.end <= trackRange.end,
              selected.end <= duration, selected.duration.isNumeric, selected.duration > .zero
        else { throw PrototypeError.invalidRange }

        let composition = AVMutableComposition()
        guard let track = composition.addMutableTrack(
            withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid
        ) else { throw PrototypeError.invalidMedia }

        try track.insertTimeRange(
            selected, of: video, at: .zero
        )
        track.preferredTransform = try await video.load(.preferredTransform)
        player.isMuted = true
        speed = Float(adjustments.speed)
        let item = AVPlayerItem(asset: composition)
        let nativeFPS = try await video.load(.nominalFrameRate)
        let cap = profile.frameLimit.flatMap { limit in
            nativeFPS <= 0 || Double(nativeFPS) * adjustments.speed > Double(limit) + 0.01 ? limit : nil
        }
        if adjustments.hasImageAdjustments || cap != nil {
            let videoComposition: AVVideoComposition
            if adjustments.hasImageAdjustments {
                videoComposition = try await AVVideoComposition.videoComposition(with: composition) { request in
                    request.finish(with: adjustments.adjustedImage(request.sourceImage), context: nil)
                }
            } else {
                videoComposition = try await AVVideoComposition.videoComposition(withPropertiesOf: composition)
            }
            if let limit = cap,
               let capped = videoComposition.mutableCopy() as? AVMutableVideoComposition {
                let cappedDuration = CMTime(seconds: adjustments.speed / Double(limit), preferredTimescale: 60_000)
                capped.frameDuration = max(capped.frameDuration, cappedDuration)
                capped.renderScale = profile.renderScale
                item.videoComposition = capped
            } else {
                item.videoComposition = videoComposition
            }
        }
        looper = AVPlayerLooper(player: player, templateItem: item)
        guard looper?.status != .failed else { throw PrototypeError.playbackFailed }
    }

    func play() { if player.rate != speed { player.rate = speed } }
    func pause() { player.pause() }

    func stop() {
        pause()
        looper?.disableLooping()
        looper = nil
        player.removeAllItems()
    }
}

@MainActor
final class DesktopWindow: NSObject, DesktopAdapter, NSWindowDelegate {
    private let desktop: Bool
    private let adjustments: WallpaperAdjustments
    private let targetScreen: NSScreen?
    private var window: NSWindow?

    var onUserClose: (() -> Void)?
    var windowNumber: Int? { window?.windowNumber }

    init(desktop: Bool, adjustments: WallpaperAdjustments = WallpaperAdjustments(), screen: NSScreen? = nil) {
        self.desktop = desktop
        self.adjustments = adjustments
        self.targetScreen = screen
    }

    func windowWillClose(_ notification: Notification) {
        window = nil
        onUserClose?()
    }

    func attach(_ layer: CALayer) throws {
        guard let screen = targetScreen ?? NSScreen.main else { throw PrototypeError.missingScreen }
        let rect = desktop ? screen.frame : NSRect(x: 0, y: 0, width: 640, height: 360)
        let window = NSWindow(
            contentRect: rect,
            styleMask: desktop ? [.borderless] : [.titled, .closable, .miniaturizable],
            backing: .buffered,
            defer: false
        )
        window.isReleasedWhenClosed = false
        window.delegate = self
        window.title = "Kliqo Motion — PoC"
        window.backgroundColor = .black
        window.contentView = WallpaperSurfaceView(size: rect.size, media: layer, adjustments: adjustments)
        if desktop {
            window.level = NSWindow.Level(
                rawValue: Int(CGWindowLevelForKey(.desktopIconWindow)) - 1
            )
            window.ignoresMouseEvents = true
            window.collectionBehavior = [.canJoinAllSpaces, .stationary, .ignoresCycle]
            window.orderFrontRegardless()
        } else {
            window.center()
            window.makeKeyAndOrderFront(nil)
        }
        self.window = window
    }

    func move(to screen: NSScreen) {
        if let window, window.frame != screen.frame {
            window.setFrame(screen.frame, display: true)
        }
    }

    func close() {
        window?.delegate = nil
        window?.orderOut(nil)
        window?.close()
        window = nil
    }

    func verifyDesktopWindow() throws {
        guard let window, window.isVisible, !window.isKeyWindow,
              window.ignoresMouseEvents,
              window.collectionBehavior.contains(.canJoinAllSpaces),
              window.collectionBehavior.contains(.stationary),
              let windows = CGWindowListCopyWindowInfo(.optionOnScreenOnly, kCGNullWindowID)
                as? [[String: Any]],
              let ownIndex = windows.firstIndex(where: {
                  $0[kCGWindowNumber as String] as? Int == window.windowNumber
              }),
              let layerLevel = windows[ownIndex][kCGWindowLayer as String] as? Int,
              layerLevel > Int(CGWindowLevelForKey(.desktopWindow)),
              layerLevel < Int(CGWindowLevelForKey(.desktopIconWindow))
        else { throw PrototypeError.playbackFailed }

        let finderPIDs = Set(NSRunningApplication.runningApplications(
            withBundleIdentifier: "com.apple.finder"
        ).map(\.processIdentifier))
        guard !finderPIDs.isEmpty else { throw PrototypeError.playbackFailed }
        let finderIconWindows = windows.indices.filter { index in
            let entry = windows[index]
            guard let pid = entry[kCGWindowOwnerPID as String] as? Int32,
                  finderPIDs.contains(pid),
                  let level = entry[kCGWindowLayer as String] as? Int
            else { return false }
            return level == Int(CGWindowLevelForKey(.desktopIconWindow))
        }
        guard finderIconWindows.allSatisfy({ $0 < ownIndex }) else {
            throw PrototypeError.playbackFailed
        }
        print("Finder: executando. Superfícies de ícones observadas acima do wallpaper: \(finderIconWindows.count).")
    }
}

@MainActor
final class Prototype: NSObject, NSApplicationDelegate {
    private var movie: any MediaBackend = SilentMovie()
    private var controls: PreviewControls?
    private var managed: ManagedDesktop?
    private var surface: (any DesktopAdapter)?
    private var manuallyPaused = false
    private var sleeping = false
    private var powerObservers: [NSObjectProtocol] = []

    func applicationDidFinishLaunching(_ notification: Notification) {
        let center = NSWorkspace.shared.notificationCenter
        powerObservers = [
            center.addObserver(forName: NSWorkspace.willSleepNotification, object: nil, queue: .main) { [weak self] _ in
                MainActor.assumeIsolated { self?.setSleeping(true) }
            },
            center.addObserver(forName: NSWorkspace.didWakeNotification, object: nil, queue: .main) { [weak self] _ in
                MainActor.assumeIsolated { self?.setSleeping(false) }
            },
        ]
        Task { await run() }
    }


    func applicationWillTerminate(_ notification: Notification) {
        for observer in powerObservers { NSWorkspace.shared.notificationCenter.removeObserver(observer) }
        powerObservers.removeAll()
        managed?.stop()
        removePlayback()
    }

    private func run() async {
        let arguments = Array(CommandLine.arguments.dropFirst())
        if arguments.isEmpty || arguments == ["preview"] {
            let controls = PreviewControls(prototype: self)
            self.controls = controls
            controls.show()
            return
        }
        let mode = arguments[0]
        if mode == "displays" {
            do {
                try FileHandle.standardOutput.write(contentsOf: JSONEncoder().encode(DisplayDetails.connected()))
                NSApp.terminate(nil)
            } catch { fail(error.localizedDescription) }
            return
        }
        if mode == "managed-desktop" || mode == "thumbnail" {
            do {
                if mode == "thumbnail", arguments.count == 2 {
                    try await writeThumbnail(for: URL(fileURLWithPath: arguments[1]))
                    NSApp.terminate(nil)
                } else {
                    try await managedDesktop(arguments)
                }
            } catch {
                fail(error.localizedDescription)
            }
            return
        }
        let automated = ["smoke", "desktop-smoke", "benchmark"].contains(mode)
        guard [0, 1, 4].contains(arguments.count),
              automated || mode == "preview" || mode == "desktop",
              !automated || arguments.count == 4
        else {
            fail("Uso: macos-poc [preview|desktop] ou macos-poc preview|desktop|smoke|desktop-smoke|benchmark arquivo início_ms fim_ms")
        }

        do {
            let url: URL
            let range: LoopRange
            if arguments.count == 4 {
                guard let start = Int64(arguments[2]), let end = Int64(arguments[3]) else {
                    throw PrototypeError.invalidRange
                }
                range = try LoopRange(startMs: start, endMs: end)
                url = URL(fileURLWithPath: arguments[1])
            } else {
                let picker = NSOpenPanel()
                picker.allowedContentTypes = [.mpeg4Movie, .gif]
                NSApp.activate(ignoringOtherApps: true)
                guard picker.runModal() == .OK, let selected = picker.url else {
                    NSApp.terminate(nil)
                    return
                }
                url = selected
                range = try LoopRange(startMs: 0, endMs: 1000)
            }

            if mode == "benchmark" {
                try await benchmark(url: url, range: range)
                NSApp.terminate(nil)
                return
            }

            if mode == "desktop-smoke" {
                let screen = NSScreen.main
                let original = screen.flatMap { NSWorkspace.shared.desktopImageURL(for: $0) }
                let desktop = try await apply(url: url, range: range, desktop: true)
                try await smoke(range: range)
                guard movie.isReadyForDisplay,
                      let windowNumber = desktop.windowNumber
                else { throw PrototypeError.playbackFailed }
                try desktop.verifyDesktopWindow()
                try await smokePowerNotifications()
                try desktop.verifyDesktopWindow()
                removePlayback()
                try await Task.sleep(for: .milliseconds(200))
                let windows = CGWindowListCopyWindowInfo(.optionOnScreenOnly, kCGNullWindowID)
                    as? [[String: Any]]
                guard let windows, !windows.contains(where: {
                    $0[kCGWindowNumber as String] as? Int == windowNumber
                }), original == screen.flatMap({ NSWorkspace.shared.desktopImageURL(for: $0) })
                else { throw PrototypeError.playbackFailed }
                print("AppKit: janela abaixo dos ícones e sem foco, retirada após remoção. Wallpaper configurado preservado.")
                NSApp.terminate(nil)
                return
            }
            if automated {
                movie = backend(for: url)
                try await movie.prepare(url: url, range: range)
                try await smoke(range: range)
                NSApp.terminate(nil)
                return
            }

            let window = try await apply(url: url, range: range, desktop: mode == "desktop")
            window.onUserClose = { NSApp.terminate(nil) }
        } catch {
            fail(error.localizedDescription)
        }
    }

    private func managedDesktop(_ arguments: [String]) async throws {
        guard (5...7).contains(arguments.count), let fit = WallpaperFit(rawValue: arguments[2]),
              let start = Int64(arguments[3]), let end = Int64(arguments[4])
        else { throw PrototypeError.invalidRange }
        let range = end == 0 ? nil : try LoopRange(startMs: start, endMs: end)
        let adjustments = arguments.count >= 6
            ? try JSONDecoder().decode(WallpaperAdjustments.self, from: Data(arguments[5].utf8))
            : WallpaperAdjustments()
        let policy = arguments.count == 7
            ? try JSONDecoder().decode(DesktopPolicy.self, from: Data(arguments[6].utf8))
            : DesktopPolicy()
        guard adjustments.isValid else { throw PrototypeError.invalidRange }
        let session = ManagedDesktop(url: URL(fileURLWithPath: arguments[1]), range: range, fit: fit,
                                     adjustments: adjustments, policy: policy)
        managed = session
        try await session.start()
        try FileHandle.standardOutput.write(contentsOf: Data("ready\n".utf8))
        DispatchQueue.global(qos: .utility).async { [weak self] in
            while let command = readLine() {
                if command == "stop" { break }
                DispatchQueue.main.async {
                    if command == "pause" { self?.managed?.setManualPause(true) }
                    if command == "resume" { self?.managed?.setManualPause(false) }
                }
            }
            DispatchQueue.main.async { NSApp.terminate(nil) }
        }
    }

    private func backend(for url: URL) -> any MediaBackend {
        url.pathExtension.lowercased() == "gif" ? AnimatedGIF() : SilentMovie()
    }

    @discardableResult
    func apply(url: URL, range: LoopRange?, desktop: Bool, fit: WallpaperFit = .cover,
               adjustments: WallpaperAdjustments = WallpaperAdjustments()) async throws -> DesktopWindow {
        let nextMovie = backend(for: url)
        try await nextMovie.prepare(url: url, range: range, adjustments: adjustments)
        try Task.checkCancellation()
        fit.configure(nextMovie.layer)
        let nextSurface = DesktopWindow(desktop: desktop, adjustments: adjustments)
        do {
            try nextSurface.attach(nextMovie.layer)
        } catch {
            nextMovie.stop()
            throw error
        }
        removePlayback()
        movie = nextMovie
        surface = nextSurface
        nextSurface.onUserClose = { [weak self] in
            self?.removePlayback()
            self?.controls?.playbackEnded()
        }
        updatePlayback()
        return nextSurface
    }

    func setPaused(_ paused: Bool) {
        manuallyPaused = paused
        updatePlayback()
    }

    private func setSleeping(_ sleeping: Bool) {
        self.sleeping = sleeping
        updatePlayback()
    }

    private func updatePlayback() {
        guard surface != nil else { return }
        if manuallyPaused || sleeping {
            movie.pause()
        } else {
            movie.play()
        }
    }

    func removePlayback() {
        surface?.close()
        surface = nil
        manuallyPaused = false
        movie.stop()
    }

    private func benchmark(url: URL, range: LoopRange) async throws {
        let setting = ProcessInfo.processInfo.environment["KLIQO_BENCHMARK_SECONDS"] ?? "30"
        guard let seconds = Int(setting), (5...600).contains(seconds) else {
            fail("KLIQO_BENCHMARK_SECONDS deve ser um inteiro entre 5 e 600.")
        }

        let started = ProcessInfo.processInfo.systemUptime
        let desktop = try await apply(url: url, range: range, desktop: true)
        while !movie.isReadyForDisplay {
            guard ProcessInfo.processInfo.systemUptime - started < 10 else {
                throw PrototypeError.playbackFailed
            }
            try await Task.sleep(for: .milliseconds(10))
        }
        print(String(format: "Primeiro quadro pronto em %.3f s", ProcessInfo.processInfo.systemUptime - started))
        try desktop.verifyDesktopWindow()
        try await Task.sleep(for: .seconds(5))
        try await PlaybackBenchmark.measure("Reprodução", seconds: seconds)
        setPaused(true)
        try await PlaybackBenchmark.measure("Pausa", seconds: 10)
        removePlayback()
    }

    private func smokePowerNotifications() async throws {
        let center = NSWorkspace.shared.notificationCenter
        setPaused(false)
        center.post(name: NSWorkspace.willSleepNotification, object: nil)
        let sleepingAt = movie.playbackPosition
        try await Task.sleep(for: .milliseconds(200))
        guard abs(movie.playbackPosition - sleepingAt) <= 0.05 else {
            throw PrototypeError.playbackFailed
        }

        center.post(name: NSWorkspace.didWakeNotification, object: nil)
        try await Task.sleep(for: .milliseconds(300))
        guard abs(movie.playbackPosition - sleepingAt) > 0.05 else {
            throw PrototypeError.playbackFailed
        }

        setPaused(true)
        let manuallyPausedAt = movie.playbackPosition
        center.post(name: NSWorkspace.willSleepNotification, object: nil)
        center.post(name: NSWorkspace.didWakeNotification, object: nil)
        try await Task.sleep(for: .milliseconds(200))
        guard abs(movie.playbackPosition - manuallyPausedAt) <= 0.05 else {
            throw PrototypeError.playbackFailed
        }
        print("Suspensão simulada: pausa, retomada e preservação da pausa manual verificadas.")
    }

    private func smoke(range: LoopRange) async throws {
        if let gif = movie as? AnimatedGIF {
            try await smokeGIF(gif, range: range)
            return
        }
        guard let movie = movie as? SilentMovie else { throw PrototypeError.playbackFailed }
        let duration = (range.end - range.start).seconds
        let deadline = ContinuousClock.now + .seconds(12)
        var previous = 0.0
        var wrapped = false
        movie.play()
        while ContinuousClock.now < deadline {
            try await Task.sleep(for: .milliseconds(20))
            let current = movie.player.currentTime().seconds
            if let error = movie.player.currentItem?.error { throw error }
            guard current.isFinite, current <= duration + 0.05 else {
                throw PrototypeError.playbackFailed
            }
            if previous > duration * 0.75, current < duration * 0.25 {
                wrapped = true
                break
            }
            previous = current
        }

        guard wrapped, let item = movie.player.currentItem, movie.player.isMuted,
              try await item.asset.loadTracks(withMediaType: .audio).isEmpty
        else { throw PrototypeError.playbackFailed }

        movie.pause()
        let pausedTime = movie.player.currentTime()
        try await Task.sleep(for: .milliseconds(200))
        guard abs((movie.player.currentTime() - pausedTime).seconds) < 0.05 else {
            throw PrototypeError.playbackFailed
        }
        let seekTarget = CMTime(seconds: duration / 2, preferredTimescale: 1000)
        let completed = await movie.player.seek(to: seekTarget, toleranceBefore: .zero, toleranceAfter: .zero)
        let seekError = abs((movie.player.currentTime() - seekTarget).seconds)
        guard completed, seekError <= 0.05 else { throw PrototypeError.playbackFailed }
        print("AVFoundation: retorno do loop, ausência de trilha de áudio, pausa e seek verificados (erro de seek: \(seekError) s).")
    }

    private func smokeGIF(_ gif: AnimatedGIF, range: LoopRange) async throws {
        let deadline = ContinuousClock.now + .seconds(10)
        let start = range.start.seconds
        let end = range.end.seconds
        var previous = gif.position
        var observedFrames: Set<Int> = []
        gif.play()
        while ContinuousClock.now < deadline {
            try await Task.sleep(for: .milliseconds(5))
            let position = gif.position
            guard position >= start, position < end, let frame = gif.frameIndex
            else { throw PrototypeError.playbackFailed }
            observedFrames.insert(frame)
            if position < previous, observedFrames.count > 1 {
                gif.pause()
                let paused = gif.position
                let frame = gif.frameIndex
                try await Task.sleep(for: .milliseconds(150))
                guard gif.position == paused, gif.frameIndex == frame else {
                    throw PrototypeError.playbackFailed
                }
                gif.play()
                try await Task.sleep(for: .milliseconds(50))
                guard gif.position != paused else { throw PrototypeError.playbackFailed }
                print("ImageIO: múltiplos quadros, loop A–B, pausa e retomada verificados.")
                return
            }
            previous = position
        }
        throw PrototypeError.playbackFailed
    }

    private func fail(_ message: String) -> Never {
        FileHandle.standardError.write(Data("\(message)\n".utf8))
        surface?.close()
        movie.stop()
        exit(EXIT_FAILURE)
    }
}

MainActor.assumeIsolated {
    let app = NSApplication.shared
    let delegate = Prototype()
    app.delegate = delegate
    let mode = CommandLine.arguments.dropFirst().first ?? "preview"
    app.setActivationPolicy(mode == "preview" ? .regular : .accessory)
    withExtendedLifetime(delegate) { app.run() }
}
