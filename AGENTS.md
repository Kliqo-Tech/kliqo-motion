# AGENTS.md — Kliqo Motion

## Missão

Desenvolver uma aplicação desktop offline de wallpapers animados para Windows, macOS e Linux. Importar vídeos/GIFs, editar o loop A-B e aplicar no desktop sem áudio. Não introduzir login, comunidade, nuvem ou backend remoto no MVP.

## Leitura obrigatória antes de trabalhar

1. Este arquivo (`AGENTS.md`).
2. `docs/ESCOPO_DESENVOLVIMENTO.md`.
3. `docs/STATUS.md`, `docs/ROADMAP.md`, ADRs e instruções locais relevantes, quando existentes.
4. Estado atual do Git e código pertinente.

Não inventar conteúdo de arquivos ausentes; registrar a ausência e criar a documentação prevista na Fase 0. Preservar alterações preexistentes do usuário e de outros agentes.

## Stack e limites

Tauri 2, React, TypeScript, Vite, Tailwind, shadcn/ui, Zustand, Rust e SQLite. MPV/libmpv e FFmpeg/FFprobe são candidatos de mídia sujeitos a validação. Adaptadores nativos separados: Win32, AppKit e X11. Wayland somente após validação específica. Não presumir suporte multiplataforma a partir de testes em um único SO.

## Regras de implementação

- Priorizar PoC nativa antes de interface elaborada.
- Manter frontend, IPC, player, armazenamento e adaptadores desacoplados.
- Validar entradas no Rust; usar tipos, erros estruturados e permissões mínimas.
- Preservar arquivos originais; edição não destrutiva; reprodução sempre sem áudio.
- Não executar shell arbitrário, conteúdo importado ou chamadas externas obrigatórias.
- Fixar dependências e revisar licenças; não introduzir dependências sem necessidade.
- Não alterar escopo, stack ou contratos sem justificativa registrada; mudanças materiais devem ser discutidas com o responsável.
- Não apagar alterações alheias, executar operações Git destrutivas ou publicar releases sem autorização.
- Não declarar testes, builds ou plataformas aprovados sem execução e evidência.

## Atualização obrigatória deste arquivo

**Toda tarefa que modificar código, configuração, dependências, testes ou arquitetura DEVE atualizar este `AGENTS.md` na mesma alteração, antes de ser considerada concluída.**

Antes de encerrar:

- Atualizar a seção Estado atual e Última alteração com fatos da implementação, arquivos/módulos relevantes, resultado das verificações e próximo passo.
- Registrar decisões arquiteturais e limitações novas; referenciar ADRs quando existirem.
- Atualizar STATUS, ROADMAP, CHANGELOG e README quando pertinente.
- Conferir que o diff contém a atualização deste arquivo.
- Se a tarefa for interrompida, registrar estado parcial e bloqueios quando houver mudanças.
- Em leitura pura, não fabricar alterações. Não registrar segredos nem informações pessoais.

Manter este arquivo conciso: mover detalhes históricos para documentação específica. Ao trabalhar com outros agentes, preservar registros existentes e reconciliar conflitos, sem sobrescrever progresso alheio. Configurar verificação de PR na Fase 0 para sinalizar ausência de atualização deste arquivo em mudanças de implementação.

## Verificações

Após criação dos scripts e toolchain, executar conforme aplicabilidade: lint, typecheck, testes frontend, build frontend, `cargo fmt --check`, `cargo clippy`, `cargo test` e build Tauri. Usar os scripts reais do repositório; não presumir que já existem. Testes de desktop exigem sessão gráfica e devem ser registrados na matriz por SO.

## Desenvolvimento e distribuição

Implemente as funcionalidades do MVP para Windows, macOS e Linux durante o desenvolvimento. Mantenha a lógica compartilhada e os adaptadores nativos previstos. Na Fase 1, avance também com a biblioteca e o editor enquanto as pendências de plataforma são tratadas. Registre a validação de cada sistema conforme as evidências disponíveis.

Até concluir as funcionalidades do MVP, gere apenas o preview macOS Intel para testes da usuária. Retome a geração de executáveis de distribuição para todos os alvos depois dessa etapa.

## Preview macOS Intel

Em toda entrega de desenvolvimento, gere e verifique o ZIP local com `bash scripts/build-macos-intel-preview.sh`. Entregue o link de `.build/Kliqo-Motion-Preview-macOS-Intel.zip` e registre os testes realizados. O script substitui o ZIP depois de validar assinatura local, reprodução e integridade do arquivo.

## Definition of Done

Código funcional dentro do escopo, critérios de aceite atendidos, testes e limitações documentados, diff revisado, sem alterações destrutivas e **AGENTS.md atualizado**.

## Estado atual

- Fase: 0 em validação multiplataforma, 1 com PoC macOS Intel validada, 2 com biblioteca no Tauri e 3 entregue no preview Intel e 4 com monitores, controles de sistema e desempenho implementados para o motor macOS.
- Implementação: biblioteca Tauri/React e PoC AppKit usam o mesmo núcleo SQLite em `src-tauri/library/`. Editor Tauri salva intervalo, enquadramento, velocidade, posição e ajustes de imagem por mídia no SQLite. A PoC lê os ajustes salvos ao selecionar a mídia. O Tauri controla o motor AppKit empacotado no macOS, oferece a página Monitores (mapa das telas e wallpaper por tela, em `src/MonitorsPage.tsx` e `src/monitors.ts`), seleção de monitor na Biblioteca e no Editor e gerencia execução em segundo plano pela bandeja.
- Plataformas: PoC AVFoundation/ImageIO e AppKit verificada no macOS Intel. Finder, Spaces e repouso físico aprovados em teste manual reportado pela usuária. Preview e Tauri compilados para ARM64 em Intel. Apple Silicon, Windows e Linux aguardam execução própria.
- Backend de mídia: libmpv confirmada em teste isolado e AVFoundation confirmada com MP4 e ImageIO/Core Animation com GIF na PoC. Decisão final pendente. Ver `docs/adr/0001-fundacao-e-prototipos-de-midia.md`.
- Próximo passo: validar a Fase 4 em hardware e sessões reais e continuar os adaptadores de desktop.
- Limitações: seleção de backend, adaptadores Win32/X11, Wayland e empacotamento em aberto.

## Última alteração

- Data: 2026-12-05.
- Resumo: preview Intel 0.7.0 com a página Monitores. `wallpaper_displays` informa a posição de cada tela; `stop_wallpaper` aceita `monitor`. Ao mudar uma tela com wallpaper em "todas", o frontend redistribui o anterior para as demais (a reprodução delas reinicia), também na Biblioteca e no Editor.
- Verificações: typecheck, 10 testes frontend, 14 Rust, build, Clippy e formatação aprovados; Biome com avisos de CSS. Interface conferida no Chrome headless com CSP de produção e IPC simulado. No macOS Intel com duas telas físicas, o auxiliar do ZIP 0.7.0 reproduziu MP4 em uma e GIF na outra simultaneamente e encerrou ambos. Clique pela WebView do Tauri com duas telas ainda sem ensaio manual.
- Limitações: as atribuições por tela não são restauradas ao reabrir o app.
- Próximo passo: ensaio manual da página Monitores pela usuária; avaliar restauração das atribuições, hotplug e DPI misto.
