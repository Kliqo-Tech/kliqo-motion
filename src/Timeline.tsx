import { convertFileSrc } from "@tauri-apps/api/core";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { drawGifFrame, type GifFrames, gifFrameAt } from "./GifLoop";
import type { Wallpaper } from "./library";

const sampleCount = 8;

export function timelineTimes(durationMs: number) {
	const last = Math.max(0, durationMs - 1);
	return [
		...new Set(
			Array.from({ length: sampleCount }, (_, index) =>
				Math.round((last * index) / (sampleCount - 1)),
			),
		),
	];
}

export function timecode(ms: number) {
	const seconds = Math.floor(ms / 1000);
	return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}.${String(Math.floor(ms % 1000)).padStart(3, "0")}`;
}

function waitForVideo(
	video: HTMLVideoElement,
	event: string,
	signal: AbortSignal,
) {
	return new Promise<void>((resolve, reject) => {
		if (signal.aborted) {
			reject(signal.reason);
			return;
		}
		function finish(failure?: unknown) {
			signal.removeEventListener("abort", cancel);
			video.removeEventListener(event, succeed);
			video.removeEventListener("error", fail);
			if (failure === undefined) resolve();
			else reject(failure);
		}
		function cancel() {
			finish(signal.reason);
		}
		function succeed() {
			finish();
		}
		function fail() {
			finish(new Error("Mídia indisponível."));
		}
		signal.addEventListener("abort", cancel, { once: true });
		video.addEventListener(event, succeed, { once: true });
		video.addEventListener("error", fail, { once: true });
	});
}

async function sampleVideo(
	path: string,
	times: number[],
	paint: (index: number, video: HTMLVideoElement) => void,
	signal: AbortSignal,
) {
	const decoder = document.createElement("video");
	decoder.defaultMuted = true;
	decoder.muted = true;
	decoder.preload = "auto";
	try {
		const loaded = waitForVideo(decoder, "loadeddata", signal);
		decoder.src = convertFileSrc(path);
		await loaded;
		for (const [index, time] of times.entries()) {
			if (signal.aborted) return;
			// A frame is available just before EOF, where seeking to duration can show black.
			const end = Number.isFinite(decoder.duration)
				? Math.max(0, decoder.duration - 0.04)
				: time / 1000;
			const target = Math.min(time / 1000, end);
			if (Math.abs(decoder.currentTime - target) > 0.001) {
				const seek = waitForVideo(decoder, "seeked", signal);
				decoder.currentTime = target;
				await seek;
			}
			paint(index, decoder);
		}
	} finally {
		decoder.removeAttribute("src");
		decoder.load();
	}
}

export function Timeline({
	entry,
	gifFrames,
	startMs,
	endMs,
	position,
	onSeek,
	disabled,
	previewError,
}: {
	entry: Wallpaper;
	gifFrames?: GifFrames;
	startMs?: number;
	endMs?: number;
	position?: number;
	onSeek: (time: number) => void;
	disabled: boolean;
	previewError: boolean;
}) {
	const canvases = useRef<Array<HTMLCanvasElement | null>>([]);
	const [painted, setPainted] = useState(0);
	const [failed, setFailed] = useState(false);
	const { path, format, durationMs } = entry;
	const times = timelineTimes(durationMs);

	useEffect(() => {
		if (format !== "gif" || !gifFrames) return;
		for (const [index, time] of timelineTimes(durationMs).entries()) {
			const canvas = canvases.current[index];
			if (canvas)
				drawGifFrame(canvas, gifFrames, gifFrameAt(gifFrames.starts, time));
		}
	}, [format, gifFrames, durationMs]);

	useEffect(() => {
		if (format !== "mp4" || previewError) return;
		const controller = new AbortController();
		const timeout = window.setTimeout(() => controller.abort(), 12000);
		void sampleVideo(
			path,
			timelineTimes(durationMs),
			(index, decoder) => {
				const canvas = canvases.current[index];
				const context = canvas?.getContext("2d");
				if (!canvas || !context || !decoder.videoWidth || !decoder.videoHeight)
					return;
				const scale = Math.max(
					canvas.width / decoder.videoWidth,
					canvas.height / decoder.videoHeight,
				);
				const w = decoder.videoWidth * scale;
				const h = decoder.videoHeight * scale;
				context.drawImage(
					decoder,
					(canvas.width - w) / 2,
					(canvas.height - h) / 2,
					w,
					h,
				);
				setPainted(index + 1);
			},
			controller.signal,
		)
			.catch(() => {
				if (canvases.current[0]?.isConnected) setFailed(true);
			})
			.finally(() => window.clearTimeout(timeout));
		return () => {
			window.clearTimeout(timeout);
			controller.abort();
		};
	}, [format, path, durationMs, previewError]);

	return (
		<section className="timeline" aria-label="Linha do tempo">
			<div className="timeline-heading">
				<h3>Linha do tempo</h3>
				{(previewError || failed) && (
					<span>Algumas miniaturas não estão disponíveis</span>
				)}
			</div>
			<div
				className="filmstrip"
				style={{ "--frames": times.length } as CSSProperties}
			>
				{times.map((time, index) => {
					const hasFrame = gifFrames ? true : index < painted;
					return (
						<button
							key={time}
							type="button"
							className="timeline-frame"
							disabled={disabled}
							aria-label={`Ir para ${timecode(time)}`}
							onClick={() => onSeek(time)}
						>
							<canvas
								ref={(node) => {
									canvases.current[index] = node;
								}}
								width={gifFrames?.width ?? 144}
								height={gifFrames?.height ?? 81}
								hidden={!hasFrame}
							/>
							<time>{timecode(time)}</time>
						</button>
					);
				})}
				{startMs !== undefined && endMs !== undefined && (
					<div
						className="timeline-selection"
						aria-hidden="true"
						style={{
							left: `${(startMs / durationMs) * 100}%`,
							width: `${((endMs - startMs) / durationMs) * 100}%`,
						}}
					>
						<span>A</span>
						<span>B</span>
					</div>
				)}
				{position !== undefined && (
					<div
						className="timeline-cursor"
						aria-hidden="true"
						style={{ left: `${(position / durationMs) * 100}%` }}
					/>
				)}
			</div>
		</section>
	);
}
