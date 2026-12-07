# Roadmap

A sequência e os critérios integrais estão no [escopo](ESCOPO_DESENVOLVIMENTO.md#12-roadmap-de-implementação).

## Fase 0 — Fundação

- [x] Repositório local, documentação, Tauri/React/TypeScript/Rust e lockfiles.
- [x] Scripts de lint, formatação, typecheck e testes.
- [x] Diagnóstico de plataforma e configuração da CI com regra de atualização do AGENTS.
- [ ] Executar a matriz no GitHub e validar dependências nos três sistemas.

Build inicial e abertura validados localmente no macOS Intel. A validação da fundação nos demais ambientes segue em aberto. Veja [STATUS.md](STATUS.md).

## Fase 1 — PoC nativa

- [x] Protótipo mínimo de seleção de MP4 e separação entre backend de mídia e superfície.
- [x] Validar loop A-B sem áudio da libmpv isolada.
- [x] Ensaiar MP4 sem áudio, pausa, seek e loop A-B em AVFoundation e verificar a janela AppKit no WindowServer do macOS Intel.
- [x] Entregar preview macOS Intel com seleção MP4, intervalo A–B, pausa, retomada, aplicação e remoção.
- [x] Ensaiar GIF com loop A–B na libmpv isolada.
- [x] Integrar GIF ao seletor, à prévia e à aplicação experimental no macOS Intel.
- [x] Verificar janela real do Finder no WindowServer e ensaiar notificações de suspensão e retorno com MP4/GIF no Intel.
- [x] Validar Finder, troca entre Spaces e repouso físico no macOS Intel em teste manual reportado pela usuária.
- [x] Gerar preview e build Tauri para macOS ARM64 via compilação cruzada no Intel.
- [ ] Validar reprodução e desktop em um Mac Apple Silicon.
- [ ] Adaptadores Win32 e X11 e validação da restauração nesses sistemas.
- [x] Medir CPU, pico de memória e início da animação em ensaio preliminar H.264 1080p/30 FPS no macOS Intel.
- [x] Medir início, CPU e pico de RSS do processo durante 10 min no macOS Intel.
- [ ] Medir GPU, modo de decodificação, quadros perdidos, memória agregada e estabilidade de 60 min. Decidir o backend multiplataforma.

O gate exige evidência de wallpaper real em sessão gráfica. A aprovação oficial de cada plataforma depende de teste nativo próprio.

## Fase 2 — Biblioteca local

- [x] Catálogo SQLite com migração inicial, cópias gerenciadas e importação de MP4/GIF, com seleção no preview Intel.
- [x] Deduplicação por SHA-256, metadados básicos e tratamento de cópia ausente.
- [x] Miniaturas na lista, busca por nome e favoritos persistentes no preview Intel.
- [x] Renomear e excluir itens com confirmação, preservando os originais.
- [x] Grade Tauri com miniaturas nativas macOS, filtros e ação Aplicar.
- [x] Integrar o núcleo portátil à interface Tauri e compartilhar o catálogo com o preview AppKit.
- [ ] Verificar a interface Tauri nos demais sistemas e miniaturas MP4 no Linux.

Os adaptadores e testes da Fase 1 avançam em paralelo. Durante o desenvolvimento, o único pacote atualizado para teste é o preview macOS Intel.

## Fase 3 — Editor

- [x] Editor A–B com marcadores e campos em milissegundos, salvar, cancelar e restaurar duração inteira.
- [x] Validação e persistência por mídia no SQLite.
- [x] Prévia de MP4 sem áudio no WebView e leitura do intervalo salvo no AppKit.
- [x] Prévia de GIF no editor Tauri com loop A–B.
- [x] Miniaturas temporais navegáveis de MP4/GIF no editor Tauri.
- [x] Aplicação do intervalo salvo a partir do Tauri no macOS Intel.
- [x] Enquadramento por mídia (preencher, ajustar e esticar) com prévia e aplicação no macOS Intel.
- [x] Velocidade, zoom, posição, brilho, contraste e saturação com ajustes por mídia.
- [ ] Validação do fluxo completo nos demais sistemas, dependente dos adaptadores nativos.

## Fase 4 — Sistema e desempenho

- [x] Seleção de monitor ou duplicação no macOS, com configuração independente ao aplicar por tela.
- [x] Reconciliar superfícies AppKit após alteração na configuração das telas.
- [x] Barra do sistema, execução em segundo plano e autostart opt-in.
- [x] Pausas automáticas no macOS e três perfis de reprodução.
- [x] Recuperar o player com uma tentativa e preservar a intenção de pausa manual.
- [ ] Validar hotplug, DPI misto e mídias independentes com múltiplos monitores físicos.
- [ ] Validar login real e as políticas de bateria, bloqueio e tela cheia em situação real.
- [ ] Validar os adaptadores de desktop e executar os ensaios de desempenho nas demais plataformas.

## Fases seguintes

| Fase | Entrega | Gate |
| --- | --- | --- |
| 5 | QA e distribuição | P0/P1 e limitações aceitas, instalação e distribuição verificadas |
