# Matriz de testes

Ambiente local de 2026-12-04: macOS 15.8.3 (24H241), Intel Core i7-4558U x86_64, Node 24.22.3, npm 11.21.2, Rust 1.100.1 e Swift 6.1.2. A amostra gerada localmente contém H.264 640×360 a 30 FPS e AAC, com 4 s de duração. O intervalo exercitado foi 1000–2500 ms.

| Plataforma | Verificação | Resultado |
| --- | --- | --- |
| macOS Intel | npm ci, Biome, TypeScript, Vitest e Vite | Aprovados. Um teste da mensagem de Wayland. |
| macOS Intel | cargo fmt, Clippy e cargo test | Aprovados. Dois testes de detecção X11/Wayland. |
| macOS Intel | Build Tauri debug sem instalador e abertura | Aprovado. Executável abriu janela de 560 × 360 no WindowServer. |
| Git local | Regra de alteração de AGENTS | Aprovada com mudança documental, mudança de código sem AGENTS e mudança de código com AGENTS. |
| macOS Intel | libmpv 2, saída de vídeo nula | Aprovado. Observados dois retornos de 2,5 s a 1 s e `aid=no`. |
| macOS Intel | AVFoundation, `smoke` | Aprovado. Retorno do loop, ausência de trilha de áudio, pausa e seek com erro de posição reportado de 0 ms. |
| macOS Intel | Arquivo inválido, intervalo fora de duração e integridade | Aprovado. Entradas inválidas rejeitadas e SHA-256 da amostra preservado após a execução. |
| macOS Intel | AppKit, `desktop-smoke` em sessão gráfica | Aprovado para a amostra. Camada pronta para exibição, nível entre fundo e ícones no WindowServer, janela sem foco e configurada para ignorar mouse. Processo encerrou normalmente. |
| macOS Intel | Interação com Finder, Spaces, suspensão e GIF | Pendente. |
| macOS Intel/ARM, Windows e Ubuntu | CI de compilação | Configurada, execução pendente. O Git local ainda está sem remoto. |
| Windows e Linux X11 | Aplicação nativa | Pendente de adaptadores e sessão gráfica. |
| Linux Wayland | Detecção | Sem ensaio em sessão Wayland real. Aplicação indisponível. |
| Todas | Empacotamento, instalação e benchmark | Pendentes. |

A libmpv usada está no bundle local do IINA 1.5.2. A execução utilizou Python 3.14 e `DYLD_LIBRARY_PATH=/Applications/IINA.app/Contents/Frameworks`. O caminho da biblioteca foi `/Applications/IINA.app/Contents/Frameworks/libmpv.2.dylib`. A amostra pode ser recriada conforme o [README](../README.md).


## Preview 0.1.1

| Plataforma | Verificação | Resultado |
| --- | --- | --- |
| macOS Intel | Empacotamento do preview | Swift compilado para x86_64, assinatura local verificada e ZIP extraído com sucesso. A janela de controles foi registrada no WindowServer. |
| macOS Intel | GIF sintético na libmpv isolada | Dois retornos de 2,5 s para 1 s, com `aid=no`. O preview AppKit seleciona MP4. |
| macOS Intel | Aplicação e remoção a partir do bundle extraído | A superfície AppKit ficou abaixo dos ícones, sem foco e ignorando eventos do mouse. Após a remoção, a janela desapareceu do WindowServer e o wallpaper configurado foi preservado. |

## Preview 0.1.2

| Plataforma | Verificação | Resultado |
| --- | --- | --- |
| macOS Intel | ZIP local e regressão MP4 | Assinatura ad hoc, integridade do ZIP e smoke de MP4 passaram. |
| macOS Intel | GIF sintético, 1050–2475 ms | ImageIO apresentou vários quadros, retornou ao início do intervalo, pausou e retomou. Janela de prévia registrada no WindowServer. |
| macOS Intel | GIF no desktop e remoção | Janela abaixo dos ícones, sem foco, removida do WindowServer. Wallpaper configurado e SHA-256 do GIF preservados. |
| macOS Intel | Entradas GIF inválidas | Intervalo acima da duração e MP4 renomeado para GIF rejeitados. |

## Preview 0.1.3

