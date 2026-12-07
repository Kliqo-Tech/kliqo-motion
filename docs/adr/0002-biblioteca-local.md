# ADR 0002 — Biblioteca local

O pacote Rust `src-tauri/library` mantém SQLite, valida arquivos locais com mp4parse e gif e calcula SHA-256 durante a cópia. O preview AppKit chama o executável auxiliar assinado por caminho fixo no bundle, com argumentos estruturados e resposta JSON, sem shell. O núcleo é portátil e pode ser chamado diretamente pelo Tauri em uma próxima entrega.

A migração inicial usa tabelas separadas de mídia e catálogo. O banco armazena o identificador de conteúdo e o formato, dos quais deriva o nome da cópia gerenciada. O arquivo temporário é sincronizado e publicado no mesmo diretório durante uma transação SQLite de escrita. Em caso de queda entre a publicação do arquivo e o commit, uma nova importação do mesmo conteúdo recupera a entrada. A limpeza geral de órfãos permanece pendente. A reimportação restaura cópias ausentes e mantém o nome original do item já cadastrado.

Dependências diretas incluídas por necessidade de armazenamento e validação: rusqlite com SQLite embutido, mp4parse (MPL-2.0), gif (MIT ou Apache-2.0), tempfile (MIT ou Apache-2.0), sha2 (MIT ou Apache-2.0), serde e serde_json. A revisão de redistribuição fica para a Fase 5.

A migração 002 adiciona a preferência de favorito ao item do catálogo. A busca do preview filtra a lista por nome em memória, sem executar uma nova consulta a cada tecla. O AppKit gera miniaturas pequenas sob demanda com AVFoundation e ImageIO e mantém cache em memória, sem alterar os arquivos nem persistir imagens nesta etapa.

A migração 003 preserva os IDs existentes e impede reutilização de IDs removidos em novas importações. A remoção registra o hash da mídia sem referências em uma fila SQLite na mesma transação que exclui o item. A limpeza adquire o lock de escrita, verifica se houve reimportação e remove apenas a cópia gerenciada. Arquivos ausentes contam como limpos. Bloqueios de I/O mantêm a pendência para nova tentativa.

O Tauri usa o mesmo diretório de dados por identificador `com.kliqo.motion` do preview AppKit no macOS. Comandos IPC rodam operações de I/O fora da fila de interface e recebem apenas IDs e valores do catálogo. A escolha do arquivo de importação acontece no Rust com o plugin de diálogo, sem conceder ao JavaScript acesso ao caminho original. As miniaturas Tauri são renderizadas sob demanda no WebView e leem apenas arquivos MP4/GIF do diretório gerenciado. O CSP no Linux bloqueia fontes de vídeo de arquivos enquanto a restrição desse caminho é validada. A dependência direta do plugin de diálogo é fixada e usa licença MIT ou Apache-2.0.

A migração 004 registra início e fim por item do catálogo em `wallpaper_settings`, com deleção em cascata. O Rust verifica o intervalo contra a duração cadastrada. O WebView usa os valores do rascunho apenas na prévia de MP4, sem áudio. O AppKit recebe o intervalo persistido ao selecionar a mídia. A precisão da prévia depende dos timestamps e do WebView.

Para a prévia de GIF, um comando IPC recebe apenas o ID do catálogo e o Rust lê a cópia gerenciada. O decoder GIF existente usa `gif-dispose` 6.0.0 (MIT ou Apache-2.0) para composição e descarte de quadros. A resposta binária tem resolução adaptativa, dimensão máxima de 240 px e limite de 32 MiB. O canvas usa o relógio do WebView e o intervalo do rascunho para escolher o quadro pelo tempo, sem modificar armazenamento ou mídia.

A migração 005 adiciona o enquadramento à edição por mídia. Catálogos anteriores herdam o padrão do aplicativo. O Tauri grava loop e modo na mesma transação. O backend resolve a preferência por mídia antes de iniciar o motor. A PoC separada usa Preencher como padrão próprio.

A migração 006 registra os ajustes de reprodução, posição e imagem no SQLite como uma estrutura JSON validada pelo Rust, na mesma transação do loop e do enquadramento. Catálogos anteriores mantêm velocidade e cores originais, zoom de 100% e posição central. O motor nativo recebe a estrutura persistida pelo argumento fixo do auxiliar.
