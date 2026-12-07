import { useState } from "react";
import logo from "./assets/logo.svg?no-inline";
import { type Capabilities, wallpaperStatus } from "./capabilities";
import { Icon } from "./icons";

const privacy = [
	"Biblioteca, preferências e wallpapers ficam somente neste dispositivo.",
	"Funciona offline: sem cadastro, sem nuvem, sem telemetria e sem anúncios.",
	"A edição não é destrutiva e o arquivo original permanece intacto.",
	"A reprodução do papel de parede é sempre sem áudio.",
];

const contacts = [
	["E-mail", "contato@kliqo.tech"],
	["Instagram", "@kliqotech"],
] as const;

const systems: Record<string, string> = {
	macos: "macOS",
	windows: "Windows",
	linux: "Linux",
};

export function About({ capabilities }: { capabilities?: Capabilities }) {
	const [copied, setCopied] = useState("");

	return (
		<div className="stack">
			<div className="panel about-identity">
				<img src={logo} alt="" width={72} height={72} />
				<div>
					<h2>Kliqo Motion</h2>
					<p className="muted">
						{capabilities ? `Versão ${capabilities.version} · ` : ""}Seu desktop
						em movimento
					</p>
					<p>
						Wallpapers animados a partir dos seus vídeos e GIFs. Importe,
						escolha o trecho que repete e aplique no desktop.
					</p>
				</div>
			</div>

			<div className="panel">
				<h2>Privacidade</h2>
				<ul className="check-list">
					{privacy.map((sentence) => (
						<li key={sentence}>
							<Icon name="check" />
							{sentence}
						</li>
					))}
				</ul>
			</div>

			<div className="panel">
				<h2>Sistema</h2>
				{capabilities ? (
					<dl className="facts">
						<dt>Plataforma</dt>
						<dd>
							{systems[capabilities.os] ?? capabilities.os} ·{" "}
							{capabilities.architecture} · {capabilities.desktopSession}
						</dd>
						<dt>Motor de desktop</dt>
						<dd>{wallpaperStatus(capabilities)}</dd>
						{capabilities.dataDir && (
							<>
								<dt>Dados do aplicativo</dt>
								<dd className="selectable">{capabilities.dataDir}</dd>
							</>
						)}
					</dl>
				) : (
					<p className="muted">Consultando o sistema…</p>
				)}
			</div>

			<div className="panel">
				<h2>Kliqo Technology</h2>
				<dl className="facts">
					{contacts.map(([label, value]) => (
						<div className="fact-row" key={label}>
							<dt>{label}</dt>
							<dd>
								<span className="selectable">{value}</span>
								<button
									type="button"
									className="icon-button"
									aria-label={`Copiar ${label}`}
									title={`Copiar ${label}`}
									onClick={() =>
										void navigator.clipboard?.writeText(value).then(
											() => setCopied(label),
											() => undefined,
										)
									}
								>
									<Icon name={copied === label ? "check" : "copy"} />
								</button>
							</dd>
						</div>
					))}
				</dl>
				<p className="muted" role="status">
					{copied ? `${copied} copiado.` : ""}
				</p>
			</div>

			<p className="legal">
				Use apenas mídias que você tem direito de utilizar. Componentes de
				terceiros: Tauri (MIT/Apache-2.0), React (MIT) e SQLite (domínio
				público).
				<br />© 2026 Kliqo Technology.
			</p>
		</div>
	);
}
