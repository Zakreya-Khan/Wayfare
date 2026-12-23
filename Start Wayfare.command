#!/bin/zsh
cd "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null; then
  open dist/index.html
  exit
fi
echo 'Keep this window open while using the local server. Press Control-C to stop.'
exec node server.mjs --open
