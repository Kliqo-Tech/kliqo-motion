import { expect, test } from "vitest";
import {
	filterWallpapers,
	formatDuration,
	formatSize,
	type Wallpaper,
} from "./library";

const first: Wallpaper = {
	id: 1,
	name: "Vídeo da manhã",
	format: "mp4",
	durationMs: 1000,
	width: 640,
	height: 360,
	sizeBytes: 10000,
	path: "/media/first.mp4",
	available: true,
	favorite: false,
};
const second: Wallpaper = {
	...first,
	id: 2,
	name: "Manhã na praia",
	favorite: true,
};

test("busca por nome ignora acentos e limita a favoritos quando solicitado", () => {
	expect(filterWallpapers([first, second], " MANHA ", true)).toEqual([second]);
	expect(filterWallpapers([first, second], "video", false)).toEqual([first]);
});

test("formata duração e tamanho para os cartões", () => {
	expect(formatDuration(4500)).toBe("4,5 s");
	expect(formatDuration(62000)).toBe("1:02 min");
	expect(formatSize(2048)).toBe("2 KB");
	expect(formatSize(1572864)).toBe("1,5 MB");
});
