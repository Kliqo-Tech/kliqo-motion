import { invoke } from "@tauri-apps/api/core";
import { useCallback, useEffect, useState } from "react";
import { libraryError, type WallpaperSession } from "./library";

export interface Monitor {
	id: number;
	name: string;
	x: number;
	y: number;
	width: number;
	height: number;
	scale: number;
}

export function useMonitors() {
	const [monitors, setMonitors] = useState<Monitor[]>([]);
	const [error, setError] = useState("");
	const refresh = useCallback(() => {
		void invoke<Monitor[]>("wallpaper_displays").then(
			(result) => {
				setMonitors(Array.isArray(result) ? result : []);
				setError("");
			},
			(failure) => setError(libraryError(failure)),
		);
	}, []);
	useEffect(() => {
		refresh();
		window.addEventListener("focus", refresh);
		return () => window.removeEventListener("focus", refresh);
	}, [refresh]);
	return { monitors, error, refresh };
}

export function sessionFor(sessions: WallpaperSession[], monitor: number) {
	return (
		sessions.find((session) => session.monitor === monitor) ??
		sessions.find((session) => session.monitor === null)
	);
}

/**
 * Aplicações necessárias para mudar uma única tela. Quando há um wallpaper em
 * "todas as telas", ele é redistribuído para as demais para não sumir delas.
 * A tela alvo vem primeiro: se falhar, nada muda.
 */
export function monitorPlan(
	sessions: WallpaperSession[],
	connected: number[],
	target: number,
	next: number | null,
) {
	const shared = sessions.find((session) => session.monitor === null);
	const others = shared
		? connected
				.filter((monitor) => monitor !== target)
				.map((monitor) => ({ id: shared.id, monitor }))
		: [];
	return next === null ? others : [{ id: next, monitor: target }, ...others];
}

/** Posição de cada tela em porcentagem da área ocupada pelo conjunto. */
export function arrangement(monitors: Monitor[]) {
	const left = Math.min(...monitors.map((m) => m.x));
	const top = Math.min(...monitors.map((m) => m.y));
	const width = Math.max(...monitors.map((m) => m.x + m.width)) - left;
	const height = Math.max(...monitors.map((m) => m.y + m.height)) - top;
	return {
		ratio: width / height,
		boxes: monitors.map((m) => ({
			monitor: m,
			left: ((m.x - left) / width) * 100,
			top: ((m.y - top) / height) * 100,
			width: (m.width / width) * 100,
			height: (m.height / height) * 100,
		})),
	};
}
