import { convertFileSrc } from "@tauri-apps/api/core";
import { useEffect, useRef, useState } from "react";
import { desktop, type Wallpaper } from "./library";

function loadFrame(
	path: string,
	format: Wallpaper["format"],
	paint: (frame: CanvasImageSource, width: number, height: number) => void,
) {
	const source = convertFileSrc(path);
	if (format === "gif") {
		const image = new Image();
		image.onload = () => paint(image, image.naturalWidth, image.naturalHeight);
		image.src = source;
		return () => {
			image.onload = null;
			image.removeAttribute("src");
		};
	}

	const video = document.createElement("video");
	video.muted = true;
	video.preload = "auto";
	const draw = () => {
		paint(video, video.videoWidth, video.videoHeight);
		video.removeAttribute("src");
		video.load();
	};
	video.addEventListener("loadeddata", draw, { once: true });
	video.src = source;
	return () => {
		video.removeEventListener("loadeddata", draw);
		video.removeAttribute("src");
		video.load();
	};
}

export function WallpaperThumbnail({
	path,
	format,
	available,
	id,
	playing = false,
}: Pick<Wallpaper, "path" | "format" | "available"> & {
	id?: number;
	playing?: boolean;
}) {
	const canvas = useRef<HTMLCanvasElement>(null);
	const [visible, setVisible] = useState(false);
	const [painted, setPainted] = useState(false);

	useEffect(() => {
		if (!canvas.current || visible) return;
		const observer = new IntersectionObserver(
			(entries) => {
				if (entries.some((entry) => entry.isIntersecting)) {
					setVisible(true);
					observer.disconnect();
				}
			},
			{ rootMargin: "96px" },
		);
		observer.observe(canvas.current);
		return () => observer.disconnect();
	}, [visible]);

	useEffect(() => {
		if (!visible || !available) return;
		let cancelled = false;
		let cleanup: (() => void) | undefined;
		let objectUrl: string | undefined;
		const paint = (frame: CanvasImageSource, width: number, height: number) => {
			const target = canvas.current;
			const context = target?.getContext("2d");
			if (cancelled || !target || !context || !width || !height) return;
			const scale = Math.max(target.width / width, target.height / height);
			const scaledWidth = width * scale;
			const scaledHeight = height * scale;
			context.drawImage(
				frame,
				(target.width - scaledWidth) / 2,
				(target.height - scaledHeight) / 2,
				scaledWidth,
				scaledHeight,
			);
			setPainted(true);
		};
		const fallback = () => {
			if (!cancelled) cleanup = loadFrame(path, format, paint);
		};
		if (id === undefined) {
			fallback();
		} else {
			void desktop
				.thumbnail(id)
				.then((bytes) => {
					if (cancelled) return;
					const buffer = Array.isArray(bytes)
						? Uint8Array.from(bytes).buffer
						: bytes;
					objectUrl = URL.createObjectURL(
						new Blob([buffer], { type: "image/jpeg" }),
					);
					const frame = new Image();
					frame.onload = () =>
						paint(frame, frame.naturalWidth, frame.naturalHeight);
					frame.onerror = fallback;
					frame.src = objectUrl;
				})
				.catch(fallback);
		}
		return () => {
			cancelled = true;
			cleanup?.();
			if (objectUrl) URL.revokeObjectURL(objectUrl);
		};
	}, [available, format, id, path, visible]);

	return (
		<div className="thumbnail">
			<span className="thumbnail-label">
				{available ? format.toUpperCase() : "Arquivo ausente"}
			</span>
			<canvas
				ref={canvas}
				width={360}
				height={202}
				aria-label="Miniatura"
				className={painted && available ? "thumbnail-loaded" : undefined}
			/>
			{playing &&
				available &&
				(format === "gif" ? (
					<img className="thumbnail-motion" src={convertFileSrc(path)} alt="" />
				) : (
					<video
						className="thumbnail-motion"
						src={convertFileSrc(path)}
						muted
						autoPlay
						loop
						playsInline
					/>
				))}
		</div>
	);
}