| Plataforma | Verificação | Resultado |
| --- | --- | --- |
| macOS Intel | Finder e WindowServer, MP4 e GIF | Uma superfície real do Finder no nível dos ícones permaneceu acima da janela de wallpaper, antes e depois dos eventos simulados. A janela não estava em foco, ignorava mouse e foi removida sem alterar o wallpaper configurado. |
| macOS Intel | Spaces | Configuração AppKit `canJoinAllSpaces` e `stationary` confirmada. A sessão tinha um único Space configurado. A troca real e a interação com os ícones ficam para ensaio manual. |
| macOS Intel | Suspensão simulada, MP4 e GIF | Notificações do NSWorkspace injetadas no processo confirmaram pausa ao suspender, retomada ao despertar e preservação de pausa manual. Repouso físico e retorno ainda pendentes. |
| macOS Intel | Preview distribuído localmente | ZIP extraído, assinatura verificada, testes de MP4/GIF executados no bundle. |

## Validação manual reportada

A usuária reportou ter testado e pediu marcar como validados Finder, Spaces e repouso físico no macOS Intel usando o preview 0.1.3. O registro se limita a esse ambiente. Os ensaios automatizados da seção anterior são evidência separada.

## Benchmark preliminar no preview 0.1.4

macOS 15.8.3, Intel i7-4558U com 4 CPUs lógicas. A amostra sintética H.264/AAC 1920 × 1080 a 30 FPS foi aplicada no desktop principal com AVFoundation, intervalo de 1 a 9 s e janela de controles fechada. Uma coleta de 30 s após 5 s de aquecimento registrou o primeiro quadro em 0,689 s, CPU média de 3,04% de um núcleo (0,76% normalizado por CPUs lógicas) e pico de RSS de 37,4 MiB no processo do preview. Em 10 s de pausa, a CPU média caiu para 0,27% de um núcleo. O pico de RSS é acumulado ao longo do processo.

O ensaio não mediu a GPU, o modo de decodificação, o RSS agregado dos serviços do sistema, a janela de referência de 10 min ou a estabilidade de 60 min. O ZIP 0.1.4 foi verificado e o smoke de desktop para MP4 passou no aplicativo extraído.

## Benchmark de 10 minutos no preview 0.1.5

Em 2026-12-04, macOS 15.8.3 (24H241), Intel Core i7-4558U, 4 CPUs lógicas, GPU Intel Iris, uma tela ativa de 1280 × 800 e alimentação externa. Amostra sintética H.264/AAC 1920 × 1080 a 30 FPS, loop de 1 a 9 s, AVFoundation sem áudio e janela de controles fechada. O benchmark verificou a superfície do Finder acima do wallpaper antes da coleta. Após 5 s de aquecimento, foram medidos 600 s de reprodução e 10 s em pausa. `caffeinate -di` manteve o sistema acordado durante a coleta.

| Métrica | Resultado |
| --- | --- |
| Primeiro quadro pronto | 0,856 s |
| CPU média em reprodução | 2,80% de um núcleo ou 0,70% normalizado por CPUs lógicas |
| CPU média em pausa | 0,27% de um núcleo ou 0,07% normalizado por CPUs lógicas |
| Pico de RSS acumulado do processo | 36,9 MiB |

O processo encerrou com código 0. Assinatura ad hoc, integridade do ZIP e smoke de MP4/GIF passaram. Modo de decodificação, GPU, energia, quadros perdidos, RSS agregado e estabilidade de 60 min permanecem pendentes. Log local em `.build/benchmark-0.1.5.49R59Osq/benchmark.log`.

## Preview 0.1.6

| Alvo | Verificação | Resultado |
| --- | --- | --- |
| macOS Intel | Preview x86_64 e ZIP | Assinatura e integridade aprovadas. Smoke MP4/GIF no script e smoke desktop MP4 no bundle extraído passaram, incluindo Finder, suspensão simulada e remoção. |
| macOS Apple Silicon | Preview ARM64 em compilação cruzada | Bundle extraído com binário arm64, versão 0.1.6, alvo macOS 15.0 e assinatura ad hoc verificada. Execução em hardware Apple Silicon pendente. |
| macOS Apple Silicon | Diagnóstico Tauri em compilação cruzada | `npm run tauri build -- --debug --no-bundle --target aarch64-apple-darwin -- --locked` aprovado. Binário arm64 confirmado com `lipo`. |

