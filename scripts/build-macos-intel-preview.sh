#!/usr/bin/env bash
set -euo pipefail

exec bash "$(dirname "$0")/build-macos-preview.sh" x86_64
