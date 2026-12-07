# Design do Kliqo Motion

Ferramenta desktop de wallpapers animados, alinhada à família de apps Kliqo: tema escuro, neutros frios e destaque índigo. A mídia do usuário é o elemento principal.

Os tokens ficam em `:root` em `src/style.css` (`--base`, `--panel`, `--control`, `--well`, `--ink`, `--muted`, `--line`, `--accent`, `--accent-soft`, `--accent-surface`, `--danger`, `--success`).

- Navegação lateral: Biblioteca e Editor no topo, Configurações e Sobre na base, com estado do motor e versão. Abaixo de 720 px vira barra superior.
- Cartões: miniatura dominante com formato, duração, favorito e estado aplicado; prévia animada ao passar o mouse (desativada com redução de movimento); **Aplicar** como ação primária e demais ações em ícones com rótulo acessível.
- Monitores: mapa em escala das telas com o wallpaper de cada uma; selecionar a tela e clicar na mídia aplica.
- Wallpaper ativo: barra inferior com miniatura, estado, pausar e remover.
- Sobre: identidade e versão, privacidade, sistema, contato e licenças, no mesmo formato dos demais apps Kliqo.
- Fonte do sistema (offline), ícones SVG próprios em `src/icons.tsx`, sem dependências novas.
