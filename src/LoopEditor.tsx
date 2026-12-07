import { convertFileSrc } from "@tauri-apps/api/core";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { type GifFrames, GifLoop } from "./GifLoop";
import {
	type Adjustments,
	type LoopRange,
	library,
	libraryError,
	type MediaFit,
	type Wallpaper,
	type WallpaperFit,
} from "./library";
import { Timeline, timecode } from "./Timeline";
import { WallpaperThumbnail } from "./WallpaperThumbnail";

export function parseLoop(
	start: string,
	end: string,
	durationMs: number,
): LoopRange | undefined {
	if (!/^\d+$/.test(start) || !/^\d+$/.test(end)) return;
	const startMs = Number(start);
	const endMs = Number(end);
	if (
		Number.isSafeInteger(startMs) &&
		Number.isSafeInteger(endMs) &&
		startMs < endMs &&
		endMs <= durationMs
	) {
		return { startMs, endMs };
	}
}

const fitOptions: Record<MediaFit, { label: string; description: string }> = {
	inherit: {
		label: "Usar padrão",
		description: "Segue o enquadramento definido em Configurações.",
	},
	cover: {
		label: "Preencher",
		description: "Cobre toda a tela e pode cortar as bordas.",
	},
	contain: {
		label: "Ajustar",
		description: "Mantém a mídia inteira e pode deixar margens.",
	},
	stretch: {
		label: "Esticar",
		description: "Ocupa toda a tela e pode alterar as proporções.",
	},
};

const fitModes: MediaFit[] = ["inherit", "cover", "contain", "stretch"];

const defaultAdjustments: Adjustments = {
	speed: 1,
	zoom: 1,
	offsetX: 0,
	offsetY: 0,
	brightness: 1,
	contrast: 1,
	saturation: 1,
};

const adjustmentControls = [
	{ field: "speed", label: "Velocidade", min: 0.5, max: 2, step: 0.05 },
	{ field: "zoom", label: "Zoom", min: 1, max: 3, step: 0.05 },
	{
		field: "offsetX",
		label: "Posição horizontal",
		min: -0.5,
		max: 0.5,
		step: 0.01,
	},
	{
		field: "offsetY",
		label: "Posição vertical",
		min: -0.5,
		max: 0.5,
		step: 0.01,
	},
	{ field: "brightness", label: "Brilho", min: 0, max: 2, step: 0.05 },
	{ field: "contrast", label: "Contraste", min: 0, max: 2, step: 0.05 },
	{ field: "saturation", label: "Saturação", min: 0, max: 2, step: 0.05 },
] as const;

