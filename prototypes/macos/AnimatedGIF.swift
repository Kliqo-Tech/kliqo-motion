import AppKit
import AVFoundation
import ImageIO
import CoreImage
import UniformTypeIdentifiers

private struct GIFFrames {
    let images: [CGImage]
    let starts: [Double]
    let duration: Double

    init(url: URL, adjustments: WallpaperAdjustments) throws {
        let values = try url.resourceValues(forKeys: [.isRegularFileKey, .fileSizeKey])
        let memoryLimit = 96 * 1024 * 1024
        guard url.isFileURL, values.isRegularFile == true, let size = values.fileSize,
              size <= 32 * 1024 * 1024 else { throw PrototypeError.gifLimit }
        guard let source = CGImageSourceCreateWithURL(url as CFURL, nil),
              CGImageSourceGetType(source) as String? == UTType.gif.identifier
        else { throw PrototypeError.invalidMedia }
        let count = CGImageSourceGetCount(source)
        guard count > 0, count <= 1500 else { throw PrototypeError.gifLimit }

        var images: [CGImage] = []
        var starts: [Double] = []
        var duration = 0.0
        var remaining = memoryLimit
        let context = adjustments.hasImageAdjustments ? CIContext(options: [.cacheIntermediates: false]) : nil
        for index in 0..<count {
            guard let properties = CGImageSourceCopyPropertiesAtIndex(source, index, nil) as? [CFString: Any],
                  let width = properties[kCGImagePropertyPixelWidth] as? Int,
                  let height = properties[kCGImagePropertyPixelHeight] as? Int,
                  width > 0, height > 0, width <= 4096, height <= 4096,
                  width * height * 4 <= remaining
            else { throw PrototypeError.gifLimit }
            guard var image = CGImageSourceCreateImageAtIndex(source, index, [
                kCGImageSourceShouldCacheImmediately: true,
            ] as CFDictionary) else { throw PrototypeError.invalidMedia }
            if let context {
                let sourceFrame = CIImage(cgImage: image)
                guard let adjusted = context.createCGImage(adjustments.adjustedImage(sourceFrame), from: sourceFrame.extent)
                else { throw PrototypeError.playbackFailed }
                image = adjusted
            }
            guard image.height > 0, image.bytesPerRow <= remaining / image.height else {
                throw PrototypeError.gifLimit
            }
            remaining -= image.bytesPerRow * image.height
            let gif = properties[kCGImagePropertyGIFDictionary] as? [CFString: Any]
            let delay = (gif?[kCGImagePropertyGIFUnclampedDelayTime] as? Double)
                ?? (gif?[kCGImagePropertyGIFDelayTime] as? Double)
            starts.append(duration)
            images.append(image)
            duration += delay.flatMap { $0.isFinite && $0 > 0 ? $0 : nil } ?? 0.1
        }
        self.images = images
        self.starts = starts
        self.duration = duration
    }
}

@MainActor
final class AnimatedGIF: MediaBackend {
    let layer = CALayer()
    var isReadyForDisplay: Bool { layer.contents != nil }
    var playbackPosition: Double { position }
    private var frames: GIFFrames?
    private var start = 0.0
    private var end = 0.0
    private var offset = 0.0
    private var speed = 1.0
    private var minimumFrameDelay = 0.001
    private var anchor: CFTimeInterval?
    private var timer: Timer?
    private(set) var frameIndex: Int?

    var position: Double {
        guard let anchor else { return start + offset }
        let elapsed = offset + (CACurrentMediaTime() - anchor) * speed
        return start + elapsed.truncatingRemainder(dividingBy: end - start)
    }

    func prepare(url: URL, range: LoopRange?, adjustments: WallpaperAdjustments, profile: PerformanceProfile) async throws {
        let frames = try await Task.detached(priority: .userInitiated) {
            try GIFFrames(url: url, adjustments: adjustments)
        }.value
        speed = adjustments.speed
        minimumFrameDelay = profile.frameLimit.map { 1 / Double($0) } ?? 0.001
        let start = range?.start.seconds ?? 0
        let end = range?.end.seconds ?? frames.duration
        guard start < frames.duration, end <= frames.duration + 0.000_001, end > start
        else { throw PrototypeError.invalidRange }
        self.frames = frames
        self.start = start
        self.end = min(end, frames.duration)
        layer.contentsGravity = .resizeAspectFill
        updateFrame()
    }

    func play() {
        guard anchor == nil, frames != nil else { return }
        anchor = CACurrentMediaTime()
        updateFrame()
    }

    func pause() {
        guard anchor != nil else { return }
        offset = position - start
        anchor = nil
        timer?.invalidate()
        timer = nil
        updateFrame()
    }

    func stop() {
        pause()
        frames = nil
        offset = 0
        frameIndex = nil
        layer.contents = nil
    }

    private func updateFrame() {
        guard let frames else { return }
        let current = position
        let index = frames.starts.lastIndex(where: { $0 <= current }) ?? 0
        if frameIndex != index {
            CATransaction.begin()
            CATransaction.setDisableActions(true)
            layer.contents = frames.images[index]
            CATransaction.commit()
            frameIndex = index
        }
        guard anchor != nil else { return }
        let next = index + 1 < frames.starts.count ? frames.starts[index + 1] : frames.duration
        let delay = max(minimumFrameDelay, (min(next, end) - current) / speed)
        let timer = Timer(timeInterval: delay, repeats: false) { [weak self] _ in
            MainActor.assumeIsolated { self?.updateFrame() }
        }
        self.timer = timer
        RunLoop.main.add(timer, forMode: .common)
    }
}
