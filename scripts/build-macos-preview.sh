#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
version=0.7.0
if [[ $# -ne 1 ]]; then
  printf 'Uso: %s x86_64|arm64\n' "$0" >&2
  exit 2
fi

target_arch=$1
case "$target_arch" in
  x86_64) suffix=Intel ;;
  arm64) suffix=Apple-Silicon ;;
  *)
    printf 'Arquitetura inválida: %s\n' "$target_arch" >&2
    exit 2
    ;;
esac
output="$PWD/.build/Kliqo-Motion-Preview-macOS-$suffix.zip"
mkdir -p .build
staging=$(mktemp -d "$PWD/.build/preview.XXXXXXXX")
trap 'rm -rf "$staging"' EXIT
folder="$staging/Kliqo Motion Preview"
app="$folder/Kliqo Motion Preview.app/Contents"
executable="$app/MacOS/kliqo-motion-preview"
mkdir -p "$app/MacOS" "$app/Resources" "$app/Helpers"
case "$target_arch" in
  x86_64) rust_target=x86_64-apple-darwin ;;
  arm64) rust_target=aarch64-apple-darwin ;;
esac
cargo build --locked --manifest-path src-tauri/Cargo.toml -p kliqo-library --release --target "$rust_target"
tauri_target=()
tauri_output="src-tauri/target/debug"
if [[ $(uname -m) != "$target_arch" ]]; then
  tauri_target=(--target "$rust_target")
  tauri_output="src-tauri/target/$rust_target/debug"
fi
npm run tauri build -- --debug --bundles app --no-sign \
  --config '{"bundle":{"active":true}}' ${tauri_target[@]+"${tauri_target[@]}"} -- --locked
tauri_app="$folder/Kliqo Motion.app"
ditto "$tauri_output/bundle/macos/Kliqo Motion.app" "$tauri_app"

helper="$app/Helpers/kliqo-library"
cp "src-tauri/target/$rust_target/release/kliqo-library" "$helper"
codesign --force --sign - "$helper"

swiftc -target "$target_arch-apple-macosx15.0" prototypes/macos/*.swift -o "$executable"
if [[ $(lipo "$executable" -archs) != "$target_arch" ]]; then
  printf 'O executável não corresponde à arquitetura %s.\n' "$target_arch" >&2
  exit 1
fi
mkdir -p "$tauri_app/Contents/Resources"
cp "$executable" "$tauri_app/Contents/Resources/kliqo-native"
codesign --force --sign - "$tauri_app/Contents/Resources/kliqo-native"
ffmpeg -v error -f lavfi -i 'testsrc2=duration=4:size=640x360:rate=30' \
  -f lavfi -i 'sine=frequency=440:duration=4' -c:v libx264 -pix_fmt yuv420p \
  -c:a aac "$app/Resources/Amostra.mp4"
ffmpeg -v error -f lavfi -i 'testsrc2=duration=4:size=160x90:rate=12' \
  "$folder/Amostra.gif"
cp "$folder/Amostra.gif" "$app/Resources/Amostra.mp4" "$tauri_app/Contents/Resources/"
codesign --force --sign - "$tauri_app"
codesign --verify --deep --strict "$tauri_app"
cat > "$app/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleName</key><string>Kliqo Motion Preview</string>
<key>CFBundleIdentifier</key><string>com.kliqo.motion.preview</string>
<key>CFBundleExecutable</key><string>kliqo-motion-preview</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>$version</string>
<key>CFBundleVersion</key><string>$version</string>
<key>LSMinimumSystemVersion</key><string>15.0</string>
</dict></plist>
PLIST
plutil -lint "$app/Info.plist"
codesign --force --sign - "$folder/Kliqo Motion Preview.app"
codesign --verify --deep --strict "$folder/Kliqo Motion Preview.app"
if [[ $(uname -m) == "$target_arch" ]]; then
  test_library="$staging/test-library"
  "$helper" import "$test_library" "$app/Resources/Amostra.mp4" > /dev/null
  "$helper" import "$test_library" "$folder/Amostra.gif" > /dev/null
  catalog=$("$helper" list "$test_library")
  [[ $catalog == *'"format":"mp4"'* && $catalog == *'"format":"gif"'* ]]
  "$executable" smoke "$app/Resources/Amostra.mp4" 1000 2500
  "$executable" smoke "$folder/Amostra.gif" 1050 2475
else
  printf 'Build cruzado para %s. Testes de reprodução pendentes nessa arquitetura.\n' "$target_arch"
fi
ditto -c -k --keepParent "$folder" "$staging/preview.zip"
unzip -tq "$staging/preview.zip"
mv -f "$staging/preview.zip" "$output"
printf '%s\n' "$output"