export function LoopEditor({
	entry,
	defaultFit,
	onClose,
	onSave,
	inline = false,
	onApply,
}: {
	entry: Wallpaper;
	defaultFit: WallpaperFit;
	onClose: () => void;
	onSave: (entry: Wallpaper) => void;
	inline?: boolean;
	onApply?: (entry: Wallpaper) => void;
}) {
	const modal = useRef<HTMLDialogElement>(null);
	const video = useRef<HTMLVideoElement>(null);
	const [start, setStart] = useState(String(entry.loopRange?.startMs ?? 0));
	const [end, setEnd] = useState(
		String(entry.loopRange?.endMs ?? entry.durationMs),
	);
	const [fit, setFit] = useState<MediaFit>(entry.fit ?? "inherit");
	const [adjustments, setAdjustments] = useState(
		entry.adjustments ?? defaultAdjustments,
	);
	const previewStyle = {
		"--media-transform": `translate(${adjustments.offsetX * 100}%, ${adjustments.offsetY * 100}%) scale(${adjustments.zoom})`,
		"--media-filter": `brightness(${adjustments.brightness}) contrast(${adjustments.contrast}) saturate(${adjustments.saturation})`,
	} as CSSProperties;
	const previewFit = fit === "inherit" ? defaultFit : fit;
	const [playing, setPlaying] = useState(false);
	const [gifFrames, setGifFrames] = useState<GifFrames>();
	const [position, setPosition] = useState<number>();
	const [ready, setReady] = useState(false);
	const [previewError, setPreviewError] = useState("");
	const [error, setError] = useState("");
	const [saving, setSaving] = useState(false);
	const range = parseLoop(start, end, entry.durationMs);
	const startMs = range?.startMs;
	const endMs = range?.endMs;
	const videoPreview = entry.available && entry.format === "mp4";
	const gifPreview = entry.available && entry.format === "gif";

	useEffect(() => {
		if (!inline) modal.current?.showModal();
	}, [inline]);

	useEffect(() => {
		if (!playing || startMs === undefined || endMs === undefined) return;
		const player = video.current;
		if (!player) return;
		let frame = 0;
		const checkBoundary = () => {
			if (!player.seeking && player.currentTime * 1000 >= endMs) {
				player.currentTime = startMs / 1000;
			}
			frame = requestAnimationFrame(checkBoundary);
		};
		frame = requestAnimationFrame(checkBoundary);
		return () => cancelAnimationFrame(frame);
	}, [playing, startMs, endMs]);

	useEffect(() => {
		if (video.current) video.current.playbackRate = adjustments.speed;
	}, [adjustments.speed]);

	function stop() {
		video.current?.pause();
		setPlaying(false);
	}

	async function play() {
		if (!range) return;
		setPosition(undefined);
		if (gifPreview) {
			setPlaying(true);
			return;
		}
		const player = video.current;
		if (!player) return;
		player.defaultMuted = true;
		player.muted = true;
		player.playbackRate = adjustments.speed;
		try {
			player.currentTime = range.startMs / 1000;
			await player.play();
			setPlaying(true);
		} catch {
			setPlaying(false);
			setPreviewError("O WebView não conseguiu reproduzir este vídeo.");
		}
	}

	function seek(time: number) {
		stop();
		setPosition(time);
		if (video.current && ready) {
			video.current.currentTime = time / 1000;
		}
	}

	function setMarker(set: (value: string) => void, value: string) {
		stop();
		setPosition(undefined);
		set(value);
		setError("");
	}

	async function save(apply = false) {
		if (!range || saving) return;
		stop();
		setSaving(true);
		setError("");
		try {
			const updated = await library.saveEdit(entry.id, range, fit, adjustments);
			setSaving(false);
			if (apply && onApply) onApply(updated);
			else onSave(updated);
		} catch (failure) {
			setError(libraryError(failure));
			setSaving(false);
		}
	}

	return (
		<dialog
			open={inline || undefined}
			className={inline ? "loop-editor inline-editor" : "loop-editor"}
			ref={modal}
			aria-labelledby="loop-title"
			onCancel={(event) => {
				event.preventDefault();
				if (!saving) onClose();
			}}
		>
			<header className="editor-heading">
				<div>
					<h2 id="loop-title">Editar wallpaper</h2>
					<p className="loop-name">{entry.name}</p>
				</div>
			</header>
			<div className="editor-workspace">
				<div
					className="editor-viewer"
					data-fit={previewFit}
					style={previewStyle}
				>
					{gifPreview && !previewError ? (
						<GifLoop
							id={entry.id}
							startMs={startMs}
							endMs={endMs}
							playing={playing}
							speed={adjustments.speed}
							onFrames={setGifFrames}
							positionMs={position}
							onReady={setReady}
							onError={setPreviewError}
						/>
					) : videoPreview && !previewError ? (
						<video
							ref={video}
							className="loop-video"
							src={convertFileSrc(entry.path)}
							muted
							playsInline
							preload="auto"
							onLoadedMetadata={(event) => {
								if (startMs) event.currentTarget.currentTime = startMs / 1000;
								setReady(true);
							}}
							onEnded={() => {
								if (playing) void play();
							}}
							onError={() => {
								setPlaying(false);
								setPreviewError(
									"Prévia indisponível neste WebView. Use o app nativo para testar.",
								);
							}}
						/>
					) : (
						<WallpaperThumbnail
							key={entry.id}
							id={entry.id}
							path={entry.path}
							format={entry.format}
							available={entry.available}
						/>
					)}
					{previewError && <p role="status">{previewError}</p>}
				</div>
				<div className="editor-controls">
					<div className="editor-inspector-heading">
						<h3>Intervalo A–B</h3>
						<span>{timecode(entry.durationMs)}</span>
					</div>
					<div className="loop-fields">
						<label>
							<span>
								<b>A</b> Início (ms)
							</span>
							<input
								type="number"
								min={0}
								max={entry.durationMs - 1}
								step={1}
								value={start}
								onChange={(event) => setMarker(setStart, event.target.value)}
								disabled={saving}
							/>
							<input
								type="range"
								aria-label="Marcador de início A"
								min={0}
								max={entry.durationMs - 1}
								value={range?.startMs ?? 0}
								onChange={(event) => setMarker(setStart, event.target.value)}
								disabled={saving}
							/>
						</label>
						<label>
							<span>
								<b>B</b> Fim (ms)
							</span>
							<input
								type="number"
								min={1}
								max={entry.durationMs}
								step={1}
								value={end}
								onChange={(event) => setMarker(setEnd, event.target.value)}
								disabled={saving}
							/>
							<input
								type="range"
								aria-label="Marcador de fim B"
								min={1}
								max={entry.durationMs}
								value={range?.endMs ?? entry.durationMs}
								onChange={(event) => setMarker(setEnd, event.target.value)}
								disabled={saving}
							/>
						</label>
					</div>
					<p className="loop-duration" role="status">
						{error ||
							(range
								? `Trecho de ${timecode(Math.round((range.endMs - range.startMs) / adjustments.speed))}`
								: "Defina A antes de B, dentro da duração da mídia.")}
					</p>
					<label className="editor-framing">
						<span>Enquadramento</span>
						<select
							value={fit}
							onChange={(event) => {
								const selected = fitModes.find(
									(mode) => mode === event.target.value,
								);
								if (selected) setFit(selected);
							}}
							aria-describedby="editor-fit-description"
							disabled={saving}
						>
							{fitModes.map((mode) => (
								<option key={mode} value={mode}>
									{mode === "inherit"
										? `Usar padrão (${fitOptions[defaultFit].label})`
										: fitOptions[mode].label}
								</option>
							))}
						</select>
						<small id="editor-fit-description">
							{fitOptions[fit].description}
						</small>
					</label>
					<details className="editor-adjustments">
						<summary>Velocidade e imagem</summary>
						<div className="editor-adjustment-fields">
							{adjustmentControls.map(({ field, label, min, max, step }) => (
								<label key={field}>
									<span>{label}</span>
									<output>
										{field === "speed"
											? `${adjustments[field].toLocaleString("pt-BR")}×`
											: `${Math.round(adjustments[field] * 100)}%`}
									</output>
									<input
										type="range"
										aria-label={label}
										min={min}
										max={max}
										step={step}
										value={adjustments[field]}
										disabled={saving}
										onChange={(event) => {
											const value = event.currentTarget.valueAsNumber;
											setAdjustments((current) => ({
												...current,
												[field]: value,
											}));
										}}
									/>
								</label>
							))}
							<button
								type="button"
								disabled={saving}
								onClick={() => setAdjustments(defaultAdjustments)}
							>
								Restaurar ajustes
							</button>
						</div>
					</details>
				</div>
			</div>
			<Timeline
				entry={entry}
				gifFrames={gifFrames}
				startMs={startMs}
				endMs={endMs}
				position={position}
				onSeek={seek}
				disabled={saving || !ready}
				previewError={!!previewError}
			/>
			<div className="actions editor-actions">
				{(videoPreview || gifPreview) && !previewError && (
					<button
						type="button"
						disabled={saving || !range || !ready}
						onClick={() => (playing ? stop() : void play())}
					>
						{playing ? "Pausar prévia" : "Testar loop sem áudio"}
					</button>
				)}
				<button
					type="button"
					disabled={saving}
					onClick={() => {
						stop();
						setPosition(undefined);
						setStart("0");
						setEnd(String(entry.durationMs));
						setError("");
					}}
				>
					Restaurar duração inteira
				</button>
				<button type="button" disabled={saving} onClick={onClose}>
					Cancelar
				</button>
				<button
					type="button"
					className="primary"
					disabled={!range || saving}
					onClick={() => void save()}
				>
					Salvar edição
				</button>
				{onApply && (
					<button
						type="button"
						className="primary"
						disabled={!range || saving}
						onClick={() => void save(true)}
					>
						Salvar e aplicar
					</button>
				)}
			</div>
		</dialog>
	);
}
