#!/bin/zsh
set -eu
umask 077
cd "$(dirname "$0")/.."
out="${1:?Supply a private destination directory}"
html="${2:-dist/index.html}"
folder="$out/Wayfare.app/Contents"
mkdir -p "$folder/MacOS" "$folder/Resources"
cp macos/Info.plist "$folder/"
cp macos/Wayfare.icns "$folder/Resources/"
cp "$html" "$folder/Resources/index.html"
if [[ -n "${3:-}" ]]; then cp "$3" "$folder/Resources/AirDrop-install.json"; fi
cp CREDITS.md "$folder/Resources/"
cp -R licenses "$folder/Resources/"
sdk=/Library/Developer/CommandLineTools/SDKs/MacOSX26.5.sdk
[[ -d "$sdk" ]] || sdk="$(xcrun --show-sdk-path)"
swiftc -sdk "$sdk" -target arm64-apple-macosx14.0 -O apple/*.swift macos/Wayfare.swift -o "$folder/MacOS/Wayfare"
plutil -lint "$folder/Info.plist"
codesign --force --sign - "$out/Wayfare.app"
codesign --verify --strict --deep "$out/Wayfare.app"
