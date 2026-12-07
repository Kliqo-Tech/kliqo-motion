# Protótipo nativo no macOS

Comandos de teste do protótipo AppKit/AVFoundation, usados na validação da Fase 1. Para instalar e usar o app, veja o [README](../README.md).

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
