import { useState } from "react";
import { Icon } from "./icons";
import {
	formatDuration,
	formatSize,
	type Wallpaper,
	type WallpaperSession,
} from "./library";
import { timecode } from "./Timeline";
import { WallpaperThumbnail } from "./WallpaperThumbnail";

export function MediaCard({
	entry,
	session,
	busy,
	canApply,
	onApply,
	onEdit,
	onFavorite,
	onRename,
	onRemove,
}: {
	entry: Wallpaper;
	session?: WallpaperSession;
	busy: boolean;
	canApply: boolean;
	onApply: () => void;
	onEdit: () => void;
	onFavorite: () => void;
	onRename: () => void;
	onRemove: () => void;
}) {
	const [hover, setHover] = useState(false);
	const reducedMotion = () =>
		window.matchMedia("(prefers-reduced-motion: reduce)").matches;

	return (
		<li
			className={session ? "card active-card" : "card"}
			onPointerEnter={() => setHover(!reducedMotion())}
			onPointerLeave={() => setHover(false)}
		>
			<div className="card-media">
				<WallpaperThumbnail
					path={entry.path}
					id={entry.id}
					format={entry.format}
					available={entry.available}
					playing={hover}
				/>
				<span className="badge format">{entry.format.toUpperCase()}</span>
				<span className="badge duration">
					{formatDuration(entry.durationMs)}
				</span>
				{session && (
					<span className="badge active">
						{session.paused ? "Pausado" : "No desktop"}
					</span>
				)}
				<button
					type="button"
					className="favorite"
					aria-label={`Favorito: ${entry.name}`}
					title={entry.favorite ? "Remover dos favoritos" : "Favoritar"}
					aria-pressed={entry.favorite}
					disabled={busy}
					onClick={onFavorite}
				>
					<Icon name="star" />
				</button>
			</div>
			<div className="card-body">
				<h2 title={entry.name}>{entry.name}</h2>
				<p>
					{entry.width} × {entry.height} · {formatSize(entry.sizeBytes)}
				</p>
				<p>
					{entry.loopRange
						? `Loop ${timecode(entry.loopRange.startMs)} – ${timecode(entry.loopRange.endMs)}`
						: "Loop na duração inteira"}
				</p>
				<div className="card-actions">
					<button
						className="primary"
						type="button"
						disabled={!canApply || !entry.available || busy}
						onClick={onApply}
					>
						<Icon name="play" /> Aplicar
					</button>
					{(
						[
							["editor", "Editar loop", onEdit, !entry.available],
							["rename", "Renomear", onRename, false],
							["trash", "Excluir", onRemove, false],
						] as const
					).map(([icon, label, action, unavailable]) => (
						<button
							key={icon}
							type="button"
							className="icon-button"
							aria-label={`${label}: ${entry.name}`}
							title={label}
							disabled={busy || unavailable}
							onClick={action}
						>
							<Icon name={icon} />
						</button>
					))}
				</div>
			</div>
		</li>
	);
}