Biome, TypeScript, Vitest, Vite e formatação Rust passaram no host Intel.

## Preview 0.2.0 — Biblioteca local

| Plataforma | Verificação | Resultado |
| --- | --- | --- |
| macOS Intel | Núcleo Rust e SQLite | Três testes de integração aprovados: persistência/deduplicação/recuperação de cópia ausente, rejeição de GIF truncado sem resíduos e deduplicação concorrente. Clippy do pacote aprovado. |
| macOS Intel | Auxiliar do ZIP extraído | Importação de MP4 640×360 e GIF 160×90, ambos de 4 s. Consultas em novos processos retornaram dois itens, com metadados corretos. Reimportações preservaram os IDs e mantiveram dois arquivos gerenciados. SHA-256 das cópias e dos originais conferido. |
| macOS Intel | Reprodução a partir do armazenamento | Smoke MP4/GIF passou com as cópias gerenciadas. Assinatura local do bundle, incluindo o auxiliar, e integridade do ZIP verificadas. |
| Apple Silicon, Windows e Linux | Biblioteca | Núcleo portátil. Execuções da biblioteca nesses alvos ainda pendentes. |

## Preview 0.2.1 — Miniaturas, busca e favoritos

| Plataforma | Verificação | Resultado |
| --- | --- | --- |
| macOS Intel | SQLite e migração 002 | Catálogo da versão anterior preservou nome e ID. Favoritar e desfavoritar persistiram após reabertura. ID inexistente rejeitado. Testes do workspace e Clippy da biblioteca passaram. |
| macOS Intel | Miniaturas e filtro | As amostras MP4 e GIF produziram imagens de 160 × 90. A busca encontrou “Vídeo da manhã” com “VIDEO DA MANHA”; filtro de favoritos excluiu item não marcado. |
| macOS Intel | ZIP extraído | Versão e assinatura verificadas. Importação, reimportação e leitura em novos processos preservaram favoritos; remoção do favorito manteve o item. Smoke de MP4/GIF e integridade do ZIP passaram. |

## Preview 0.2.2 — Renomear e excluir

| Plataforma | Verificação | Resultado |
| --- | --- | --- |
| macOS Intel | Migração e operações do catálogo | Sete testes da biblioteca passaram. Migração preservou IDs e favoritos, nomes inválidos foram rejeitados e nomes válidos persistiram. IDs removidos não foram reutilizados. |
| macOS Intel | Remoção segura e retomada da limpeza | Cópia gerenciada removida e original preservado. Um diretório inesperado permaneceu intacto e a pendência foi limpa depois que o bloqueio foi resolvido. |
| macOS Intel | Preview extraído | Assinatura e integridade do ZIP verificadas. O auxiliar empacotado renomeou e excluiu MP4/GIF sem alterar o SHA-256 dos arquivos originais. Smoke de reprodução MP4/GIF passou. |

## Preview 0.2.3 — Biblioteca Tauri

| Plataforma | Verificação | Resultado |
| --- | --- | --- |
| macOS Intel | Frontend e catálogo | Biome, TypeScript, Vitest e Vite passaram. Os nove testes Rust do workspace, Clippy e formatação Rust passaram. |
| macOS Intel | Inicialização WebView → IPC → SQLite | Build Tauri com diretório temporário abriu janela de 960 × 700. A chamada de listagem do WebView inicializou o catálogo SQLite na versão 3. O catálogo pessoal não foi usado nesse teste. |
| macOS Intel | ZIP 0.2.3 | Os dois apps foram extraídos e tiveram assinatura local e versão verificadas. Integridade do ZIP, importação das amostras pelo auxiliar e smoke MP4/GIF no app AppKit passaram. |
| Apple Silicon, Windows e Linux | Execução da nova biblioteca Tauri | Pendente. No Linux, o CSP bloqueia miniaturas em vídeo; fica disponível o marcador de formato para MP4. |

## Preview 0.3.0 — Editor A–B

