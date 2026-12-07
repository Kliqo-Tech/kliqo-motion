import AppKit
import AVFoundation
import ImageIO
import UniformTypeIdentifiers

enum WallpaperFit: String {
    case cover, contain, stretch

    func configure(_ layer: CALayer) {
        switch self {
        case .cover:
            (layer as? AVPlayerLayer)?.videoGravity = .resizeAspectFill
            layer.contentsGravity = .resizeAspectFill
        case .contain:
            (layer as? AVPlayerLayer)?.videoGravity = .resizeAspect
            layer.contentsGravity = .resizeAspect
        case .stretch:
            (layer as? AVPlayerLayer)?.videoGravity = .resize
            layer.contentsGravity = .resize
        }
    }
}

func writeThumbnail(for url: URL) async throws {
    let image: CGImage
    if url.pathExtension.lowercased() == "gif" {
        guard let source = CGImageSourceCreateWithURL(url as CFURL, nil),
              let frame = CGImageSourceCreateThumbnailAtIndex(source, 0, [
                kCGImageSourceCreateThumbnailFromImageAlways: true,
                kCGImageSourceThumbnailMaxPixelSize: 384,
                kCGImageSourceShouldCacheImmediately: true,
              ] as CFDictionary)
        else { throw PrototypeError.invalidMedia }
        image = frame
    } else {
        let asset = AVURLAsset(url: url, options: [
            AVURLAssetReferenceRestrictionsKey: AVAssetReferenceRestrictions.forbidAll.rawValue,
        ])
        let generator = AVAssetImageGenerator(asset: asset)
        generator.maximumSize = CGSize(width: 384, height: 384)
        generator.appliesPreferredTrackTransform = true
        image = try await generator.image(at: .zero).image
    }

    let data = NSMutableData()
    guard let destination = CGImageDestinationCreateWithData(data, UTType.jpeg.identifier as CFString, 1, nil)
    else { throw PrototypeError.playbackFailed }
    CGImageDestinationAddImage(destination, image, [
        kCGImageDestinationLossyCompressionQuality: 0.78,
    ] as CFDictionary)
    guard CGImageDestinationFinalize(destination) else { throw PrototypeError.playbackFailed }
    try FileHandle.standardOutput.write(contentsOf: data as Data)
}
