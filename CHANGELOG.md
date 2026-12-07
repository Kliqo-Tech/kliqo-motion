# Changelog

## Em desenvolvimento

- README reescrito com visão do projeto e instalação por plataforma; comandos do protótipo movidos para `docs/PROTOTIPOS_MACOS.md`.

- Preview Intel 0.7.0 com a página Monitores: mapa das telas, wallpaper por tela, remoção individual e uso em todas. Aplicar em uma tela deixa de apagar as demais.

- Preview Intel 0.6.2 move o seletor de monitor para o topo da Biblioteca e do Editor.

- Preview Intel 0.6.1 com opção explícita de minimizar para a bandeja ao fechar e menu do ícone com saída definitiva.

- Preview macOS Intel 0.6.0 com seleção de monitores, barra do sistema, início com a sessão, pausas automáticas, perfis de reprodução e recuperação do player.

- Preview macOS Intel 0.5.0 completa os controles do Editor com velocidade, zoom, posição, brilho, contraste e saturação para MP4 e GIF.

- Preview macOS Intel 0.4.2 com enquadramento por mídia no Editor, prévia imediata e aplicação do modo salvo ao wallpaper.

- Preview macOS Intel 0.4.1 corrige o logo que não aparecia no app.

- Preview macOS Intel 0.4.0 com interface redesenhada, página Sobre, novo ícone, prévia animada nos cartões e seleção visual de mídia no Editor.

- Preview macOS Intel 0.3.3 aplica wallpaper pelo Tauri, gera miniaturas nativas e oferece Biblioteca, Editor e Configurações na navegação principal.

- Preview macOS Intel 0.3.2 com miniaturas temporais navegáveis de MP4/GIF, intervalo A–B destacado na faixa e design renovado da biblioteca e do editor.

- Preview macOS Intel 0.3.1 com prévia de GIF no editor Tauri, repetição do intervalo A–B e pausa sem salvar o rascunho.

- Preview macOS Intel 0.3.0 com editor A–B no Tauri, prévia sem som para MP4, intervalos persistentes para MP4/GIF e leitura no app nativo.

- Preview macOS Intel 0.2.3 com biblioteca Tauri em grade, importação nativa, busca, favoritos, renomeação e exclusão no catálogo compartilhado com o preview AppKit.

- Preview macOS Intel 0.2.2 com renomeação e exclusão confirmada na biblioteca. A exclusão remove somente a cópia gerenciada.

- Preview macOS Intel 0.2.1 com miniaturas de MP4 e GIF, busca por nome e filtro de favoritos. O catálogo existente é migrado ao abrir a biblioteca.

- Preview macOS Intel 0.2.0 com biblioteca SQLite, importação MP4/GIF, seleção persistente, deduplicação e recuperação por reimportação.

- Preview macOS 0.1.6 com ZIPs Intel e Apple Silicon gerados por um script comum.

- Preview macOS Intel 0.1.5 verificado em ensaio de desempenho de 10 minutos com H.264 1080p/30 FPS.

- Preview macOS Intel 0.1.4 com comando local de benchmark para início da reprodução, CPU e pico de RSS.

- Preview macOS Intel 0.1.3 pausa ao receber suspensão e retoma ao despertar quando a reprodução estava ativa. A pausa manual é preservada.

- Preview macOS Intel 0.1.2 com GIF local em janela e no desktop, loop A–B, pausa e retomada.

- Preview macOS Intel 0.1.1 com amostra embutida, controles de loop e aplicação experimental no desktop. Geração local do ZIP por script.

- Fundação Tauri 2 com React, TypeScript, Rust, lockfiles e diagnóstico da plataforma.
- CI para Linux, Windows e macOS Intel e ARM, com verificação da atualização de `AGENTS.md` em PRs.
- Protótipos de loop A-B sem áudio para AVFoundation e libmpv, com janela AppKit experimental.