| Plataforma | Verificação | Resultado |
| --- | --- | --- |
| macOS Intel | Validação React e Rust | Vitest rejeitou campos vazios, fracionários, invertidos e fora da duração. Os 10 testes Rust do workspace passaram, incluindo persistência após reabrir, restauração para duração inteira e remoção do intervalo com o item. |
| macOS Intel | Compatibilidade do catálogo | Migração 004 adiciona os intervalos sem modificar os itens existentes. A PoC AppKit compilou com leitura do novo campo opcional. |
| macOS Intel | Preview 0.3.0 extraído | Versão, assinatura local dos dois apps e integridade do ZIP verificadas. MP4 e GIF passaram nos smoke tests nativos. O auxiliar retornou o intervalo de 750–1950 ms de uma base temporária e o AppKit executou esse trecho no MP4 gerenciado. |
| macOS Intel | Verificações estáticas | Biome, TypeScript, Vite, Clippy do workspace e formatação Rust passaram. |

## Preview 0.3.1 — GIF no editor Tauri

| Plataforma | Verificação | Resultado |
| --- | --- | --- |
| macOS Intel | Composição GIF em Rust | Teste com quadros parciais, transparência, descarte para fundo e restauração do quadro anterior aprovado. Atrasos de 30, 70, 100 e 100 ms preservados. |
| macOS Intel | Temporização no frontend | Vitest verificou escolha de quadro por timestamp, recorte dentro de quadros e retorno a A ao atingir B. |
| macOS Intel | Rust → IPC → WebView → canvas | Build com catálogo temporário recebeu pacote binário e desenhou dois quadros distintos de um GIF 160 × 90 em um canvas. |
| macOS Intel | Preview 0.3.1 extraído | Ambos os apps assinados, versões e integridade do ZIP verificadas. Smoke dos backends nativos MP4/GIF passou. |

## Preview 0.3.2 — Linha do tempo e design

| Plataforma | Verificação | Resultado |
| --- | --- | --- |
| macOS Intel, Chromium com catálogo de teste | Editor MP4 em 500 × 630 | Oito miniaturas renderizadas. Clicar na amostra de 1,714 s posicionou o vídeo e exibiu o cursor na faixa. Sem overflow horizontal. |
| macOS Intel, Chromium com catálogo de teste | Editor GIF em 960 × 700 | Oito miniaturas renderizadas, com diferença visual entre primeiro e último quadros. Intervalo A–B destacado. |
| macOS Intel | Testes estáticos e revisão visual | Seis testes frontend passaram, incluindo amostragem e formatação dos tempos. Lint, typecheck, build Vite e detector visual passaram. Biblioteca e editor inspecionados em capturas desktop e compacta. |
| macOS Intel | ZIP 0.3.2 | Build Tauri e smoke nativo MP4/GIF passaram. Versão, assinatura local dos dois apps e integridade do ZIP extraído verificadas. |

## Preview 0.3.3 — Aplicação pelo Tauri

| Plataforma | Verificação | Resultado |
| --- | --- | --- |
| macOS Intel | Motor AppKit incluído no bundle | As duas amostras produziram JPEG válidos. MP4 e GIF sinalizaram primeiro quadro pronto e aceitaram pausa, retomada e encerramento pelo canal gerenciado. |
| macOS Intel, Chromium com catálogo de teste | Biblioteca e Configurações | Conferidos menu lateral, filtros, miniatura, ação Aplicar no cartão e opções de enquadramento e ordenação. |
| macOS Intel | Frontend | Biome, TypeScript, Vitest e build Vite passaram. |
| macOS Intel | WebView Tauri → IPC → AppKit | Com catálogo temporário, a interface importou as duas amostras, decodificou os JPEGs e acionou aplicação, pausa, retomada e remoção de MP4 e GIF. O estado ficou vazio após a remoção. |
| macOS Intel | Testes Rust | 11 testes do workspace passaram. |
| macOS Intel | Rust estático | Formatação e Clippy do workspace passaram. |
| macOS Intel | ZIP final 0.3.3 | Integridade, assinatura local e versão dos apps extraídos verificadas. Build Tauri e testes rápidos nativos de MP4/GIF passaram. |

## Preview 0.4.0 — Redesign e página Sobre

