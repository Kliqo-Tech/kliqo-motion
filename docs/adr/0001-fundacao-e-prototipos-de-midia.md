# ADR 0001 — Fundação e protótipos de mídia

Data de registro 2026-12-04. Decisão provisória para as fases 0 e 1.

- O aplicativo Tauri expõe somente o diagnóstico de capacidades por IPC. Em Linux, a presença de XWayland não habilita aplicação de wallpaper. A capacidade de aplicar permanece desabilitada no Tauri até a integração.
- A PoC macOS é um executável Swift de desenvolvimento. Os contratos `MediaBackend` e `DesktopAdapter` isolam o controle de reprodução da janela AppKit. O contrato de superfície usa `AVPlayerLayer` nesta PoC e não é uma ABI multiplataforma.
- AVFoundation testa MP4 com uma composição contendo apenas vídeo e intervalo trimado em memória. AppKit testa uma janela transparente a eventos de mouse abaixo do nível dos ícones do Finder, sem escrever configurações do wallpaper do sistema.
- libmpv permanece candidata. O teste isolado usa saída nula e uma biblioteca local instalada. A lib do IINA foi usada como evidência de laboratório e não é uma dependência do aplicativo.
- Tauri e as dependências JS ficam travados pelos lockfiles. Tauri declara Apache-2.0 ou MIT. Os builds de CI geram binários de depuração sem instalador. A escolha de backend final, a revisão de licenças transitivas/codecs, a redistribuição, a assinatura e as versões mínimas de SO continuam pendentes.


## Incremento da PoC macOS

Os controles AppKit usam a mesma operação de aplicação do teste gráfico. O player e a superfície em uso são substituídos depois que a nova mídia é preparada e a nova janela é criada. A remoção fecha a janela de wallpaper e limpa a fila do AVFoundation. O preview é um bundle Swift local, assinado ad hoc e separado do Tauri.

O preview usa ImageIO para GIF local e entrega os quadros à superfície AppKit via CALayer. O adaptador recebe uma CALayer tanto para GIF quanto para MP4. Essa escolha é interna à PoC e segue sujeita à decisão multiplataforma.

A PoC reage a `willSleepNotification` e `didWakeNotification` de NSWorkspace no coordenador, que combina suspensão com pausa manual. Os backends continuam responsáveis apenas pela reprodução. A janela AppKit usa `canJoinAllSpaces` e `stationary`, com ensaio real de transição ainda pendente.

O modo local `benchmark` exercita o mesmo fluxo AppKit da PoC em uma superfície de desktop. A coleta usa tempo de CPU e pico de RSS do processo via `getrusage`. Serviços do sistema, GPU, energia e perdas de quadros ficam fora dessa medição.

No preview 0.3.3, o Tauri inicia o executável AppKit assinado do próprio bundle, apenas para mídia resolvida pelo ID do catálogo. O subprocesso gerenciado sinaliza o primeiro quadro, aceita pausa, retomada e encerramento pelo canal de entrada padrão e termina quando o canal fecha. O Tauri mantém a sessão anterior até a nova confirmar inicialização. O mesmo executável gera miniaturas JPEG de arquivos gerenciados. Os adaptadores Win32 e X11 permanecem pendentes.

O preview 0.5.0 usa a taxa do AVQueuePlayer para MP4 e o relógio do GIF para velocidade. A superfície AppKit posiciona a camada dentro da janela. Core Image ajusta a composição AVFoundation para MP4 e os quadros decodificados para GIF. O WebView usa CSS para estimar o enquadramento e a cor, cujos resultados podem variar com o tamanho da prévia e o gerenciamento de cor.

No preview 0.6.0, cada sessão Tauri aponta para um monitor ou para todos. O auxiliar AppKit cria uma superfície por tela conectada usando as coordenadas lógicas do NSScreen e atualiza a topologia em notificações do sistema. O supervisor Rust tenta reiniciar uma sessão uma vez, levando a intenção de pausa manual. A remoção explícita retira a sessão antes do encerramento do processo. No macOS, bateria vem do IOKit e a tela cheia é inferida da geometria do WindowServer. O perfil preserva o caminho direto do AVFoundation quando a taxa da mídia cabe no teto. Quando é necessário computar outra cadência, a resolução de composição também pode ser reduzida. A instalação de login usa tauri-plugin-autostart 2.7.0, licença MIT ou Apache-2.0, com LaunchAgent no macOS e implementação do plugin nos demais sistemas.
