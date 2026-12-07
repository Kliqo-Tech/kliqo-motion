# Kliqo Motion

**Wallpapers animados para o seu desktop, sem nuvem e sem conta.** Importe vídeos MP4 ou GIFs, escolha o trecho que se repete e aplique atrás dos ícones, com um papel de parede diferente em cada monitor. A reprodução é sempre sem áudio.

> **Estado: preview em desenvolvimento (0.7.0).** Só o **macOS** aplica wallpapers hoje, e o pacote de teste existe apenas para **macOS Intel**. Windows e Linux ainda não têm integração com o desktop. Veja [Plataformas](#plataformas).

## O que o app faz

- **Biblioteca local** com miniaturas, busca, favoritos, renomear e excluir. A exclusão remove só a cópia gerenciada, nunca o seu arquivo original.
- **Editor não destrutivo:** loop A–B em milissegundos com linha do tempo, enquadramento (preencher, ajustar ou esticar), velocidade, zoom, posição, brilho, contraste e saturação.
- **Um wallpaper por monitor:** mapa das telas, escolha da mídia de cada uma ou o mesmo wallpaper em todas.
- **Controle do sistema:** pausar, retomar e remover; perfis Econômico, Equilibrado e Desempenho; pausa ao usar bateria, com app em tela cheia ou ao bloquear; abrir com a sessão e minimizar para a barra de menus.
- **Privado por padrão:** tudo fica no seu computador. Sem login, comunidade, telemetria ou anúncios.

## Instalação

### macOS (preview Intel)

Requisitos: **macOS 15 ou superior**, Mac com processador Intel.

1. Obtenha `Kliqo-Motion-Preview-macOS-Intel.zip` (fornecido pela Kliqo, ou gerado conforme [Compilar o pacote](#compilar-o-pacote)) e extraia o arquivo.
2. Mova **Kliqo Motion.app** para `Aplicativos` e abra pelo Finder.
3. O preview tem assinatura local, sem certificado da Apple. Se o macOS bloquear a abertura, clique com o botão direito no app, escolha **Abrir** e confirme. Se persistir, remova a quarentena no Terminal:

   ```sh
   xattr -dr com.apple.quarantine "/Applications/Kliqo Motion.app"
   ```

O ZIP também traz **Kliqo Motion Preview.app**, um protótipo nativo que usa o mesmo catálogo, e um `Amostra.gif` para testar a importação.

**Desinstalar:** use **Remover** na barra inferior, escolha **Sair do Kliqo Motion** no ícone da barra de menus, desative a abertura com a sessão em **Configurações** e apague os apps. Para apagar também a biblioteca, remova a pasta `~/Library/Application Support/com.kliqo.motion`.

### macOS Apple Silicon

Ainda não há pacote pronto. É possível compilar o preview ARM64 (veja [Compilar o pacote](#compilar-o-pacote)); ele foi gerado e inspecionado, mas **não foi executado em hardware Apple Silicon**.

### Windows

Sem instalador. O aplicativo compila com Tauri e abre a biblioteca e o editor, mas **não aplica wallpaper**: o adaptador Win32 (janela atrás dos ícones) está em desenvolvimento e ainda não foi validado. Para compilar, veja [Desenvolvimento](#desenvolvimento).

### Linux

Sem pacote. Como no Windows, o app compila e abre a biblioteca e o editor, mas **não aplica wallpaper**: o adaptador X11 está pendente e Wayland só será suportado após validação específica. No Linux, a miniatura de MP4 mostra apenas o marcador de formato. Para compilar, veja [Desenvolvimento](#desenvolvimento).

## Plataformas

| Plataforma | Wallpaper no desktop | Biblioteca e editor | Distribuição |
| --- | --- | --- | --- |
| macOS Intel | Funciona (AppKit) | Funciona | ZIP de preview |
| macOS Apple Silicon | Compilado, sem teste em hardware | Compilado | Compilar localmente |
| Windows 10/11 | Em desenvolvimento (Win32) | Compila, sem teste manual | Nenhuma |
| Linux X11 | Em desenvolvimento | Compila, sem teste manual | Nenhuma |
| Linux Wayland | Fora do escopo por ora | — | — |

As evidências de cada verificação ficam na [matriz de testes](docs/TEST_MATRIX.md).

## Como usar

1. **Importe:** na **Biblioteca**, clique em **Importar MP4 ou GIF**. Em uma biblioteca vazia, **Adicionar amostras** carrega exemplos.
2. **Edite (opcional):** no **Editor**, ajuste A e B, use **Testar loop sem áudio** e salve.
3. **Aplique:** clique em **Aplicar** no cartão. Antes, escolha em **Monitor** uma tela ou **Todas as telas**.
4. **Um wallpaper por tela:** em **Monitores**, clique na tela no mapa e escolha a mídia. Ali você também remove só aquela tela ou usa o mesmo wallpaper em todas. As escolhas ainda não são restauradas ao reabrir o app.
5. **Ajuste o comportamento** em **Configurações**: enquadramento padrão, perfil de desempenho, pausas automáticas, abertura com a sessão e minimização para a barra de menus. Em **Sobre** ficam versão, privacidade e informações do sistema.

## Desenvolvimento

Stack: Tauri 2, React, TypeScript, Vite, Rust e SQLite. No macOS, a reprodução usa AVFoundation/ImageIO e AppKit (Swift). O frontend não faz chamadas de rede.

Pré-requisitos: Node da versão de `.nvmrc`, Rust via rustup (a versão está em `rust-toolchain.toml`) e os requisitos nativos do Tauri. [Guia do Tauri](https://v2.tauri.app/start/prerequisites/)

| Sistema | Requisitos nativos |
| --- | --- |
| macOS | Command Line Tools (`xcode-select --install`) |
| Windows | Microsoft C++ Build Tools (MSVC) e WebView2 |
| Ubuntu/Debian | `libwebkit2gtk-4.1-dev`, `libayatana-appindicator3-dev`, `librsvg2-dev` |

```sh
npm ci
npm run tauri dev
```

Verificações:

```sh
npm run lint
npm run typecheck
npm test
npm run build
cargo fmt --manifest-path src-tauri/Cargo.toml --all --check
cargo clippy --locked --manifest-path src-tauri/Cargo.toml --workspace --all-targets -- -D warnings
cargo test --locked --manifest-path src-tauri/Cargo.toml --workspace
npm run tauri build -- --debug --no-bundle -- --locked
```

### Compilar o pacote

Requer Swift, Rust, Node/npm e FFmpeg (o FFmpeg só gera as amostras), depois de `npm ci`.

```sh
bash scripts/build-macos-intel-preview.sh     # gera .build/Kliqo-Motion-Preview-macOS-Intel.zip
bash scripts/build-macos-preview.sh arm64     # gera o preview Apple Silicon
```

O script valida assinatura local, reprodução de MP4 e GIF e a integridade do ZIP antes de substituir o arquivo.

### Estrutura

| Pasta | Conteúdo |
| --- | --- |
| `src/` | Interface React |
| `src-tauri/` | Aplicativo Tauri e comandos IPC |
| `src-tauri/library/` | Biblioteca SQLite, importação e validação (Rust) |
| `prototypes/macos/` | Motor AppKit/AVFoundation (Swift) |
| `prototypes/mpv/` | Teste isolado da libmpv |
| `scripts/` | Geração dos pacotes e verificações |
| `docs/` | Escopo, roadmap, status, design, matriz de testes e decisões |

## Documentação

[Escopo](docs/ESCOPO_DESENVOLVIMENTO.md) · [Roadmap](docs/ROADMAP.md) · [Status](docs/STATUS.md) · [Design](docs/DESIGN.md) · [Matriz de testes](docs/TEST_MATRIX.md) · [Protótipo nativo no macOS](docs/PROTOTIPOS_MACOS.md) · [Changelog](CHANGELOG.md)

## Sobre

Desenvolvido pela Kliqo Technology · contato@kliqo.tech · [@kliqotech](https://www.instagram.com/kliqotech/)
