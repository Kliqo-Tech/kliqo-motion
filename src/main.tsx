import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { About } from "./About";
import logo from "./assets/logo.svg?no-inline";
import {
	type Capabilities,
	getCapabilities,
	wallpaperStatus,
} from "./capabilities";
import { Icon } from "./icons";
import { LoopEditor } from "./LoopEditor";
import {
	desktop,
	filterWallpapers,
	library,
	libraryError,
	type Wallpaper,
	type WallpaperFit,
	type WallpaperSession,
} from "./library";
import { MediaCard } from "./MediaCard";
import { MonitorsPage } from "./MonitorsPage";
import { monitorPlan, useMonitors } from "./monitors";
import {
	initialPolicy,
	MonitorPicker,
	SystemSettings,
	syncKeepRunning,
} from "./SystemSettings";
import { WallpaperThumbnail } from "./WallpaperThumbnail";
import "./style.css";

const pages = {
	library: [
		"Biblioteca",
		"Seus vídeos e GIFs prontos para virar papel de parede.",
	],
	editor: ["Editor", "Escolha o trecho que vai se repetir no desktop."],
	monitors: ["Monitores", "Defina um papel de parede para cada tela."],
	settings: ["Configurações", "Ajuste a reprodução e a organização."],
	about: ["Sobre", "Versão, privacidade e informações do sistema."],
} as const;
type Page = keyof typeof pages;

type Edit = { kind: "rename" | "remove"; entry: Wallpaper };

function LibraryDialog({
	edit,
	onCancel,
	onConfirm,
}: {
	edit: Edit;
	onCancel: () => void;
	onConfirm: (name: string) => void;
}) {
	const dialog = useRef<HTMLDialogElement>(null);
	const [name, setName] = useState(edit.entry.name);
	const rename = edit.kind === "rename";
	useEffect(() => {
		dialog.current?.showModal();
	}, []);

	return (
		<dialog ref={dialog} onCancel={onCancel} aria-labelledby="dialog-title">
			<form
				onSubmit={(event) => {
					event.preventDefault();
					onConfirm(name.trim());
				}}
			>
				<h2 id="dialog-title">{rename ? "Renomear mídia" : "Excluir mídia"}</h2>
				{rename ? (
					<label className="dialog-field">
						Nome da mídia
						<input
							value={name}
							onChange={(event) => setName(event.target.value)}
							required
						/>
					</label>
				) : (
					<p>
						Excluir “{edit.entry.name}” da biblioteca? A cópia gerenciada será
						removida. O arquivo original será preservado.
					</p>
				)}
				<div className="actions">
					<button type="button" onClick={onCancel}>
						Cancelar
					</button>
					<button
						className={rename ? "primary" : "danger"}
						type="submit"
						disabled={rename && !name.trim()}
					>
						{rename ? "Salvar" : "Excluir"}
					</button>
				</div>
			</form>
		</dialog>
	);
}

