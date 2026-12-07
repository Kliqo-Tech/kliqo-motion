# Kliqo Motion — Escopo de desenvolvimento

> Versão do documento: 1.0 | Status: planejamento | Nome provisório: Kliqo Motion

## 1. Visão do produto

Aplicação desktop multiplataforma inspirada no Wallpaper Engine e Lively Wallpaper, destinada à reprodução de vídeos e GIFs locais como papel de parede animado. O produto deve ser offline, leve, independente de serviços externos e oferecer edição não destrutiva do intervalo de reprodução.

Fluxo principal: **Importar → Personalizar → Aplicar.**

## 2. Objetivos e limites

- Suportar Windows 10/11, macOS Intel e Apple Silicon e Linux, inicialmente X11.
- Preservar a utilização normal do desktop, seus ícones e interações.
- Reproduzir mídias sem áudio, com aceleração de hardware quando disponível.
- Permitir edição de loop A-B, velocidade e enquadramento sem modificar a mídia original.
- Manter biblioteca, configurações e estado de reprodução exclusivamente no dispositivo.
- Priorizar estabilidade e consumo reduzido, inclusive em hardware antigo.

### Fora do escopo do MVP

Login, cadastro, comunidade, marketplace, nuvem, sincronização, streaming, download de vídeos da internet, áudio, publicidade, telemetria, wallpapers HTML/JS, shaders, editor de composição com camadas, IA generativa e backend remoto. Wayland não será declarado suportado sem validação por compositor.

## 3. Stack proposta

| Camada | Tecnologia |
|---|---|
| Desktop | Tauri 2 |
| Frontend | React, TypeScript, Vite |
| UI | Tailwind CSS, shadcn/ui, Lucide |
| Estado | Zustand |
| Core | Rust |
| Reprodução | MPV/libmpv (candidato principal, sujeito à PoC) |
| Metadados e thumbnails | FFprobe/FFmpeg |
| Persistência | SQLite com migrações |
| Integração Windows | Win32, janelas de desktop/WorkerW |
| Integração macOS | AppKit; AVFoundation como alternativa de reprodução |
| Integração Linux | X11; adaptadores Wayland futuros |
| CI/CD | GitHub Actions |
| Testes | Vitest, React Testing Library, cargo test; testes nativos manuais e automatizados quando viáveis |

Fixar versões e lockfiles após validação de compatibilidade. Não presumir que o MPV pode ser incorporado da mesma forma em todos os sistemas. Verificar licenças e distribuição de bibliotecas e binários antes de publicar releases. Não introduzir Electron, servidores HTTP locais ou dependências remotas sem justificativa arquitetural registrada.

## 4. Requisitos funcionais

| ID | Requisito | Prioridade |
|---|---|---|
| RF-01 | Importar arquivos locais por seletor e drag and drop | P0 |
| RF-02 | Reproduzir MP4 (H.264 inicialmente) e GIF sem áudio | P0 |
| RF-03 | Aplicar mídia como wallpaper real atrás dos ícones | P0 |
| RF-04 | Loop integral e loop A-B com precisão de timestamps | P0 |
| RF-05 | Biblioteca persistente com miniaturas, nomes e metadados | P0 |
| RF-06 | Editor com timeline, preview, início/fim e salvar/cancelar | P0 |
| RF-07 | Pausar, retomar, substituir e remover wallpaper | P0 |
| RF-08 | Restaurar o wallpaper original quando desativado | P0 |
| RF-09 | Enquadramento cover, contain e stretch | P1 |
| RF-10 | Velocidade de reprodução 0,5x a 2x | P1 |
| RF-11 | Seleção de monitores, configuração independente e duplicação | P1 |
| RF-12 | Inicialização automática opcional e bandeja/menu bar | P1 |
| RF-13 | Pausa em bloqueio, bateria e tela cheia onde suportado | P1 |
| RF-14 | Favoritos, pesquisa, renomear e excluir da biblioteca | P1 |
| RF-15 | WebM, MOV e MKV conforme codecs validados | P1 |
| RF-16 | Zoom, posicionamento, brilho, contraste e saturação | P1 |
| RF-17 | Recuperar reprodução após suspensão, troca de tela ou falha | P1 |
| RF-18 | Perfis de desempenho e fallback de decodificação | P1 |

