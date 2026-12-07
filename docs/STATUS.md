# Estado do projeto

2026-12-04 · Fundação local e PoC nativa em andamento.

O diretório inicial continha o AGENTS e o escopo na raiz. O escopo foi movido para `docs/`. README, CLAUDE, changelog, roadmap, matriz e ADR foram criados junto à base de código.

- A janela Tauri consulta o Rust por `get_capabilities` e informa sistema, arquitetura, sessão e disponibilidade. Wayland tem precedência sobre XWayland. O build local sem instalador e a abertura da janela foram verificados no macOS Intel.
- A PoC macOS usa AVFoundation para preparar a trilha de vídeo e AppKit para a superfície experimental. O diagnóstico Tauri e o protótipo Swift executam separadamente.
- O teste isolado da libmpv confirmou dois retornos do loop com áudio desativado. O protótipo AVFoundation confirmou a reprodução sem trilha de áudio, loop, pausa e seek. Na sessão gráfica Intel, a janela AppKit atingiu o nível entre fundo e ícones, com camada de vídeo pronta.
- A escolha do backend segue aberta. Faltam GIF, testes de interação com o Finder e Spaces, medição de desempenho, validação em macOS ARM e execução da CI multiplataforma.

Consulte a [matriz de testes](TEST_MATRIX.md) e a [decisão sobre os protótipos](adr/0001-fundacao-e-prototipos-de-midia.md).


## Preview 0.1.1

O app AppKit tem uma janela de controles com amostra embutida, seleção de MP4, intervalo opcional em milissegundos, prévia em janela, aplicação no desktop e remoção. Uma nova reprodução só substitui a anterior após preparar a mídia e a superfície. A janela inativa é retirada sem alterar o wallpaper configurado. O ZIP do macOS Intel é gerado localmente com assinatura ad hoc.

GIF sintético passou no teste isolado da libmpv. A seleção no preview continua restrita a MP4. Finder, Spaces, macOS ARM, Win32 e X11 permanecem pendentes.

## Preview 0.1.2

A PoC AppKit aceita GIF no mesmo seletor de MP4. ImageIO decodifica os quadros e Core Animation os apresenta no intervalo escolhido, respeitando os tempos disponíveis no GIF. Arquivos sem tempos válidos usam 100 ms por quadro. A decodificação ocorre fora da fila principal e tem limites de 32 MiB de arquivo, 1500 quadros, 4096 pixels por dimensão e 96 MiB estimados de quadros decodificados. Esses limites pertencem à PoC. O ZIP inclui um GIF sintético para teste.

## Preview 0.1.3

O coordenador da PoC observa as notificações de suspensão e retorno do NSWorkspace e mantém a pausa manual independente da suspensão. Em sessão gráfica Intel, a superfície real de ícones do Finder permaneceu acima do wallpaper de MP4 e GIF. A janela estava configurada para participar de todos os Spaces. A máquina tinha um único Space configurado, portanto a transição real continua pendente. Os eventos de suspensão foram simulados no processo, sem colocar a máquina em repouso.

## Validação manual do macOS Intel

Finder, Spaces e repouso físico foram marcados como validados conforme o teste manual reportado pela usuária no preview 0.1.3. O próximo incremento inicia a avaliação de desempenho da Fase 1 com uma amostra H.264 1080p/30 FPS.

## Preview 0.1.5

O benchmark de 600 s com vídeo H.264 1080p/30 FPS foi concluído no macOS Intel com o preview extraído do ZIP. O primeiro quadro foi preparado em 0,856 s. O processo usou em média 2,80% de um núcleo durante a reprodução e 0,27% em pausa, com pico de RSS de 36,9 MiB. A avaliação de GPU, modo de decodificação, serviços do sistema e estabilidade de 60 min segue pendente. Veja a [matriz de testes](TEST_MATRIX.md).

## Preview 0.1.6

O mesmo script gera os ZIPs Intel e Apple Silicon, com alvo macOS 15, verificação de arquitetura e assinatura local. O preview e o executável de diagnóstico Tauri foram compilados para ARM64 no macOS Intel. A execução da PoC em Apple Silicon segue pendente.


## Prioridade das próximas entregas

A implementação do MVP continua voltada a Windows, macOS e Linux. A biblioteca local é a próxima entrega funcional, em paralelo com as pendências dos adaptadores. Durante o desenvolvimento, apenas o preview macOS Intel será atualizado para testes. Os executáveis de distribuição dos demais alvos serão retomados depois que as funcionalidades do MVP estiverem completas.

## Preview 0.2.0

A biblioteca local inicia a Fase 2 no preview Intel. O núcleo Rust importa MP4/GIF em cópias gerenciadas, valida conteúdo e metadados básicos, deduplica por SHA-256 e mantém o catálogo em SQLite ao fechar o app. O usuário seleciona mídias anteriores na lista da biblioteca. Miniaturas, busca, favoritos, limpeza geral de órfãos e integração da interface Tauri seguem pendentes.

## Preview 0.2.1

O catálogo AppKit apresenta miniaturas de MP4 e GIF, busca pelo nome sem distinção de acentos ou maiúsculas e filtro de favoritos. A migração 002 adiciona o favorito à tabela de wallpapers e preserva os itens anteriores. As miniaturas são geradas sob demanda e mantidas em cache de memória da sessão.

