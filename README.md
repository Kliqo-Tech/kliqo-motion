# Kliqo Motion

Aplicação desktop offline para importar, editar e aplicar wallpapers animados. O app Tauri usa um motor AppKit empacotado para reprodução no desktop do macOS.

## Desenvolvimento

Instale Node da versão de `.nvmrc`, Rust via rustup e os pré-requisitos nativos do Tauri. No macOS, use as Command Line Tools. No Windows, são necessários MSVC e WebView2. No Ubuntu, instale `libwebkit2gtk-4.1-dev`, `libayatana-appindicator3-dev` e `librsvg2-dev`. [Pré-requisitos do Tauri](https://v2.tauri.app/start/prerequisites/)

```sh
npm ci
npm run tauri dev
```

```sh
npm run lint
npm run typecheck
npm test
npm run build
cargo fmt --manifest-path src-tauri/Cargo.toml --check
cargo clippy --locked --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
cargo test --locked --manifest-path src-tauri/Cargo.toml
npm run tauri build -- --debug --no-bundle -- --locked
```

## Preview macOS

Extraia `.build/Kliqo-Motion-Preview-macOS-Intel.zip` e abra o app desejado pelo Finder.

- **Kliqo Motion.app** abre a biblioteca Tauri. Use **Importar MP4 ou GIF**, a busca por nome e **Favoritos**. Cada cartão oferece **Aplicar** e os ícones de favorito, editar loop, renomear e excluir. No macOS Intel, **Aplicar** inicia o papel de parede pelo próprio Tauri. Use a barra inferior para pausar, retomar ou remover. Use **Configurações** para ajustar o enquadramento padrão e a ordem da biblioteca, e **Sobre** para ver versão, privacidade, sistema e contato. No editor, clique em uma miniatura da linha do tempo para ir àquele ponto, ajuste A e B em milissegundos, use **Testar loop sem áudio** para MP4 ou GIF e escolha **Enquadramento** para ver o efeito na prévia e clique em **Salvar edição** ou **Salvar e aplicar**. A opção **Usar padrão** segue Configurações. Abra **Velocidade e imagem** para ajustar velocidade, zoom, posição, brilho, contraste e saturação. **Restaurar ajustes** repõe esses controles sem mudar o loop e o enquadramento.
- **Kliqo Motion Preview.app** abre a PoC nativa. Escolha um item na biblioteca e use **Prévia em janela** ou **Aplicar no desktop**. Ao selecionar o item, o app carrega o intervalo e o enquadramento salvos no Tauri. Reabra o app nativo se ele estava aberto durante a edição.

No topo da **Biblioteca** ou do **Editor**, use **Monitor** para escolher uma tela ou **Todas as telas** antes de aplicar. Para usar uma mídia diferente em cada tela, abra **Monitores**, clique na tela no mapa e escolha a mídia; ali também é possível remover só aquela tela ou usar o mesmo wallpaper em todas. As escolhas ainda não são restauradas ao reabrir o app. Em **Desempenho e pausa**, escolha o perfil e as condições de pausa para a próxima aplicação. Em **Inicialização e janela**, é possível abrir o app com a sessão do usuário e manter a reprodução ao fechar a janela. Ative **Minimizar para a bandeja ao fechar a janela** para manter o wallpaper ativo. No macOS, clique no ícone da barra de menus para reabrir a janela ou use o botão direito e selecione **Sair do Kliqo Motion** para encerrar o app e remover os wallpapers ativos.

Os dois apps compartilham o catálogo. Se a biblioteca Tauri já estiver aberta quando você fizer uma alteração no app nativo, clique em **Atualizar**. Reimporte o original para recuperar uma cópia ausente. A exclusão pede confirmação e preserva o arquivo original.

Os dados ficam no diretório local de suporte do app. A amostra de MP4 vem embutida e o GIF de exemplo vem na pasta extraída para testar a importação.

Para gerar o preview Intel, execute `bash scripts/build-macos-intel-preview.sh` com Swift, Rust, Node/npm e FFmpeg instalados, após executar `npm ci`. O ZIP inclui o auxiliar Rust e SQLite. FFmpeg é usado para gerar as amostras durante o build.

## PoC no macOS

Gere uma amostra local de 4 s com vídeo H.264 e áudio AAC. A PoC reproduz apenas a trilha de vídeo.

```sh
mkdir -p .build
ffmpeg -v error -f lavfi -i 'testsrc2=duration=4:size=640x360:rate=30' \
  -f lavfi -i 'sine=frequency=440:duration=4' -c:v libx264 -pix_fmt yuv420p \
  -c:a aac .build/amostra.mp4
swiftc prototypes/macos/*.swift -o .build/macos-poc
.build/macos-poc smoke .build/amostra.mp4 1000 2500
.build/macos-poc desktop-smoke .build/amostra.mp4 1000 2500
.build/macos-poc preview .build/amostra.mp4 1000 2500
.build/macos-poc desktop .build/amostra.mp4 1000 2500
```

O modo `preview` sem caminho abre os controles. O modo `desktop` sem caminho abre um seletor MP4 e usa o primeiro segundo do vídeo. Use uma sessão gráfica para observar o modo `desktop`. Encerre o protótipo com Ctrl+C no terminal para remover a janela. Na PoC, use uma única tela.

Para repetir o teste isolado da libmpv, execute `python3 prototypes/mpv/smoke.py /caminho/da/libmpv .build/amostra.mp4` com a biblioteca e suas dependências no caminho do carregador do sistema. A matriz documenta a configuração usada com IINA.

[Acompanhar o roadmap](docs/ROADMAP.md) · [Consultar a matriz de testes](docs/TEST_MATRIX.md) · [Ler o escopo](docs/ESCOPO_DESENVOLVIMENTO.md)

### Ensaio gráfico no macOS Intel

1. Abra o preview e clique em **Aplicar no desktop**. No Finder, mostre o desktop e abra um ícone enquanto a animação estiver ativa.
2. Se houver outro desktop no Mission Control, alterne entre os dois e confira se o wallpaper continua atrás dos ícones.
3. Com o wallpaper tocando, use **Repousar** no menu Apple e desperte o Mac. Confirme que o movimento voltou. Repita depois de clicar em **Pausar** e confira que ele continua pausado.
4. Clique em **Remover reprodução** e confira o retorno do fundo configurado.

### Medição local de desempenho

Gere uma amostra H.264 1080p/30 FPS com áudio e execute o binário da PoC com o modo `benchmark` em sessão gráfica.

```sh
mkdir -p .build
ffmpeg -v error -f lavfi -i 'testsrc2=duration=10:size=1920x1080:rate=30' \
  -f lavfi -i 'sine=frequency=440:duration=10' -c:v libx264 -preset fast \
  -pix_fmt yuv420p -c:a aac .build/benchmark-1080p30.mp4
swiftc prototypes/macos/*.swift -o .build/macos-poc
KLIQO_BENCHMARK_SECONDS=600 caffeinate -di .build/macos-poc benchmark .build/benchmark-1080p30.mp4 1000 9000
```

O comando mede o tempo até a primeira imagem, CPU do processo e pico de RSS. Usa 5 segundos de aquecimento e mede 10 segundos de pausa após a reprodução. O `caffeinate` evita o repouso por inatividade durante a coleta. Para um ensaio rápido, defina `KLIQO_BENCHMARK_SECONDS=30`.
