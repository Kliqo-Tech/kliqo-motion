import Foundation

struct SavedLoop: Decodable, Sendable {
    let startMs: Int64
    let endMs: Int64
}

struct PreviewLibraryEntry: Decodable, Sendable {
    let id: Int
    let name: String
    let format: String
    let path: String
    let available: Bool
    let favorite: Bool
    let loopRange: SavedLoop?
    let fit: String?
    let adjustments: WallpaperAdjustments?
    let width: Int
    let height: Int

    var details: String {
        "\(format.uppercased()) · \(width) × \(height)" + (available ? "" : " · Arquivo ausente")
    }

    func matches(search: String, favoritesOnly: Bool) -> Bool {
        (!favoritesOnly || favorite) && (search.isEmpty || name.range(
            of: search, options: [.caseInsensitive, .diacriticInsensitive], locale: .current
        ) != nil)
    }
}

struct PreviewLibraryImport: Decodable, Sendable {
    let entry: PreviewLibraryEntry
    let duplicate: Bool
}

struct PreviewLibraryRemoval: Decodable, Sendable {
    let cleanupPending: Bool
}

struct PreviewLibrary {
    private struct Failure: Decodable, LocalizedError {
        let message: String
        var errorDescription: String? { message }
    }

    func list() async throws -> [PreviewLibraryEntry] {
        try await request(operation: "list")
    }

    func add(_ source: URL) async throws -> PreviewLibraryImport {
        try await request(operation: "import", arguments: [source.path])
    }

    func setFavorite(_ entry: PreviewLibraryEntry) async throws -> PreviewLibraryEntry {
        try await request(operation: "favorite", arguments: [String(entry.id), String(!entry.favorite)])
    }

    func rename(_ entry: PreviewLibraryEntry, to name: String) async throws -> PreviewLibraryEntry {
        try await request(operation: "rename", arguments: [String(entry.id), name])
    }

    func remove(_ entry: PreviewLibraryEntry) async throws -> PreviewLibraryRemoval {
        try await request(operation: "remove", arguments: [String(entry.id)])
    }

    private func request<Response: Decodable & Sendable>(
        operation: String, arguments: [String] = []
    ) async throws -> Response {
        try await Task.detached(priority: .userInitiated) {
            let helper = Bundle.main.bundleURL.appendingPathComponent("Contents/Helpers/kliqo-library")
            guard FileManager.default.isExecutableFile(atPath: helper.path) else {
                throw Failure(message: "Abra o preview empacotado para usar a biblioteca.")
            }
            let data = try FileManager.default.url(
                for: .applicationSupportDirectory, in: .userDomainMask,
                appropriateFor: nil, create: true
            ).appendingPathComponent("com.kliqo.motion")

            let output = Pipe()
            let process = Process()
            process.executableURL = helper
            process.arguments = [operation, data.path] + arguments
            process.standardOutput = output
            process.standardError = output
            try process.run()
            let response = output.fileHandleForReading.readDataToEndOfFile()
            process.waitUntilExit()
            let decoder = JSONDecoder()
            guard process.terminationStatus == 0 else {
                throw (try? decoder.decode(Failure.self, from: response))
                    ?? Failure(message: "Não foi possível acessar a biblioteca local.")
            }
            return try decoder.decode(Response.self, from: response)
        }.value
    }
}
