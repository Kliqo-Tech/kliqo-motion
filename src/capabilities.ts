import { invoke } from "@tauri-apps/api/core";

export interface Capabilities {
	os: string;
	architecture: string;
	desktopSession: string;
	wallpaperAvailable: boolean;
	version: string;
	dataDir?: string | null;
}

export function getCapabilities() {
	return invoke<Capabilities>("get_capabilities");
}

export function wallpaperStatus(capabilities: Capabilities): string {
	if (capabilities.desktopSession === "wayland") {
		return "Aplicação de wallpaper indisponível em Wayland.";
	}

	return capabilities.wallpaperAvailable
		? "Aplicação de wallpaper disponível."
		: "Integração com o desktop em validação.";
}
