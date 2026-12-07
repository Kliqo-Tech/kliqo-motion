import { invoke } from "@tauri-apps/api/core";
import { useEffect, useState } from "react";
import { libraryError } from "./library";
import { useMonitors } from "./monitors";

export interface DesktopPolicy {
	monitor: number | null;
	profile: "economy" | "balanced" | "performance";
	pauseOnBattery: boolean;
	pauseOnFullScreen: boolean;
	pauseOnLock: boolean;
}

export function initialPolicy(): DesktopPolicy {
	const monitor = Number(localStorage.getItem("desktop-monitor"));
	const profile = localStorage.getItem("desktop-profile");
	return {
		monitor: Number.isInteger(monitor) && monitor > 0 ? monitor : null,
		profile:
			profile === "economy" || profile === "performance" ? profile : "balanced",
		pauseOnBattery: localStorage.getItem("pause-battery") === "true",
		pauseOnFullScreen: localStorage.getItem("pause-fullscreen") === "true",
		pauseOnLock: localStorage.getItem("pause-lock") !== "false",
	};
}

export function MonitorPicker({
	value,
	onChange,
}: {
	value: number | null;
	onChange: (value: number | null) => void;
}) {
	const { monitors, error } = useMonitors();

	return (
		<>
			<label className="monitor-picker">
				<span>Monitor</span>
				<select
					value={value ?? ""}
					onChange={(event) =>
						onChange(event.target.value ? Number(event.target.value) : null)
					}
				>
					<option value="">Todas as telas</option>
					{value !== null && !monitors.some(({ id }) => id === value) && (
						<option value={value}>Monitor desconectado</option>
					)}
					{monitors.map(({ id, name, width, height, scale }) => (
						<option key={id} value={id}>
							{name} · {width} × {height} ({scale}×)
						</option>
					))}
				</select>
			</label>
			{error && <p role="status">{error}</p>}
		</>
	);
}

export const syncKeepRunning = () =>
	invoke<boolean>("set_keep_running", {
		enabled: localStorage.getItem("desktop-keep-running") === "true",
	});

const pauseOptions = [
	["pauseOnBattery", "pause-battery", "Ao usar bateria"],
	["pauseOnFullScreen", "pause-fullscreen", "Com aplicativo em tela cheia"],
	["pauseOnLock", "pause-lock", "Ao bloquear a sessão"],
] as const;

export function SystemSettings({
	policy,
	onChange,
	available,
}: {
	policy: DesktopPolicy;
	onChange: (value: DesktopPolicy) => void;
	available: boolean;
}) {
	const [login, setLogin] = useState<boolean>();
	const [tray, setTray] = useState(false);
	const [background, setBackground] = useState(
		() => localStorage.getItem("desktop-keep-running") === "true",
	);
	const [pending, setPending] = useState(false);
	const [error, setError] = useState("");
	useEffect(() => {
		void invoke<boolean>("autostart_enabled").then(setLogin, (failure) =>
			setError(libraryError(failure)),
		);
		void syncKeepRunning().then(setTray, () => undefined);
	}, []);

	return (
		<>
			<div className="panel">
				<h2>Desempenho e pausa</h2>
				{available ? (
					<>
						<label className="setting-row">
							<span>Perfil</span>
							<select
								value={policy.profile}
								onChange={(event) => {
									const raw = event.target.value;
									const profile =
										raw === "economy" || raw === "performance"
											? raw
											: "balanced";
									localStorage.setItem("desktop-profile", profile);
									onChange({ ...policy, profile });
								}}
							>
								<option value="economy">Econômico · até 15 FPS</option>
								<option value="balanced">Equilibrado · até 30 FPS</option>
								<option value="performance">Desempenho · taxa original</option>
							</select>
						</label>
						<fieldset className="system-pause">
							<legend>Pausar automaticamente</legend>
							{pauseOptions.map(([key, storage, label]) => (
								<label className="setting-row" key={key}>
									<span>{label}</span>
									<input
										type="checkbox"
										checked={policy[key]}
										onChange={(event) => {
											const checked = event.target.checked;
											localStorage.setItem(storage, String(checked));
											onChange({ ...policy, [key]: checked });
										}}
									/>
								</label>
							))}
						</fieldset>
						<p className="muted">
							As opções entram em vigor na próxima aplicação.
						</p>
					</>
				) : (
					<p className="muted">
						Aguarda um motor de desktop disponível neste sistema.
					</p>
				)}
			</div>
			<div className="panel">
				<h2>Inicialização e janela</h2>
				<label className="setting-row">
					<span>Abrir o Kliqo Motion ao iniciar sessão</span>
					<input
						type="checkbox"
						checked={login ?? false}
						disabled={pending || login === undefined}
						onChange={(event) => {
							setPending(true);
							setError("");
							void invoke<boolean>("set_autostart", {
								enabled: event.target.checked,
							})
								.then(setLogin, (failure) => setError(libraryError(failure)))
								.finally(() => setPending(false));
						}}
					/>
				</label>
				<label className="setting-row">
					<span>Minimizar para a bandeja ao fechar a janela</span>
					<input
						type="checkbox"
						disabled={!tray}
						checked={tray && background}
						onChange={(event) => {
							const enabled = event.target.checked;
							void invoke<boolean>("set_keep_running", { enabled }).then(
								(available) => {
									setTray(available);
									if (available) {
										localStorage.setItem(
											"desktop-keep-running",
											String(enabled),
										);
										setBackground(enabled);
									}
								},
								(failure) => setError(libraryError(failure)),
							);
						}}
					/>
				</label>
				{tray && background && (
					<p className="muted">
						O wallpaper continua ativo. Abra o menu do ícone na barra do sistema
						e escolha Sair do Kliqo Motion para encerrar.
					</p>
				)}
				{error && <p role="status">{error}</p>}
			</div>
		</>
	);
}
