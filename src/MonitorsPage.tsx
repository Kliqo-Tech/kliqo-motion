import { useState } from "react";
import { Icon } from "./icons";
import type { Wallpaper, WallpaperSession } from "./library";
import { arrangement, type Monitor, sessionFor } from "./monitors";
import { WallpaperThumbnail } from "./WallpaperThumbnail";

export function MonitorsPage({
	monitors,
	error,
	items,
	sessions,
	busy,
	canApply,
	onRefresh,
	onAssign,
	onAssignAll,
}: {
	monitors: Monitor[];
	error: string;
	items: Wallpaper[];
	sessions: WallpaperSession[];
	busy: boolean;
	canApply: boolean;
	onRefresh: () => void;
	onAssign: (monitor: number, id: number | null) => void;
	onAssignAll: (id: number) => void;
}) {
	const [chosen, setChosen] = useState<number>();
	const selected = monitors.find((m) => m.id === chosen) ?? monitors[0];
	const wallpaperOn = (monitor: number) => {
		const session = sessionFor(sessions, monitor);
		return {
			session,
			entry: items.find((item) => item.id === session?.id),
		};
	};

	if (!canApply || !selected) {
		return (
			<div className="library-empty">
				<h2>Nenhum monitor disponível</h2>
				<p>
					{error ||
						(canApply
							? "Conecte uma tela e detecte novamente."
							: "Aguarda um motor de desktop disponível neste sistema.")}
				</p>
				<div className="actions">
					<button type="button" onClick={onRefresh}>
						<Icon name="refresh" /> Detectar telas
					</button>
				</div>
			</div>
		);
	}

	const { ratio, boxes } = arrangement(monitors);
	const current = wallpaperOn(selected.id);
	const number = monitors.indexOf(selected) + 1;
	const available = items.filter((item) => item.available);

	return (
		<div className="stack">
			<div className="panel">
				<div className="panel-heading">
					<h2>
						{monitors.length}{" "}
						{monitors.length === 1 ? "tela detectada" : "telas detectadas"}
					</h2>
					<button type="button" onClick={onRefresh}>
						<Icon name="refresh" /> Detectar telas
					</button>
				</div>
				<div className="monitor-stage">
					<div
						className="monitor-map"
						style={{
							aspectRatio: ratio,
							width: `min(100%, ${Math.round(250 * ratio)}px)`,
						}}
					>
						{boxes.map(({ monitor, ...box }, index) => {
							const { entry } = wallpaperOn(monitor.id);
							return (
								<button
									type="button"
									key={monitor.id}
									className="monitor-box"
									aria-pressed={monitor.id === selected.id}
									aria-label={`Tela ${index + 1}: ${monitor.name}, ${entry?.name ?? "sem wallpaper"}`}
									style={{
										left: `${box.left}%`,
										top: `${box.top}%`,
										width: `${box.width}%`,
										height: `${box.height}%`,
									}}
									onClick={() => setChosen(monitor.id)}
								>
									{entry && (
										<WallpaperThumbnail
											key={entry.id}
											path={entry.path}
											id={entry.id}
											format={entry.format}
											available={entry.available}
										/>
									)}
									<span className="monitor-number">{index + 1}</span>
									<span className="monitor-label">
										{entry?.name ?? "Sem wallpaper"}
									</span>
								</button>
							);
						})}
					</div>
				</div>
				<p className="muted">
					Clique em uma tela e escolha abaixo o papel de parede dela.
				</p>
			</div>

			<div className="panel">
				<div className="panel-heading">
					<div>
						<h2>
							Tela {number} · {selected.name}
						</h2>
						<p className="monitor-details">
							{selected.width} × {selected.height} ({selected.scale}×) ·{" "}
							{current.entry
								? `${current.session?.paused ? "Pausado" : "Exibindo"}: ${current.entry.name}`
								: "Sem wallpaper"}
						</p>
					</div>
					<div className="actions">
						{monitors.length > 1 && (
							<button
								type="button"
								disabled={busy || !current.entry}
								onClick={() => current.entry && onAssignAll(current.entry.id)}
							>
								<Icon name="copy" /> Usar em todas
							</button>
						)}
						<button
							type="button"
							disabled={busy || !current.session}
							onClick={() => onAssign(selected.id, null)}
						>
							<Icon name="stop" /> Remover desta tela
						</button>
					</div>
				</div>
				{available.length === 0 ? (
					<p className="muted">
						Importe um MP4 ou GIF na Biblioteca para escolher aqui.
					</p>
				) : (
					<ul className="monitor-media" aria-label="Papéis de parede">
						{available.map((entry) => (
							<li className="card" key={entry.id}>
								<button
									type="button"
									className="pick"
									disabled={busy}
									aria-pressed={current.entry?.id === entry.id}
									onClick={() => onAssign(selected.id, entry.id)}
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
				)}
			</div>
		</div>
	);
}
