import AppKit
import UniformTypeIdentifiers

@MainActor
final class PreviewControls: NSObject, NSWindowDelegate, NSTableViewDataSource, NSTableViewDelegate, NSSearchFieldDelegate {
    private weak var prototype: Prototype?
    private let window = NSWindow(
        contentRect: NSRect(x: 0, y: 0, width: 560, height: 510),
        styleMask: [.titled, .closable, .miniaturizable],
        backing: .buffered,
        defer: false
    )
    private let fileLabel = NSTextField(labelWithString: "Selecione um MP4 ou GIF.")
    private let start = NSTextField(string: "")
    private let end = NSTextField(string: "")
    private let status = NSTextField(wrappingLabelWithString: "")
    private let library = PreviewLibrary()
    private let catalog = NSTableView()
    private let search = NSSearchField()
    private let emptyLabel = NSTextField(labelWithString: "")
    private let thumbnails = NSCache<NSString, NSImage>()
    private var visibleEntries: [PreviewLibraryEntry] = []
    private var selectedID: Int?
    private var playingID: Int?
    private var updatingCatalog = false
    private lazy var favoritesOnly = NSButton(
        checkboxWithTitle: "Só favoritos", target: self, action: #selector(filterFavorites)
    )
    private lazy var favoriteButton = button("Favoritar", #selector(toggleFavorite))
    private lazy var renameButton = button("Renomear…", #selector(promptRename))
    private lazy var deleteButton = button("Excluir da biblioteca…", #selector(promptDelete))
    private var entries: [PreviewLibraryEntry] = []
    private var media: URL?
    private var paused = false
    private var busy = false
    private var playing = false
    private var operation: Task<Void, Never>?

    private lazy var chooseButton = button("Importar MP4 ou GIF…", #selector(choose))
    private lazy var previewButton = button("Prévia em janela", #selector(preview))
    private lazy var desktopButton = button("Aplicar no desktop", #selector(desktop))
    private lazy var pauseButton = button("Pausar", #selector(togglePause))
    private lazy var removeButton = button("Remover reprodução", #selector(remove))

    init(prototype: Prototype) {
        self.prototype = prototype
        super.init()
        if let sample = Bundle.main.url(forResource: "Amostra", withExtension: "mp4") {
            select(sample)
            start.stringValue = "1000"
            end.stringValue = "2500"
        }
    }

    func show() {
        let menu = NSMenu()
        let appItem = NSMenuItem()
        let appMenu = NSMenu()
        appMenu.addItem(withTitle: "Encerrar Kliqo Motion Preview", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        appItem.submenu = appMenu
        menu.addItem(appItem)
        NSApp.mainMenu = menu
        window.isReleasedWhenClosed = false
        window.delegate = self
        window.title = "Kliqo Motion Preview"
        let fields = NSStackView(views: [
            NSTextField(labelWithString: "Início (ms)"), start,
            NSTextField(labelWithString: "Fim (ms)"), end,
        ])
        for field in [start, end] {
            field.placeholderString = "Opcional"
            field.widthAnchor.constraint(equalToConstant: 96).isActive = true
        }
        search.placeholderString = "Buscar na biblioteca"
        search.delegate = self
        search.widthAnchor.constraint(equalToConstant: 220).isActive = true
        thumbnails.countLimit = 96
        let scroll = NSScrollView()
        scroll.hasVerticalScroller = true
        scroll.autohidesScrollers = true
        scroll.borderType = .bezelBorder
        scroll.documentView = catalog
        scroll.heightAnchor.constraint(equalToConstant: 172).isActive = true
        let column = NSTableColumn(identifier: NSUserInterfaceItemIdentifier("Mídia"))
        column.width = 510
        catalog.addTableColumn(column)
        catalog.autoresizingMask = [.width]
        catalog.headerView = nil
        catalog.rowHeight = 50
        catalog.columnAutoresizingStyle = .uniformColumnAutoresizingStyle
        catalog.usesAlternatingRowBackgroundColors = true
        catalog.delegate = self
        catalog.dataSource = self
        catalog.setAccessibilityLabel("Biblioteca")
        let content = NSStackView(views: [
            NSStackView(views: [search, favoritesOnly, favoriteButton]),
            scroll,
            emptyLabel,
            NSStackView(views: [chooseButton, renameButton, deleteButton]),
            fileLabel,
            fields,
            NSTextField(labelWithString: "Deixe o intervalo vazio para repetir a mídia inteira."),
            NSStackView(views: [previewButton, desktopButton]),
            NSStackView(views: [pauseButton, removeButton]),
            status,
        ])
        content.orientation = .vertical
        content.alignment = .leading
        content.spacing = 12
        content.translatesAutoresizingMaskIntoConstraints = false
        window.contentView?.addSubview(content)
        if let container = window.contentView {
            NSLayoutConstraint.activate([
                content.leadingAnchor.constraint(equalTo: container.leadingAnchor, constant: 20),
                content.trailingAnchor.constraint(equalTo: container.trailingAnchor, constant: -20),
                content.topAnchor.constraint(equalTo: container.topAnchor, constant: 20),
                status.widthAnchor.constraint(equalTo: content.widthAnchor),
                scroll.widthAnchor.constraint(equalTo: content.widthAnchor),
            ])
        }
        updateButtons()
        window.center()
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        loadLibrary()
    }

    func windowWillClose(_ notification: Notification) {
        operation?.cancel()
        prototype?.removePlayback()
        NSApp.terminate(nil)
    }

    private func button(_ label: String, _ action: Selector) -> NSButton {
        NSButton(title: label, target: self, action: action)
    }

    private func select(_ url: URL, label: String? = nil) {
        media = url
        fileLabel.stringValue = label ?? url.lastPathComponent
        fileLabel.lineBreakMode = .byTruncatingMiddle
        start.stringValue = ""
        end.stringValue = ""
        updateButtons()
    }

    @objc private func choose() {
        let picker = NSOpenPanel()
        picker.allowedContentTypes = [.mpeg4Movie, .gif]
        picker.beginSheetModal(for: window) { [weak self] response in
            if response == .OK, let url = picker.url { self?.importMedia(url) }
        }
    }

    private func loadLibrary() {
        busy = true
        updateButtons()
        operation = Task {
            defer {
                busy = false
                updateButtons()
            }
            do {
                entries = try await library.list()
                try Task.checkCancellation()
                refreshCatalog()
            } catch {
                status.stringValue = error.localizedDescription
            }
        }
    }

    private func importMedia(_ url: URL) {
        busy = true
        status.stringValue = "Importando mídia…"
        updateButtons()
        operation = Task {
            defer {
                busy = false
                updateButtons()
            }
            do {
                let result = try await library.add(url)
                try Task.checkCancellation()
                entries.removeAll { $0.id == result.entry.id }
                entries.insert(result.entry, at: 0)
                if !result.entry.matches(search: searchText, favoritesOnly: favoritesOnly.state == .on) {
                    search.stringValue = ""
                    favoritesOnly.state = .off
                }
                selectEntry(result.entry)
                refreshCatalog()
                status.stringValue = result.duplicate ? "Mídia já presente na biblioteca." : "Mídia importada."
            } catch {
                status.stringValue = error.localizedDescription
            }
        }
    }

    private var searchText: String {
        search.stringValue.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    private func refreshCatalog() {
        updatingCatalog = true
        defer { updatingCatalog = false }
        visibleEntries = entries.filter {
            $0.matches(search: searchText, favoritesOnly: favoritesOnly.state == .on)
        }
        catalog.reloadData()
        if let selectedID, let row = visibleEntries.firstIndex(where: { $0.id == selectedID }) {
            catalog.selectRowIndexes(IndexSet(integer: row), byExtendingSelection: false)
            catalog.scrollRowToVisible(row)
        } else {
            catalog.deselectAll(nil)
            if selectedID != nil { clearSelection() }
        }
        emptyLabel.stringValue = entries.isEmpty ? "A biblioteca está vazia." : "Nenhuma mídia encontrada."
        emptyLabel.isHidden = !visibleEntries.isEmpty
        updateButtons()
    }

    func controlTextDidChange(_ notification: Notification) {
        refreshCatalog()
    }

    @objc private func filterFavorites() {
        refreshCatalog()
    }

    func numberOfRows(in tableView: NSTableView) -> Int { visibleEntries.count }

    func tableView(_ tableView: NSTableView, viewFor column: NSTableColumn?, row: Int) -> NSView? {
        guard visibleEntries.indices.contains(row) else { return nil }
        let identifier = NSUserInterfaceItemIdentifier("LibraryCell")
        let view = tableView.makeView(withIdentifier: identifier, owner: nil) as? LibraryCell
            ?? LibraryCell(frame: .zero)
        view.identifier = identifier
        view.configure(visibleEntries[row], cache: thumbnails)
        return view
    }

    func tableViewSelectionDidChange(_ notification: Notification) {
        guard !updatingCatalog, !busy else { return }
        let row = catalog.selectedRow
        guard visibleEntries.indices.contains(row) else {
            clearSelection()
            return
        }
        selectEntry(visibleEntries[row])
    }

    private func clearSelection() {
        selectedID = nil
        media = nil
        fileLabel.stringValue = "Selecione um MP4 ou GIF."
        updateButtons()
    }

    private func selectEntry(_ entry: PreviewLibraryEntry) {
        selectedID = entry.id
        if entry.available {
            select(URL(fileURLWithPath: entry.path), label: entry.name)
            if let loop = entry.loopRange {
                start.stringValue = String(loop.startMs)
                end.stringValue = String(loop.endMs)
            }
            status.stringValue = ""
        } else {
            media = nil
            fileLabel.stringValue = entry.name
            status.stringValue = "Arquivo ausente. Importe o original novamente para restaurá-lo."
            updateButtons()
        }
    }

    @objc private func toggleFavorite() {
        guard !busy, let index = entries.firstIndex(where: { $0.id == selectedID }) else { return }
        let entry = entries[index]
        busy = true
        updateButtons()
        operation = Task {
            defer {
                busy = false
                updateButtons()
            }
            do {
                let updated = try await library.setFavorite(entry)
                try Task.checkCancellation()
                entries[index] = updated
                refreshCatalog()
                status.stringValue = updated.favorite ? "Adicionado aos favoritos." : "Removido dos favoritos."
            } catch {
                status.stringValue = error.localizedDescription
            }
        }
    }

    @objc private func promptRename() {
        guard !busy, let entry = entries.first(where: { $0.id == selectedID }) else { return }
        let dialog = NSAlert()
        dialog.messageText = "Renomear mídia"
        dialog.informativeText = "O nome muda apenas na biblioteca."
        dialog.addButton(withTitle: "Salvar")
        dialog.addButton(withTitle: "Cancelar")
        let field = NSTextField(frame: NSRect(x: 0, y: 0, width: 300, height: 24))
        field.stringValue = entry.name
        field.setAccessibilityLabel("Nome da mídia")
        dialog.accessoryView = field
        dialog.window.initialFirstResponder = field
        dialog.beginSheetModal(for: window) { [weak self] response in
            if response == .alertFirstButtonReturn {
                self?.renameEntry(entry, to: field.stringValue)
            }
        }
    }

    private func renameEntry(_ entry: PreviewLibraryEntry, to name: String) {
        busy = true
        updateButtons()
        operation = Task {
            defer {
                busy = false
                updateButtons()
            }
            do {
                let updated = try await library.rename(entry, to: name)
                try Task.checkCancellation()
                if let index = entries.firstIndex(where: { $0.id == updated.id }) {
                    entries[index] = updated
                }
                fileLabel.stringValue = updated.name
                refreshCatalog()
                status.stringValue = "Nome atualizado."
            } catch {
                status.stringValue = error.localizedDescription
            }
        }
    }

    @objc private func promptDelete() {
        guard !busy, let entry = entries.first(where: { $0.id == selectedID }) else { return }
        let dialog = NSAlert()
        dialog.messageText = "Excluir “\(entry.name)” da biblioteca?"
        dialog.informativeText = playingID == entry.id
            ? "A reprodução será encerrada e a cópia da biblioteca será excluída. O arquivo original será preservado."
            : "A cópia da biblioteca será excluída. O arquivo original será preservado."
        dialog.addButton(withTitle: "Cancelar")
        let confirm = dialog.addButton(withTitle: "Excluir")
        confirm.hasDestructiveAction = true
        dialog.beginSheetModal(for: window) { [weak self] response in
            if response == .alertSecondButtonReturn { self?.deleteEntry(entry) }
        }
    }

    private func deleteEntry(_ entry: PreviewLibraryEntry) {
        busy = true
        updateButtons()
        operation = Task {
            defer {
                busy = false
                updateButtons()
            }
            do {
                let result = try await library.remove(entry)
                try Task.checkCancellation()
                if playingID == entry.id {
                    prototype?.removePlayback()
                    playbackEnded()
                }
                thumbnails.removeObject(forKey: entry.path as NSString)
                entries.removeAll { $0.id == entry.id }
                refreshCatalog()
                status.stringValue = result.cleanupPending
                    ? "Item excluído. A biblioteca vai tentar limpar a cópia novamente."
                    : "Item excluído da biblioteca."
            } catch {
                status.stringValue = error.localizedDescription
            }
        }
    }

    @objc private func preview() { play(desktop: false) }
    @objc private func desktop() { play(desktop: true) }

    private func play(desktop: Bool) {
        guard let media, let prototype, !busy else { return }
        let a = start.stringValue.trimmingCharacters(in: .whitespaces)
        let b = end.stringValue.trimmingCharacters(in: .whitespaces)
        let range: LoopRange?
        do {
            if a.isEmpty, b.isEmpty {
                range = nil
            } else if let startMs = Int64(a), let endMs = Int64(b) {
                range = try LoopRange(startMs: startMs, endMs: endMs)
            } else {
                throw PrototypeError.invalidRange
            }
        } catch {
            status.stringValue = "Informe início e fim válidos em milissegundos."
            return
        }

        let targetID = selectedID
        let entry = entries.first { $0.id == targetID }
        let fit = entry?.fit.flatMap(WallpaperFit.init(rawValue:)) ?? .cover
        let adjustments = entry?.adjustments ?? WallpaperAdjustments()
        busy = true
        status.stringValue = "Preparando mídia…"
        updateButtons()
        operation = Task {
            defer {
                busy = false
                updateButtons()
            }
            do {
                try await prototype.apply(url: media, range: range, desktop: desktop, fit: fit, adjustments: adjustments)
                playing = true
                playingID = targetID
                paused = false
                status.stringValue = desktop ? "Wallpaper experimental ativo." : "Prévia em janela ativa."
            } catch {
                status.stringValue = error.localizedDescription
            }
        }
    }

    @objc private func togglePause() {
        paused.toggle()
        prototype?.setPaused(paused)
        status.stringValue = paused ? "Reprodução pausada." : "Reprodução retomada."
        updateButtons()
    }

    @objc private func remove() {
        prototype?.removePlayback()
        playbackEnded()
    }

    func playbackEnded() {
        playing = false
        playingID = nil
        paused = false
        status.stringValue = "Reprodução removida."
        updateButtons()
    }

    private func updateButtons() {
        chooseButton.isEnabled = !busy
        catalog.isEnabled = !busy
        search.isEnabled = !busy
        favoritesOnly.isEnabled = !busy
        let selected = entries.first { $0.id == selectedID }
        favoriteButton.isEnabled = selected != nil && !busy
        renameButton.isEnabled = favoriteButton.isEnabled
        deleteButton.isEnabled = favoriteButton.isEnabled
        favoriteButton.title = selected?.favorite == true ? "Remover favorito" : "Favoritar"
        previewButton.isEnabled = media != nil && !busy
        desktopButton.isEnabled = previewButton.isEnabled
        pauseButton.isEnabled = playing && !busy
        removeButton.isEnabled = pauseButton.isEnabled
        pauseButton.title = paused ? "Retomar" : "Pausar"
    }
}