P0: obrigatório para a primeira versão funcional. P1: necessário para o MVP completo, após estabilização de P0. Não implementar P1 antes de validar a arquitetura nativa quando houver dependência.

## 5. Experiência do usuário

### 5.1 Biblioteca

- Barra lateral ou navegação simples: Biblioteca, Editor e Configurações.
- Grade responsiva de cartões com thumbnail, nome, formato, resolução, duração e indicação de wallpaper ativo.
- Estado vazio com ação de importação; progresso e erros claros.
- Filtros Todos, Vídeos, GIFs e Favoritos; pesquisa local.
- Ações: aplicar, editar, pausar, renomear, favoritar e remover.
- Exclusão remove apenas a cópia gerenciada, após confirmação; nunca o arquivo original do usuário.

### 5.2 Editor

- Preview com play/pause, seek, posição atual e duração total.
- Timeline com thumbnails e dois marcadores arrastáveis para início e fim.
- Campos numéricos de timestamp para ajuste fino, com precisão de milissegundos armazenada.
- Visualização da duração efetiva do loop e reprodução de teste do trecho.
- Ajustes de velocidade, enquadramento, zoom, posição e imagem conforme capacidades do motor.
- Seleção de monitor, salvar, aplicar, cancelar e restaurar padrões.
- Alterações em preview não afetam o wallpaper ativo até confirmação.
- Caso um filtro não seja suportado pelo backend atual, ocultar ou desabilitar com explicação; nunca simular sucesso.

### 5.3 Configurações

Inicialização com o sistema (opt-in), comportamento ao fechar a janela, aceleração de hardware, pausa em bateria/tela cheia/bloqueio, perfil econômico/equilibrado/desempenho, idioma, armazenamento local e diagnóstico. Interface inicialmente em português do Brasil, com estrutura preparada para internacionalização. Tema escuro como proposta inicial; acessibilidade por teclado, foco visível e contraste adequado.

### 5.4 Bandeja do sistema / menu bar

Abrir biblioteca, pausar/retomar, remover wallpaper, sair. Fechar a interface mantém o motor ativo quando essa opção estiver habilitada; sair encerra os processos e restaura o desktop.

## 6. Reprodução e edição não destrutiva

O arquivo original permanece intacto. A aplicação mantém uma cópia gerenciada da mídia importada e registra parâmetros de edição no SQLite. Não transcodificar automaticamente toda mídia. Conversão de GIF para vídeo cacheado sem áudio pode ser utilizada apenas se necessária, com limpeza de cache e preservação da duração dos frames.

### Contrato de edição

```json
{
  "wallpaperId": "uuid",
  "loopStartMs": 8000,
  "loopEndMs": 24000,
  "speed": 1.0,
  "fit": "cover",
  "zoom": 1.0,
  "offsetX": 0.0,
  "offsetY": 0.0,
  "brightness": 1.0,
  "contrast": 1.0,
  "saturation": 1.0,
  "muted": true
}
```

Regras: `0 <= loopStartMs < loopEndMs <= durationMs`; duração mínima proposta de um frame, respeitando a capacidade real de seek do formato; velocidade entre 0,5 e 2; valores finitos e validados no Rust. Duração efetiva = (fim − início) / velocidade. Nunca habilitar trilha de áudio no MVP, inclusive em previews.

A precisão real depende de codec, timestamps, keyframes e decodificador. Não prometer loop visualmente perfeito para qualquer mídia: a diferença entre os frames inicial e final pode ser perceptível. Avaliar pré-decodificação ou cache de trecho apenas se a PoC demonstrar necessidade.

Teste isolado do candidato MPV, com arquivo de exemplo local:

```bash
mpv --no-audio --hwdec=auto --start=8 --ab-loop-a=8 --ab-loop-b=24 --ab-loop-count=inf video.mp4
```

Esse comando valida reprodução e loop, não integração com o desktop.

## 7. Arquitetura

