import { invoke } from "@tauri-apps/api/core";
import { useEffect, useRef, useState } from "react";
import { libraryError } from "./library";

export interface GifFrames {
	width: number;
	height: number;
	starts: number[];
	duration: number;
	buffer: ArrayBuffer;
	stride: number;
}

const headerBytes = 12;
const maxBytes = 32 * 1024 * 1024;

export function parseGifFrames(buffer: ArrayBuffer): GifFrames {
	if (buffer.byteLength < headerBytes || buffer.byteLength > maxBytes) {
		throw new Error("Dados de prévia inválidos.");
	}
	const packet = new DataView(buffer);
	const width = packet.getUint32(0, true);
	const height = packet.getUint32(4, true);
	const count = packet.getUint32(8, true);
	const stride = 4 + width * height * 4;
	if (
		width < 1 ||
		height < 1 ||
		width > 240 ||
		height > 240 ||
		count < 1 ||
		count > 1500 ||
		headerBytes + count * stride !== buffer.byteLength
	) {
		throw new Error("Dados de prévia inválidos.");
	}
	const starts: number[] = [];
	let duration = 0;
	for (let index = 0; index < count; index++) {
		const delay = packet.getUint32(headerBytes + index * stride, true);
		if (delay === 0) throw new Error("Quadro sem duração.");
		starts.push(duration);
		duration += delay;
	}
	return { width, height, starts, duration, buffer, stride };
}

export function gifFrameAt(starts: number[], position: number): number {
	let lower = 0;
	let upper = starts.length;
	while (upper - lower > 1) {
		const middle = (lower + upper) >>> 1;
		if (starts[middle] <= position) lower = middle;
		else upper = middle;
	}
	return lower;
}

export function loopPosition(
	startMs: number,
	endMs: number,
	elapsedMs: number,
) {
	return startMs + (elapsedMs % (endMs - startMs));
}

export function drawGifFrame(
	target: HTMLCanvasElement,
	frames: GifFrames,
	index: number,
) {
	const { buffer, width, height, stride } = frames;
	const offset = headerBytes + index * stride + 4;
	const pixels = new Uint8ClampedArray(buffer, offset, width * height * 4);
	target
		.getContext("2d")
		?.putImageData(new ImageData(pixels, width, height), 0, 0);
}

export function GifLoop({
	id,
	startMs,
	endMs,
	playing,
	speed,
	onFrames,
	positionMs,
	onReady,
	onError,
}: {
	id: number;
	startMs?: number;
	endMs?: number;
	playing: boolean;
	speed: number;
	onFrames: (frames: GifFrames) => void;
	positionMs?: number;
	onReady: (ready: boolean) => void;
	onError: (message: string) => void;
}) {
	const canvas = useRef<HTMLCanvasElement>(null);
	const [frames, setFrames] = useState<GifFrames>();

	useEffect(() => {
		let active = true;
		void invoke<ArrayBuffer | number[]>("prepare_gif_preview", { id })
			.then((packet) => {
				if (!active) return;
				const decoded = parseGifFrames(
					Array.isArray(packet) ? Uint8Array.from(packet).buffer : packet,
				);
				setFrames(decoded);
				onFrames(decoded);
				onReady(true);
			})
			.catch((failure) => {
				if (active)
					onError(
						failure instanceof Error
							? "Não foi possível preparar a prévia do GIF."
							: libraryError(failure),
					);
			});
		return () => {
			active = false;
		};
	}, [id, onError, onFrames, onReady]);

	useEffect(() => {
		if (!frames || !canvas.current) return;
		drawGifFrame(
			canvas.current,
			frames,
			gifFrameAt(frames.starts, positionMs ?? startMs ?? 0),
		);
	}, [frames, positionMs, startMs]);

	useEffect(() => {
		if (
			!canvas.current ||
			!frames ||
			!playing ||
			startMs === undefined ||
			endMs === undefined
		)
			return;
		const target = canvas.current;
		const end = Math.min(endMs, frames.duration);
		if (startMs >= end) return;
		const started = performance.now();
		let lastIndex = -1;
		let frame = 0;
		const render = (timestamp: number) => {
			const index = gifFrameAt(
				frames.starts,
				loopPosition(startMs, end, (timestamp - started) * speed),
			);
			if (index !== lastIndex) {
				drawGifFrame(target, frames, index);
				lastIndex = index;
			}
			frame = requestAnimationFrame(render);
		};
		frame = requestAnimationFrame(render);
		return () => cancelAnimationFrame(frame);
	}, [frames, startMs, endMs, playing, speed]);

	return frames ? (
		<canvas
			className="loop-video loop-gif"
			ref={canvas}
			width={frames.width}
			height={frames.height}
			aria-label="Prévia do GIF"
		/>
	) : (
		<p role="status">Preparando prévia do GIF…</p>
	);
}