| Plataforma | Verificação | Resultado |
| --- | --- | --- |
| macOS Intel | Frontend e Rust | TypeScript, 7 testes Vitest, build Vite, `cargo fmt`, Clippy e 11 testes Rust passaram. Biome sem erros, com avisos de CSS. |
| macOS Intel, Chrome headless com IPC simulado | Interface | Biblioteca, estado vazio, Editor, Configurações, Sobre e largura de 500 px conferidos em capturas. |
| macOS Intel | ZIP 0.4.0 | Build Tauri, assinatura local, smoke nativo MP4/GIF e integridade passaram. |
| macOS Intel | WebView Tauri | Ensaio manual da interface nova pendente. |

## Preview 0.4.1 — Logo

| Plataforma | Verificação | Resultado |
| --- | --- | --- |
| macOS Intel, Chrome headless com a CSP de produção e IPC simulado | Logo | Visível na barra lateral e na página Sobre. |
| macOS Intel | Frontend e ZIP 0.4.1 | TypeScript, 7 testes Vitest, build, smoke nativo MP4/GIF e integridade passaram. |

## Preview 0.4.2 — Enquadramento no Editor

| Plataforma | Verificação | Resultado |
| --- | --- | --- |
| macOS Intel, Chrome headless com IPC simulado | Editor MP4 e GIF | Os três modos atualizaram o enquadramento da prévia pausada. Salvar enviou o modo selecionado e o ID da mídia. |
| macOS Intel | SQLite | Teste do catálogo migrou o schema 4 sem perder o loop, salvou e reabriu com Esticar, preservou a opção ao salvar apenas o loop e voltou a herdar o padrão. |
| macOS Intel | Camadas nativas | Gravidades conferidas nos layers de AVFoundation e Core Animation para Preencher, Ajustar e Esticar. |
| macOS Intel | Motor AppKit do ZIP final | MP4 e GIF sinalizaram primeiro quadro em cada um dos três modos e encerraram pelo canal gerenciado. |
| macOS Intel | Build e verificações | 7 testes frontend e 11 Rust aprovados. Typecheck, Vite, formatação Rust, Clippy e build Tauri passaram. Biome sem erros, com 10 avisos de CSS preexistentes. ZIP conferido após extração, com assinatura local, versão 0.4.2 e binário Intel. |

## Preview 0.5.0 — Ajustes finais do Editor

| Plataforma | Verificação | Resultado |
| --- | --- | --- |
| macOS Intel, Chrome headless com IPC simulado | MP4 e GIF no Editor | Mudanças de zoom e posição refletidas na prévia, brilho/contraste/saturação aplicados e valores enviados ao salvamento. Velocidade de 1,5× conferida no elemento MP4. |
| macOS Intel | Catálogo e frontend | 11 testes Rust e 7 frontend passaram. Migração, persistência dos ajustes e rejeição de valores inválidos verificadas. Typecheck e Vite passaram. |
| macOS Intel, sessão gráfica | Taxa do motor desktop | MP4 e GIF com brilho, contraste, saturação, zoom e deslocamento configurados atingiram 1,50× em regime, após um breve período de estabilização. A posição permaneceu estável em pausa. |
| macOS Intel | ZIP final 0.5.0 | Ambos os apps extraídos com versão e assinatura local verificadas. Binário x86_64, integridade do ZIP e smoke padrão MP4/GIF aprovados. O auxiliar empacotado abriu ambas as mídias em 0,5× e 2× com os ajustes de imagem e posição. |
| macOS Intel | Verificações estáticas | Formatação Rust e Clippy aprovados. Biome concluiu com 11 avisos de CSS e sem erros. |

## Preview 0.6.0 — Sistema e desempenho