```mermaid
flowchart TD
    UI[React UI] --> IPC[Tauri IPC]
    IPC --> CORE[Rust Core]
    CORE --> LIB[Library Service]
    CORE --> ENG[Playback Controller]
    CORE --> PERF[Performance Manager]
    LIB --> DB[(SQLite)]
    LIB --> FILES[Media and thumbnail storage]
    ENG --> PLAYER[Media backend]
    ENG --> PLATFORM[Desktop adapter]
    PLATFORM --> WIN[Windows Win32]
    PLATFORM --> MAC[macOS AppKit]
    PLATFORM --> LINUX[Linux X11]
```

Separar reprodução de integração nativa. O frontend nunca deve manipular diretamente processos, caminhos arbitrários ou APIs de sistema operacional.

### Módulos

- **LibraryService:** importação, validação, metadados, catálogo e remoção.
- **MediaBackend:** carregar, reproduzir, pausar, buscar posição, loop, filtros, encerrar e informar capacidades.
- **DesktopAdapter:** enumerar telas, criar superfície de wallpaper, associar renderizador, preservar/restaurar desktop e reagir a alterações de topologia.
- **PlaybackController:** gerenciar sessões por monitor e estados idle/loading/playing/paused/error.
- **PerformanceManager:** políticas de pausa e perfis, sem retomar mídia pausada manualmente.
- **StorageService:** transações, migrações, preferências e reconciliação de arquivos.
- **Diagnostics:** logs locais rotativos, mensagens de falha e estado das capacidades.

### Contratos IPC iniciais

`import_wallpaper`, `list_wallpapers`, `get_wallpaper`, `update_wallpaper`, `delete_wallpaper`, `generate_thumbnail`, `list_displays`, `get_capabilities`, `start_preview`, `update_preview`, `stop_preview`, `apply_wallpaper`, `pause_wallpaper`, `resume_wallpaper`, `remove_wallpaper`, `get_playback_status`, `get_settings`, `update_settings`.

Usar DTOs serializáveis e tipados, validação no backend, erros estruturados e eventos de progresso/estado. Não aceitar comandos de shell arbitrários. Operações longas devem ser assíncronas e canceláveis quando viável.

## 8. Compatibilidade e estratégia nativa

| Plataforma | Estratégia candidata | Pontos de validação |
|---|---|---|
| Windows 10/11 x64 | Win32/WorkerW e renderização nativa | Explorer reiniciado, DPI, ícones, múltiplas telas, builds diferentes |
| macOS x86_64/ARM64 | AppKit, nível de janela apropriado, backend MPV ou AVFoundation | Spaces, Mission Control, Finder, Retina, consumo, suspensão |
| Linux X11 x64 | Janelas de desktop e hints compatíveis com WM | XFCE, KDE e GNOME/X11 conforme disponibilidade |
| Linux Wayland | Adaptadores específicos do compositor | Sem garantia universal; fase posterior |

WorkerW não é uma API pública estável para wallpapers animados. Validar fallback e recuperação após reinício do Explorer. No macOS, não presumir comportamento uniforme entre Spaces ou versões do sistema. Em Linux, distinguir X11 de Wayland e bloquear aplicação com mensagem clara em ambiente não suportado.

Mínimos de versão do macOS e distribuições Linux serão definidos após PoC. Testar macOS Intel antigo/OCLP separadamente; não declarar suporte oficial sem evidências.

## 9. Banco de dados e armazenamento

| Tabela | Campos principais |
|---|---|
| media_assets | id, sha256, relative_path, mime_type, duration_ms, width, height, size_bytes, thumbnail_path, created_at |
| wallpapers | id, asset_id, name, favorite, created_at, updated_at |
| wallpaper_settings | wallpaper_id, loop_start_ms, loop_end_ms, speed, fit, zoom, offset_x, offset_y, brightness, contrast, saturation |
| display_assignments | display_key, wallpaper_id, enabled, updated_at |
| app_settings | key, value_json, updated_at |

Chaves estrangeiras, índices, migrações versionadas e transações. Permitir múltiplas configurações sobre uma mesma mídia. Deduplicar por hash; apagar mídia gerenciada somente quando não houver referências. Identificadores de monitor devem tolerar reconexão e mudanças de topologia.

