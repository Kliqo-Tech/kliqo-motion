import { expect, test } from "vitest";
import { wallpaperStatus } from "./capabilities";

test("informa a indisponibilidade em uma sessão Wayland", () => {
	expect(
		wallpaperStatus({
			os: "linux",
			architecture: "x86_64",
			desktopSession: "wayland",
			wallpaperAvailable: false,
			version: "0.4.0",
		}),
	).toBe("Aplicação de wallpaper indisponível em Wayland.");
});
