import { invoke } from "@tauri-apps/api/core";
import type { DesktopPolicy } from "./SystemSettings";

export interface LoopRange {
	startMs: number;
	endMs: number;
}

export interface Wallpaper {
	id: number;
	name: string;
	format: "mp4" | "gif";
	durationMs: number;
	width: number;
	height: number;
	sizeBytes: number;
	path: string;
	available: boolean;
	favorite: boolean;
	loopRange?: LoopRange | null;
	fit?: MediaFit;
	adjustments?: Adjustments;
}

export interface ImportResult {
	entry: Wallpaper;
	duplicate: boolean;
}

export type WallpaperFit = "cover" | "contain" | "stretch";
export type MediaFit = WallpaperFit | "inherit";
export interface Adjustments {
	speed: number;
	zoom: number;
	offsetX: number;
	offsetY: number;
	brightness: number;
	contrast: number;
	saturation: number;
}

export interface WallpaperSession {
	id: number;
	paused: boolean;
	monitor: number | null;
}

export const desktop = {
	status: () => invoke<WallpaperSession[]>("wallpaper_session"),
	apply: (id: number, fit: WallpaperFit, policy: DesktopPolicy) =>
		invoke<WallpaperSession[]>("apply_wallpaper", { id, fit, policy }),
	pause: (paused: boolean) =>
		invoke<WallpaperSession[]>("pause_wallpaper", { paused }),
	stop: (id?: number, monitor?: number) =>
		invoke<WallpaperSession[]>("stop_wallpaper", { id, monitor }),
	thumbnail: (id: number) =>
		invoke<ArrayBuffer | number[]>("wallpaper_thumbnail", { id }),
};

export const library = {
	samples: () => invoke<Wallpaper[]>("import_wallpaper_samples"),
	list: () => invoke<Wallpaper[]>("list_wallpapers"),
	import: () => invoke<ImportResult | null>("import_wallpaper"),
	rename: (id: number, name: string) =>
		invoke<Wallpaper>("rename_wallpaper", { id, name }),
	favorite: (id: number, favorite: boolean) =>
		invoke<Wallpaper>("set_wallpaper_favorite", { id, favorite }),
	saveEdit: (
		id: number,
		range: LoopRange,
		fit: MediaFit,
		adjustments: Adjustments,
	) =>
		invoke<Wallpaper>("save_wallpaper_loop", {
			id,
			...range,
			fit,
			adjustments,
		}),
	remove: (id: number) =>
		invoke<{ cleanupPending: boolean }>("remove_wallpaper", { id }),
};

export function formatDuration(ms: number) {
	if (ms < 60000) {
		return `${(ms / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} s`;
	}
	const seconds = Math.round(ms / 1000);
	return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")} min`;
}

export function formatSize(bytes: number) {
	const unit = bytes >= 1024 ** 2 ? "MB" : "KB";
	const value = bytes / (unit === "MB" ? 1024 ** 2 : 1024);
	return `${value.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} ${unit}`;
}

function searchKey(value: string) {
	return value
		.normalize("NFD")
		.replace(/\p{M}/gu, "")
		.toLocaleLowerCase("pt-BR");
}

export function filterWallpapers(
	items: Wallpaper[],
	search: string,
	favoritesOnly: boolean,
) {
	const needle = searchKey(search.trim());
	return items.filter(
		(item) =>
			(!favoritesOnly || item.favorite) &&
			searchKey(item.name).includes(needle),
	);
}

export function libraryError(error: unknown) {
	if (
		typeof error === "object" &&
		error !== null &&
		"message" in error &&
		typeof error.message === "string"
	) {
		return error.message;
	}
	return "Não foi possível concluir a operação na biblioteca.";
}