```text
<AppData>/KliqoMotion/
  database.sqlite3
  media/
  thumbnails/
  cache/
  logs/
```

Usar diretórios de dados apropriados de cada SO, caminhos relativos internos e escrita segura. Arquivos ausentes ou corrompidos devem gerar estado recuperável. Importação por cópia temporária e rename atômico quando possível; reconciliar arquivos órfãos na inicialização. Não gravar na pasta de instalação.

## 10. Requisitos não funcionais

- Offline após instalação, sem login e sem chamadas externas obrigatórias.
- Decodificação por GPU quando suportada, fallback por software com indicação no diagnóstico.
- Não carregar vídeos completos em memória; limitar concorrência e cache de thumbnails.
- Não manter renderização ativa desnecessariamente ao pausar.
- UI responsiva durante importação, reprodução e edição.
- Recuperação controlada de falhas; evitar processos órfãos e loops infinitos de reinício.
- Preservar wallpaper original e interação normal com desktop.
- Segurança: validar formatos pelo conteúdo, tamanhos, caminhos e metadados; usar argumentos de subprocesso sem shell; permissões Tauri mínimas; CSP restritiva; sem executar conteúdo importado.
- Logs locais não devem conter segredos nem dados pessoais desnecessários; sem upload automático.
- Distribuição com verificação de integridade, dependências licenciadas e instruções de desinstalação.

### Metas iniciais de desempenho (não medidas)

Benchmark com MP4 H.264 1080p/30 FPS, uma tela, UI fechada, 10 minutos de reprodução após aquecimento. Registrar hardware, SO, codec, backend e modo de decodificação.

| Métrica | Meta inicial proposta |
|---|---|
| CPU do motor em hardware compatível | Média <= 5% da capacidade total de CPU |
| Memória do conjunto de processos em reprodução | <= 250 MB RSS agregado como referência inicial |
| Inicialização de mídia local | <= 2 s em condições de referência |
| Pausa | Redução perceptível de CPU/GPU frente à reprodução |
| Estabilidade | 60 min sem falha ou crescimento contínuo de memória |

Esses limites são metas de engenharia, não garantias. Revisar após medição real; RSS agregado pode contar páginas compartilhadas mais de uma vez. Registrar também GPU, energia quando disponível, frames perdidos e comportamento em hardware antigo.

## 11. Estrutura do repositório

```text
kliqo-motion/
├── AGENTS.md
├── README.md
├── CHANGELOG.md
├── docs/
│   ├── ESCOPO_DESENVOLVIMENTO.md
│   ├── ROADMAP.md
│   ├── STATUS.md
│   ├── TEST_MATRIX.md
│   └── adr/
├── src/
│   ├── components/{library,editor,timeline,ui}/
│   ├── pages/
│   ├── hooks/
│   ├── stores/
│   ├── services/
│   └── types/
├── src-tauri/
│   ├── src/
│   │   ├── commands/
│   │   ├── engine/
│   │   ├── platform/{windows,macos,linux}/
│   │   ├── library/
│   │   ├── storage/
│   │   ├── performance/
│   │   └── main.rs
│   ├── migrations/
│   ├── capabilities/
│   ├── binaries/
│   └── Cargo.toml
├── tests/
├── package.json
└── .github/workflows/
```

Estrutura proposta, adaptável mediante registro em ADR. Não versionar mídia de usuário, cache, banco local, credenciais ou binários gerados sem justificativa.

## 12. Roadmap de implementação

### Fase 0 — Fundação

- [ ] Criar repositório, `AGENTS.md`, README, documentação e lockfiles.
- [ ] Inicializar Tauri/React/TypeScript/Rust e lint/format/test.
- [ ] Configurar CI básico e detectar capacidades do SO.
- [ ] Validar versões e dependências nos três sistemas.

**Gate:** build inicial reproduzível e instruções de setup documentadas.

### Fase 1 — Proof of Concept nativa

- [ ] Criar interface mínima de seleção de MP4/GIF.
- [ ] Validar MPV/libmpv e alternativa macOS, se necessária.
- [ ] Reproduzir sem áudio, testar seek, pausa e loop A-B.
- [ ] Implementar adaptador Windows; validar desktop real.
- [ ] Implementar adaptador macOS; validar Intel e ARM quando disponíveis.
- [ ] Implementar adaptador Linux X11 e detectar Wayland.
- [ ] Restaurar desktop e encerrar recursos corretamente.
- [ ] Medir desempenho e registrar decisão de backend em ADR.