## Preview 0.2.2

O preview permite renomear o item sem alterar o arquivo e excluí-lo com confirmação. A exclusão mantém os originais e encerra a reprodução daquele item se estiver ativa. O SQLite registra a exclusão de catálogo e a limpeza pendente da cópia em uma transação. Cópias bloqueadas são tratadas nas próximas aberturas da biblioteca.

## Preview 0.2.3

A interface Tauri lista, importa, busca, favorita, renomeia e exclui itens usando o núcleo SQLite existente. O seletor nativo é aberto pelo Rust. O ZIP Intel inclui o app Tauri da biblioteca e o app AppKit para reprodução e aplicação no desktop, com o mesmo catálogo. A validação nativa nos demais sistemas permanece pendente.

## Preview 0.3.0

Primeiro incremento da Fase 3. O editor Tauri valida e salva limites A–B em milissegundos. A prévia isolada de MP4 repete o trecho sem som onde o WebView permite vídeo local. Para GIF, o editor salva o intervalo e o app nativo o carrega na seleção da mídia. A prévia de GIF no Tauri, a linha do tempo com miniaturas temporais e os controles de enquadramento permanecem pendentes.

## Preview 0.3.1

O editor Tauri apresenta GIF em canvas e repete o intervalo A–B do rascunho antes de salvar. O Rust compõe quadros parciais e transparentes, respeita os atrasos do catálogo e limita a resolução da prévia para manter o pacote binário dentro de 32 MiB. A mídia original e o loop já salvo permanecem intactos até o usuário salvar. Miniaturas temporais e ajustes adicionais do editor seguem pendentes.

## Preview 0.3.2

O editor Tauri mostra até oito miniaturas ao longo da duração. Clicar em uma delas pausa a prévia e posiciona a mídia no tempo indicado. A faixa destaca os limites A e B do rascunho. GIF reutiliza os quadros compostos da prévia. MP4 amostra instantes com um decodificador WebView separado para preservar a reprodução principal. A biblioteca e o editor usam a mesma direção visual, descrita em `docs/DESIGN.md`.

## Preview 0.3.3

O Tauri aciona o motor AppKit incluído no ZIP Intel e aguarda o primeiro quadro estar pronto. A interface pode aplicar, pausar, retomar e remover o wallpaper. Quando o Tauri termina, o fechamento do canal encerra o motor. A biblioteca gera miniaturas via AVFoundation/ImageIO no macOS e mantém o WebView como fallback. A navegação separa Biblioteca, Editor e Configurações. As preferências de enquadramento da próxima aplicação e ordenação são locais ao WebView. Suporte aos demais motores de desktop segue pendente.

## Preview 0.4.0

Redesign da interface Tauri, página Sobre e novo ícone. O motor de wallpaper e o catálogo não mudaram. O ensaio manual da interface nova na WebView do Tauri está pendente. O app AppKit mantém o ícone anterior.

## Preview 0.4.2 — Enquadramento no Editor

O Editor oferece Preencher, Ajustar, Esticar e Usar padrão. A seleção atualiza a prévia de MP4 e GIF. A edição salva enquadramento e loop juntos no SQLite. Aplicar pela biblioteca ou pelo Editor usa o modo salvo no AppKit.

## Preview 0.5.0 — Fechamento funcional da Fase 3

O Editor inclui velocidade de 0,5× a 2×, zoom, deslocamento horizontal e vertical, brilho, contraste e saturação. O rascunho é aplicado à prévia, e Salvar e aplicar usa a edição persistida no AVFoundation e ImageIO/Core Image. A validação da aplicação em Windows e Linux depende dos adaptadores.

## Preview 0.6.0 — Sistema e desempenho

No macOS, o app aplica em uma tela ou em todas. Aplicações individuais em telas diferentes coexistem. Aplicar em uma tela substitui uma sessão de duplicação anterior. O AppKit cria e remove superfícies conforme a topologia, ajustando a janela às dimensões lógicas da tela. A barra do sistema oferece abrir, pausar, retomar, remover e sair. A inicialização com a sessão abre o aplicativo e é opt-in.

Pausa manual, suspensão, tela apagada, bloqueio, bateria e tela cheia são avaliados separadamente. A detecção de tela cheia usa os limites da janela principal do aplicativo em primeiro plano e é heurística. O supervisor tem uma tentativa por sessão quando o processo termina inesperadamente. Os perfis limitam a cadência de apresentação e deixam a seleção do decodificador a cargo do AVFoundation. A validação física e por plataforma está registrada na matriz.

## Preview 0.6.1 — Fechar para a bandeja

A opção em Inicialização e janela mantém o app e os wallpapers ativos. No macOS e Windows, o clique principal no ícone reabre a janela, e o secundário abre o menu com Sair do Kliqo Motion. Em Linux, os cliques seguem a convenção da bandeja do ambiente gráfico.

## Preview 0.6.2 — Seletor de monitor

A Biblioteca e o Editor exibem o seletor Monitor no topo quando o motor de desktop está disponível. As duas telas compartilham e persistem a seleção usada na próxima aplicação.

## Preview 0.7.0

Página Monitores para definir o wallpaper de cada tela. As atribuições valem durante a sessão do app e ainda não são restauradas ao reabrir.
