import AppKit
import AVFoundation
import ImageIO

enum LibraryThumbnail {
    static func image(for entry: PreviewLibraryEntry) async -> CGImage? {
        guard entry.available else { return nil }
        let url = URL(fileURLWithPath: entry.path)
        if entry.format == "gif" {
            return await Task.detached(priority: .utility) {
                guard let source = CGImageSourceCreateWithURL(url as CFURL, nil),
                      CGImageSourceGetType(source) as String? == "com.compuserve.gif"
                else { return nil as CGImage? }
                return CGImageSourceCreateThumbnailAtIndex(source, 0, [
                    kCGImageSourceCreateThumbnailFromImageAlways: true,
                    kCGImageSourceThumbnailMaxPixelSize: 160,
                    kCGImageSourceShouldCacheImmediately: true,
                ] as CFDictionary)
            }.value
        }
        let asset = AVURLAsset(url: url, options: [
            AVURLAssetReferenceRestrictionsKey: AVAssetReferenceRestrictions.forbidAll.rawValue,
        ])
        let generator = AVAssetImageGenerator(asset: asset)
        generator.appliesPreferredTrackTransform = true
        generator.maximumSize = CGSize(width: 160, height: 160)
        return try? await generator.image(at: .zero).image
    }
}

@MainActor
final class LibraryCell: NSTableCellView {
    private let thumbnail = NSImageView()
    private let name = NSTextField(labelWithString: "")
    private let details = NSTextField(labelWithString: "")
    private var loading: Task<Void, Never>?

    override init(frame: NSRect) {
        super.init(frame: frame)
        thumbnail.imageScaling = .scaleProportionallyUpOrDown
        name.lineBreakMode = .byTruncatingTail
        details.textColor = .secondaryLabelColor
        let labels = NSStackView(views: [name, details])
        labels.orientation = .vertical
        labels.alignment = .leading
        labels.spacing = 2
        let row = NSStackView(views: [thumbnail, labels])
        row.spacing = 10
        row.translatesAutoresizingMaskIntoConstraints = false
        addSubview(row)
        NSLayoutConstraint.activate([
            thumbnail.widthAnchor.constraint(equalToConstant: 70),
            thumbnail.heightAnchor.constraint(equalToConstant: 42),
            row.leadingAnchor.constraint(equalTo: leadingAnchor, constant: 8),
            row.trailingAnchor.constraint(equalTo: trailingAnchor, constant: -8),
            row.centerYAnchor.constraint(equalTo: centerYAnchor),
        ])
    }

    required init?(coder: NSCoder) { nil }

    deinit { loading?.cancel() }

    func configure(_ entry: PreviewLibraryEntry, cache: NSCache<NSString, NSImage>) {
        loading?.cancel()
        loading = nil
        name.stringValue = entry.name
        details.stringValue = entry.favorite ? "\(entry.details) · Favorito" : entry.details
        thumbnail.image = NSImage(
            systemSymbolName: entry.available ? "photo" : "exclamationmark.triangle",
            accessibilityDescription: nil
        )
        guard entry.available else { return }
        let key = entry.path as NSString
        if let cached = cache.object(forKey: key) {
            thumbnail.image = cached
            return
        }
        loading = Task { [weak self] in
            guard let rendered = await LibraryThumbnail.image(for: entry),
                  !Task.isCancelled, let self
            else { return }
            let image = NSImage(cgImage: rendered, size: .zero)
            cache.setObject(image, forKey: key)
            thumbnail.image = image
        }
    }
}