| Plataforma | Verificação | Resultado |
| --- | --- | --- |
| macOS Intel, Chrome headless com IPC simulado | Configurações | Seleção de duas telas simuladas, perfil e pausa enviados à aplicação. Toggles de autostart e segundo plano exercitados com IPC simulado. |
| macOS Intel, sessão gráfica | Pausa manual e suspensão | Em uma tela Retina de 1280 × 800 a 2×, simuladas notificações de suspensão, retorno e configuração de telas. Reprodução parou e permaneceu em pausa manual após retornar. A sessão retomou apenas após liberar a pausa manual. |
| macOS Intel | Recuperação após falha | Teste Rust reiniciou uma vez um auxiliar encerrado, preservou a pausa manual e limpou a sessão após nova falha. O teste de seleção confirmou que sessões individuais de telas diferentes não se substituem. |
| macOS Intel | Pacote final | Versão 0.6.0, assinatura local, arquitetura x86_64 e integridade do ZIP verificadas. MP4 em monitor específico e GIF em todas as telas iniciaram no modo Econômico e encerraram após fechar o canal. |
| macOS Intel | Verificações automatizadas | 13 testes Rust e 7 de frontend aprovados. Typecheck, Vite, formatação Rust, Clippy e build Tauri passaram. Biome com 11 avisos de CSS. |
| macOS Intel | WebView Tauri com catálogo temporário | Monitores enumerados pelo AppKit, status do autostart consultado e barra do sistema disponível. MP4 e GIF aplicados, pausados, retomados e removidos pelo IPC. A checagem usou WebView visível após a tentativa oculta exceder o tempo. |
| macOS Intel | Validação física em aberto | Segunda tela, hotplug físico, DPI misto, login real e situações reais de tela cheia, bateria e bloqueio aguardam ensaio. |
| Windows, Linux e macOS ARM64 | Validação nativa | Pendente. Adaptadores Win32/X11 seguem em aberto. |

Benchmark exploratório de 1080p H.264, 60 FPS, com 2 s de aquecimento e cerca de 10 s por perfil. Uma tela, consumo restrito ao processo do motor. O perfil Econômico registrou 14,8% de um núcleo e 46,5 MiB de RSS máxima amostrada. O Equilibrado registrou 16,0% e 45,1 MiB. Desempenho registrou 8,0% e 40,7 MiB. O custo da composição para limitar quadros apareceu no processo local. O ensaio não demonstra economia de energia e não mede GPU, serviços de decodificação nem uso prolongado.

## Preview 0.6.1 — Minimizar para a bandeja

| Plataforma | Verificação | Resultado |
| --- | --- | --- |
| macOS Intel, Chrome headless com IPC simulado | Preferência de janela | A opção Minimizar para a bandeja ao fechar a janela foi exibida e a escolha persistiu ao ativá-la. |
| macOS Intel | ZIP 0.6.1 | Build Tauri, smoke de MP4 e GIF, versões, assinatura dos apps extraídos, arquitetura Intel e integridade do ZIP conferidos. |
| macOS Intel | Gesto no ícone da barra de menus | Clique secundário e seleção de Sair aguardam ensaio manual. O provedor Orca não expõe a barra de menus. |

## Preview 0.6.2 — Monitor no topo

| Plataforma | Verificação | Resultado |
| --- | --- | --- |
| macOS Intel, Chrome headless com IPC simulado | Biblioteca e Editor | Seletor visível acima dos filtros. A escolha foi mantida ao navegar entre as telas e enviada à ação Aplicar. O layout de 375 px foi conferido sem rolagem horizontal. |
| macOS Intel | Preview 0.6.2 | Build Tauri, smoke de MP4 e GIF, assinatura local, versão, arquitetura Intel e integridade do ZIP passaram. |

## Preview 0.7.0 — Wallpaper por monitor

| Plataforma | Verificação | Resultado |
| --- | --- | --- |
| macOS Intel | Verificações automatizadas | 10 testes frontend e 14 Rust, typecheck, build, Clippy e formatação passaram. Biome com avisos de CSS. |
| macOS Intel, Chrome headless com CSP de produção e IPC simulado | Página Monitores | Partindo de um wallpaper em todas as telas, a troca da tela 2 preservou o da tela 1. Layout conferido em 1000 e 500 px. |
| macOS Intel, Retina interna e Odyssey G5 | Motor do ZIP 0.7.0 | Posições enumeradas; MP4 em uma tela e GIF na outra ficaram prontos, simultâneos e encerraram com código 0. |
| macOS Intel | ZIP 0.7.0 | Build, smoke MP4/GIF, assinatura e versão conferidos. |
| macOS Intel | WebView Tauri com duas telas, hotplug e DPI misto | Ensaio manual pendente. |