**Gate:** pelo menos uma plataforma reproduz wallpaper real; cada plataforma só avança para suporte oficial após seu próprio teste nativo. Não confundir janela fullscreen com wallpaper real.

### Fase 2 — Biblioteca local

- [ ] SQLite, migrações e storage.
- [ ] Importação, deduplicação, metadados e thumbnails.
- [ ] Grid, busca, favoritos e operações de catálogo.
- [ ] Tratamento de arquivos inválidos, ausentes e falta de espaço.

**Gate:** catálogo persiste após reinício e arquivos originais não são alterados.

### Fase 3 — Editor

- [ ] Preview isolado, timeline e thumbnails temporais.
- [ ] Marcadores A-B e campos precisos de tempo.
- [ ] Validar ranges, salvar/cancelar/restaurar.
- [ ] Ajustes de velocidade, enquadramento, zoom e imagem conforme capacidades.
- [ ] Aplicar configurações ao motor nativo.

**Gate:** trecho escolhido reproduz continuamente, sem áudio e sem alterar a mídia original; estado salvo sobrevive ao reinício.

### Fase 4 — Sistema e desempenho

- [ ] Múltiplos monitores, hotplug, DPI e resoluções diferentes.
- [ ] Tray/menu bar e autostart opcional.
- [ ] Pausa automática e perfis de desempenho.
- [ ] Recuperação após suspensão e falhas do player.
- [ ] Benchmark e correções de consumo.

**Gate:** recursos são liberados corretamente; pausa manual não é revertida por política automática.

### Fase 5 — QA e distribuição

- [ ] Testes unitários, integração, regressão e matriz nativa.
- [ ] Validar licenças, empacotamento e dependências.
- [ ] Gerar instaladores, checksums e release notes.
- [ ] Documentar compatibilidade real e limitações conhecidas.
- [ ] Testar instalação limpa, atualização e desinstalação.

**Gate:** todos os P0/P1 aplicáveis aprovados ou limitações explicitamente documentadas e aceitas antes da release.

## 13. Plano de testes e critérios de aceite

| Caso | Resultado esperado |
|---|---|
| Importar MP4/GIF válido | Catálogo e thumbnail persistem; mídia original intacta |
| Importar arquivo inválido ou sem espaço | Erro amigável, sem registro inconsistente ou cópia parcial |
| Aplicar wallpaper | Mídia atrás dos ícones, sem roubar foco ou capturar mouse |
| Loop 8–24 s | Playback retorna ao início do trecho; tolerância registrada conforme backend |
| Range inválido | Rejeitado no frontend e backend |
| Preview e cancelar | Wallpaper ativo permanece inalterado |
| Fechar e reabrir UI | Reprodução permanece ativa se configurada |
| Reiniciar app | Preferências e biblioteca recuperadas; aplicar conforme configuração |
| Pausar manualmente e sair de fullscreen | Continua pausado manualmente |
| Remover monitor / suspender | Sessão reconciliada ou encerrada com segurança |
| Encerrar/desinstalar | Desktop restaurado, sem processos órfãos |
| Importar mídia com áudio | Nenhuma saída de áudio durante preview ou wallpaper |
| Executar offline | Funcionalidades locais operam sem internet |

Testes Rust para validação de ranges, persistência, deduplicação e máquina de estados; testes frontend para editor, catálogo e erros; testes IPC e smoke tests empacotados por SO. Testes de desktop real exigem sessão gráfica adequada: CI headless não substitui validação nativa. Registrar data, versão, arquitetura, ambiente, resultado e evidência em `docs/TEST_MATRIX.md`.

## 14. Distribuição

| Sistema | Artefato planejado |
|---|---|
| Windows x64 | MSI e/ou NSIS EXE |
| macOS Intel | DMG x86_64 |
| macOS Apple Silicon | DMG arm64 |
| Linux x64 | AppImage e/ou DEB |

