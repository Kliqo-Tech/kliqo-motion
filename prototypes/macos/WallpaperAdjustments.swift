import AppKit
import CoreImage

struct WallpaperAdjustments: Decodable, Sendable {
    var speed = 1.0
    var zoom = 1.0
    var offsetX = 0.0
    var offsetY = 0.0
    var brightness = 1.0
    var contrast = 1.0
    var saturation = 1.0

    var isValid: Bool {
        (0.5...2).contains(speed) && (1...3).contains(zoom)
            && (-0.5...0.5).contains(offsetX) && (-0.5...0.5).contains(offsetY)
            && (0...2).contains(brightness) && (0...2).contains(contrast)
            && (0...2).contains(saturation)
    }

    var hasImageAdjustments: Bool { brightness != 1 || contrast != 1 || saturation != 1 }

    func adjustedImage(_ image: CIImage) -> CIImage {
        image.applyingFilter("CIExposureAdjust", parameters: [kCIInputEVKey: log2(max(brightness, .leastNormalMagnitude))])
            .applyingFilter("CIColorControls", parameters: [
                kCIInputContrastKey: contrast, kCIInputSaturationKey: saturation,
            ])
    }
}

@MainActor
final class WallpaperSurfaceView: NSView {
    private let media: CALayer
    private let adjustments: WallpaperAdjustments

    init(size: CGSize, media: CALayer, adjustments: WallpaperAdjustments) {
        self.media = media
        self.adjustments = adjustments
        super.init(frame: CGRect(origin: .zero, size: size))
        wantsLayer = true
        layer?.masksToBounds = true
        layer?.backgroundColor = NSColor.black.cgColor
        layer?.addSublayer(media)
        layoutMedia()
    }

    required init?(coder: NSCoder) { return nil }

    override func layout() {
        super.layout()
        layoutMedia()
    }

    private func layoutMedia() {
        let width = bounds.width * adjustments.zoom
        let height = bounds.height * adjustments.zoom
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        media.frame = CGRect(
            x: bounds.midX - width / 2 + bounds.width * adjustments.offsetX,
            y: bounds.midY - height / 2 - bounds.height * adjustments.offsetY,
            width: width, height: height
        )
        CATransaction.commit()
    }
}