function App() {
	const [capabilities, setCapabilities] = useState<Capabilities>();
	const [items, setItems] = useState<Wallpaper[]>();
	const [search, setSearch] = useState("");
	const [favorites, setFavorites] = useState(false);
	const [busy, setBusy] = useState(true);
	const [status, setStatus] = useState("");
	const [edit, setEdit] = useState<Edit>();
	const [loopEntry, setLoopEntry] = useState<Wallpaper>();
	const [page, setPage] = useState<Page>("library");
	const [format, setFormat] = useState<"all" | "mp4" | "gif">("all");
	const [sessions, setSessions] = useState<WallpaperSession[]>([]);
	const [policy, setPolicy] = useState(initialPolicy);
	const displays = useMonitors();
	const [fit, setFit] = useState<WallpaperFit>(() =>
		localStorage.getItem("wallpaper-fit") === "contain" ? "contain" : "cover",
	);
	const [order, setOrder] = useState(() =>
		localStorage.getItem("library-order") === "name" ? "name" : "recent",
	);

	useEffect(() => {
		let active = true;
		const refresh = () => {
			void desktop.status().then(
				(result) => {
					if (active && Array.isArray(result)) setSessions(result);
				},
				() => undefined,
			);
		};
		refresh();
		const timer = window.setInterval(refresh, 3000);
		void syncKeepRunning().catch(() => undefined);
		void getCapabilities().then(setCapabilities, () => undefined);
		void library
			.list()
			.then(setItems, (error) => setStatus(libraryError(error)))
			.finally(() => setBusy(false));
		return () => {
			active = false;
			window.clearInterval(timer);
		};
	}, []);

	async function run(action: () => Promise<string>) {
		setBusy(true);
		setStatus("");
		try {
			setStatus(await action());
		} catch (error) {
			setStatus(libraryError(error));
		} finally {
			setBusy(false);
		}
	}

	function update(entry: Wallpaper) {
		setItems((old) => {
			if (old?.some((item) => item.id === entry.id)) {
				return old.map((item) => (item.id === entry.id ? entry : item));
			}
			return [entry, ...(old ?? [])];
		});
	}

	const visible = filterWallpapers(items ?? [], search, favorites).filter(
		(entry) => format === "all" || entry.format === format,
	);
	if (order === "name")
		visible.sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
	const session = sessions.at(-1);
	const paused = sessions.every((item) => item.paused);
	const active = items?.find((entry) => entry.id === session?.id);
	const canApply = capabilities?.wallpaperAvailable === true;

	async function assign(target: number, id: number | null) {
		const connected = displays.monitors.map((monitor) => monitor.id);
		const plan = monitorPlan(sessions, connected, target, id);
		const wasPaused = sessions.some(
			(item) =>
				item.paused && (item.monitor === null || item.monitor === target),
		);
		let result = sessions;
		try {
			if (id === null && plan.length === 0) {
				const shared = sessions.some((item) => item.monitor === null);
				result = await desktop.stop(undefined, shared ? undefined : target);
			}
			for (const step of plan) {
				result = await desktop.apply(step.id, fit, {
					...policy,
					monitor: step.monitor,
				});
			}
			if (wasPaused && plan.length > 1) result = await desktop.pause(true);
		} catch (failure) {
			result = await desktop.status().catch(() => result);
			throw failure;
		} finally {
			setSessions(result);
		}
	}

	function assignMonitor(target: number, id: number | null) {
		void run(async () => {
			await assign(target, id);
			return id === null
				? "Papel de parede removido da tela."
				: "Papel de parede aplicado na tela.";
		});
	}

	function applyEverywhere(id: number) {
		void run(async () => {
			setSessions(await desktop.apply(id, fit, { ...policy, monitor: null }));
			return "Papel de parede aplicado em todas as telas.";
		});
	}

	function apply(entry: Wallpaper) {
		if (policy.monitor === null) {
			applyEverywhere(entry.id);
		} else {
			assignMonitor(policy.monitor, entry.id);
		}
	}

	function changePage(next: Page) {
		setPage(next);
		setStatus("");
	}

	function showAll() {
		setFormat("all");
		setSearch("");
		setFavorites(false);
	}

	function importMedia() {
		void run(async () => {
			const result = await library.import();
			if (!result) return "";
			update(result.entry);
			setPage("library");
			showAll();
			return result.duplicate
				? "Mídia já presente na biblioteca."
				: "Mídia importada.";
		});
	}

	function openEditor(entry: Wallpaper) {
		setLoopEntry(entry);
		changePage("editor");
	}

	const importButton = (
		<button
			className="primary"
			type="button"
			disabled={busy}
			onClick={importMedia}
		>
			<Icon name="import" /> Importar MP4 ou GIF
		</button>
	);
	const editable = items?.filter((entry) => entry.available) ?? [];

	function navButton(key: Page) {
		return (
			<button
				type="button"
				key={key}
				aria-current={page === key ? "page" : undefined}
				onClick={() => changePage(key)}
			>
				<Icon name={key} />
				{pages[key][0]}
			</button>
		);
	}

	return (
		<main className="app-shell">
			<aside className="sidebar">
				<div className="app-brand">
					<img src={logo} alt="" width={34} height={34} />
					<div>
						<strong>Kliqo Motion</strong>
						<small>Wallpapers animados</small>
					</div>
				</div>
				<nav aria-label="Navegação principal">
					{navButton("library")}
					{navButton("editor")}
					{navButton("monitors")}
					<span className="nav-spacer" />
					{navButton("settings")}
					{navButton("about")}
				</nav>
				{capabilities && (
					<p className={canApply ? "engine ready" : "engine"}>
						{wallpaperStatus(capabilities)}
						<span>v{capabilities.version}</span>
					</p>
				)}
			</aside>

			<div className="main-column">
				<div className="page">
					<header className="page-header">
						<div>
							<h1>{pages[page][0]}</h1>
							<p>{pages[page][1]}</p>
						</div>
						{page === "library" && importButton}
					</header>
					<div className="status" role="status">
						{busy ? "Aguarde…" : status}
					</div>

					{canApply && (page === "library" || page === "editor") && (
						<MonitorPicker
							value={policy.monitor}
							onChange={(monitor) => {
								localStorage.setItem(
									"desktop-monitor",
									monitor === null ? "" : String(monitor),
								);
								setPolicy((current) => ({ ...current, monitor }));
							}}
						/>
					)}

					{page === "library" && (
						<>
							<div className="toolbar">
								<fieldset className="segmented" aria-label="Tipos de mídia">
									{(
										[
											["all", "Todas"],
											["mp4", "Vídeos"],
											["gif", "GIFs"],
										] as const
									).map(([key, label]) => (
										<button
											type="button"
											key={key}
											aria-pressed={format === key}
											onClick={() => setFormat(key)}
										>
											{label}
										</button>
									))}
								</fieldset>
								<label className="search">
									<Icon name="search" />
									<input
										type="search"
										aria-label="Buscar na biblioteca"
										placeholder="Buscar por nome"
										value={search}
										onChange={(event) => setSearch(event.target.value)}
									/>
								</label>
								<button
									type="button"
									className="toggle"
									aria-pressed={favorites}
									onClick={() => setFavorites(!favorites)}
								>
									<Icon name="star" /> Favoritos
								</button>
								<button
									type="button"
									className="icon-button"
									aria-label="Atualizar biblioteca"
									title="Atualizar biblioteca"
									disabled={busy}
									onClick={() =>
										void run(async () => {
											setItems(await library.list());
											return "Biblioteca atualizada.";
										})
									}
								>
									<Icon name="refresh" />
								</button>
							</div>

							{items && visible.length === 0 && (
								<div className="library-empty">
									<img src={logo} alt="" width={64} height={64} />
									<h2>
										{items.length === 0
											? "Sua biblioteca está vazia"
											: "Nenhuma mídia encontrada"}
									</h2>
									{items.length === 0 ? (
										<>
											<p>
												Importe um MP4 ou GIF para dar movimento ao seu desktop.
											</p>
											<ol className="steps">
												<li>Importar</li>
												<li>Escolher o loop</li>
												<li>Aplicar</li>
											</ol>
											<div className="actions">
												{importButton}
												{canApply && (
													<button
														type="button"
														disabled={busy}
														onClick={() =>
															void run(async () => {
																setItems(await library.samples());
																showAll();
																return "Amostras importadas.";
															})
														}
													>
														Adicionar amostras
													</button>
												)}
											</div>
										</>
									) : (
										<div className="actions">
											<button type="button" onClick={showAll}>
												Limpar filtros
											</button>
										</div>
									)}
								</div>
							)}
							<ul className="grid" aria-label="Mídias da biblioteca">
								{visible.map((entry) => (
									<MediaCard
										key={entry.id}
										entry={entry}
										session={sessions.find((item) => item.id === entry.id)}
										busy={busy}
										canApply={canApply}
										onApply={() => apply(entry)}
										onEdit={() => openEditor(entry)}
										onRename={() => setEdit({ kind: "rename", entry })}
										onRemove={() => setEdit({ kind: "remove", entry })}
										onFavorite={() =>
											void run(async () => {
												update(
													await library.favorite(entry.id, !entry.favorite),
												);
												return entry.favorite
													? "Favorito removido."
													: "Adicionado aos favoritos.";
											})
										}
									/>
								))}
							</ul>
							{items && items.length > 0 && (
								<p className="library-count">
									{visible.length} de {items.length}{" "}
									{items.length === 1 ? "mídia" : "mídias"}
								</p>
							)}
						</>
					)}

					{page === "editor" &&
						(loopEntry ? (
							<div className="stack">
								<label className="editor-picker">
									Mídia
									<select
										value={loopEntry.id}
										onChange={(event) =>
											setLoopEntry(
												items?.find(
													(entry) => entry.id === Number(event.target.value),
												),
											)
										}
									>
										{editable.map((entry) => (
											<option key={entry.id} value={entry.id}>
												{entry.name}
											</option>
										))}
									</select>
								</label>
								<LoopEditor
									key={loopEntry.id}
									inline
									entry={loopEntry}
									defaultFit={fit}
									onClose={() => setLoopEntry(undefined)}
									onSave={(updated) => {
										update(updated);
										setLoopEntry(updated);
										setStatus("Edição salva.");
									}}
									onApply={
										canApply
											? (updated) => {
													update(updated);
													setLoopEntry(updated);
													apply(updated);
												}
											: undefined
									}
								/>
							</div>
						) : editable.length > 0 ? (
							<ul className="grid" aria-label="Escolha a mídia para editar">
								{editable.map((entry) => (
									<li className="card" key={entry.id}>
										<button
											type="button"
											className="pick"
											onClick={() => setLoopEntry(entry)}
										>
											<WallpaperThumbnail
												path={entry.path}
												id={entry.id}
												format={entry.format}
												available
											/>
											<span>{entry.name}</span>
										</button>
									</li>
								))}
							</ul>
						) : (
							<div className="library-empty">
								<h2>Nada para editar ainda</h2>
								<p>Importe um MP4 ou GIF para ajustar o loop.</p>
								<div className="actions">{importButton}</div>
							</div>
						))}

					{page === "monitors" && (
						<MonitorsPage
							monitors={displays.monitors}
							error={displays.error}
							items={items ?? []}
							sessions={sessions}
							busy={busy}
							canApply={canApply}
							onRefresh={displays.refresh}
							onAssign={assignMonitor}
							onAssignAll={applyEverywhere}
						/>
					)}

					{page === "settings" && (
						<div className="stack">
							<div className="panel">
								<h2>Papel de parede</h2>
								<fieldset className="fit-options">
									<legend>Enquadramento padrão</legend>
									{(
										[
											[
												"cover",
												"Preencher a tela",
												"Cobre tudo, podendo cortar as bordas.",
											],
											[
												"contain",
												"Ajustar à tela",
												"Mostra a mídia inteira, podendo sobrar margens.",
											],
										] as const
									).map(([value, label, note]) => (
										<label key={value}>
											<input
												type="radio"
												name="fit"
												checked={fit === value}
												onChange={() => {
													setFit(value);
													localStorage.setItem("wallpaper-fit", value);
												}}
											/>
											<span
												className={`fit-preview ${value}`}
												aria-hidden="true"
											>
												<i />
											</span>
											<strong>{label}</strong>
											<small>{note}</small>
										</label>
									))}
								</fieldset>
								<p className="muted">
									Usado na próxima aplicação. A reprodução fica sem áudio.
								</p>
							</div>

							<SystemSettings
								policy={policy}
								onChange={setPolicy}
								available={canApply}
							/>
							<div className="panel">
								<h2>Biblioteca</h2>
								<label className="setting-row">
									<span>Ordenar por</span>
									<select
										value={order}
										onChange={(event) => {
											const value =
												event.target.value === "name" ? "name" : "recent";
											setOrder(value);
											localStorage.setItem("library-order", value);
										}}
									>
										<option value="recent">Mais recentes</option>
										<option value="name">Nome</option>
									</select>
								</label>
							</div>
						</div>
					)}

					{page === "about" && <About capabilities={capabilities} />}
				</div>

				{session && (
					<div className="desktop-bar">
						<div className="now-playing">
							{active && (
								<WallpaperThumbnail
									key={active.id}
									path={active.path}
									id={active.id}
									format={active.format}
									available={active.available}
								/>
							)}
							<div>
								<small className={paused ? "" : "live"}>
									{paused ? "Pausa manual" : "Ativo"}
								</small>
								<strong>
									{sessions.length > 1
										? `${sessions.length} wallpapers ativos`
										: (active?.name ?? "Papel de parede")}
								</strong>
							</div>
						</div>
						<div className="actions">
							<button
								type="button"
								disabled={busy}
								onClick={() =>
									void run(async () => {
										setSessions(await desktop.pause(!paused));
										return "";
									})
								}
							>
								<Icon name={paused ? "play" : "pause"} />
								{paused ? "Retomar" : "Pausar"}
							</button>
							<button
								type="button"
								disabled={busy}
								onClick={() =>
									void run(async () => {
										setSessions(await desktop.stop());
										return "Papel de parede removido.";
									})
								}
							>
								<Icon name="stop" /> Remover
							</button>
						</div>
					</div>
				)}
			</div>
			{edit && (
				<LibraryDialog
					edit={edit}
					onCancel={() => setEdit(undefined)}
					onConfirm={(name) => {
						setEdit(undefined);
						void run(async () => {
							if (edit.kind === "rename") {
								update(await library.rename(edit.entry.id, name));
								return "Nome atualizado.";
							}
							setSessions(await desktop.stop(edit.entry.id));
							const result = await library.remove(edit.entry.id);
							setItems((old) =>
								old?.filter((item) => item.id !== edit.entry.id),
							);
							return result.cleanupPending
								? "Item excluído. A limpeza da cópia será tentada novamente."
								: "Item excluído da biblioteca.";
						});
					}}
				/>
			)}
		</main>
	);
}

const root = document.getElementById("root");
if (root) createRoot(root).render(<App />);
