#!/usr/bin/env bash
set -euo pipefail

changed_files=$(git diff --name-only --no-renames "$1...$2")
requires_update=false
has_update=false

while IFS= read -r path; do
  case "$path" in
    AGENTS.md) has_update=true ;;
    *.md) ;;
    src/*|src-tauri/*|tests/*|prototypes/*|scripts/*|.github/*|package*.json|tsconfig*.json|*.toml|.nvmrc|.gitignore|index.html|*.config.*)
      requires_update=true ;;
  esac
done <<< "$changed_files"

if [[ "$requires_update" == true && "$has_update" == false ]]; then
  echo '::error::Atualize o AGENTS.md com o estado, verificações e próximos passos.'
  exit 1
fi