CI com builds específicos por plataforma e checksums. Assinatura Windows e assinatura/notarização macOS dependem de certificados e contas apropriados; não presumir distribuição pública sem alertas ou custo zero. Não recomendar desabilitar mecanismos de segurança do SO. Publicação inicialmente pelo GitHub Releases, sem atualização automática obrigatória no MVP.

## 15. Governança obrigatória dos agentes de IA

**O `AGENTS.md` na raiz é o documento operacional obrigatório para todos os agentes de desenvolvimento.**

Antes de qualquer tarefa, ler `AGENTS.md`, este escopo, `docs/STATUS.md`, as instruções específicas do diretório e os ADRs relevantes. Inspecionar o estado real do Git e do código antes de alterar arquivos. Se houver divergências, informar e reconciliar; não sobrescrever trabalho de terceiros.

A cada tarefa de desenvolvimento, inclusive correção, refatoração, mudança de configuração, dependência ou teste:

1. Atualizar o `AGENTS.md` na mesma alteração, registrando resumo factual do progresso, decisões, próximos passos e limitações pertinentes.
2. Atualizar `docs/STATUS.md` e `docs/ROADMAP.md` quando houver mudança de estado; atualizar ADRs, README e CHANGELOG quando aplicável.
3. Executar verificações pertinentes ou registrar explicitamente as que não puderam ser executadas e o motivo.
4. Revisar o diff, incluindo documentação. Nunca marcar tarefa como concluída sem evidência.
5. Encerrar com arquivos alterados, testes executados e resultados, limitações e próximo passo.

O `AGENTS.md` deve permanecer conciso; detalhes históricos extensos vão para STATUS, CHANGELOG e ADRs. Não registrar segredos, dados de usuários ou caminhos pessoais. Em tarefas exclusivamente de leitura, não alterar arquivos apenas para produzir um diff. Em tarefas interrompidas, registrar estado parcial se houver alterações no workspace.

### Controle de cumprimento

A regra deve ser reproduzida nas instruções dos agentes que não leem `AGENTS.md` automaticamente (por exemplo, `CLAUDE.md` apontando para o arquivo). Verificar o comportamento de cada agente. Um arquivo Markdown não garante sozinho o cumprimento: configurar, na Fase 0, uma verificação de PR que sinalize mudanças de código/configuração sem atualização do `AGENTS.md`, com exceções justificadas para automações e alterações exclusivamente documentais.

## 16. Definition of Done

Uma tarefa somente é considerada concluída quando:

- [ ] Critérios de aceite atendidos e alterações dentro do escopo.
- [ ] Código revisado, formatado e tipado, sem erros conhecidos introduzidos.
- [ ] Testes pertinentes executados ou limitações explicitadas.
- [ ] Build relevante validado ou marcado como pendente, sem alegar sucesso inexistente.
- [ ] Sem segredos, mídia de usuário ou arquivos gerados indevidos no Git.
- [ ] `AGENTS.md` atualizado na mesma alteração.
- [ ] Status, roadmap, ADR e changelog atualizados conforme necessidade.

## 17. Primeira tarefa para os agentes

Inicializar a Fase 0 e preparar uma PoC mínima da Fase 1, sem implementar biblioteca, editor completo ou funcionalidades futuras. Criar a base Tauri + React + TypeScript + Rust; verificar toolchain e dependências no ambiente atual; estabelecer contratos de backend e adaptador nativo; testar MP4 local sem áudio e loop A-B. Só após reprodução isolada funcionar, integrar a superfície de desktop do SO disponível. Não declarar as demais plataformas validadas. Documentar comandos reproduzíveis, resultados reais, bloqueios e atualizar obrigatoriamente `AGENTS.md`.

## 18. Decisões pendentes

Nome final, identidade visual, licença do projeto, versões mínimas de SO, backend definitivo por plataforma, política de empacotamento de codecs, orçamento de assinatura e distribuição, suporte Wayland e metas finais de desempenho. Essas decisões não devem bloquear a PoC quando puderem ser isoladas. A arquitetura, prioridades e metas deste documento são propostas iniciais; nenhuma implementação ou benchmark foi executado na elaboração do escopo.
