#!/bin/sh
# Saves the outside files the test server hands out (needs registry.npmjs.org, fonts.googleapis.com, fonts.gstatic.com).
# Usage: sh get-ext.sh /some/folder ; then export EXT_DIR=/some/folder
set -e
here=$(cd "$(dirname "$0")" && pwd); mkdir -p "$1/fonts"
cp "$here/node_modules/chart.js/dist/chart.umd.js" "$1/"
curl -sS -A "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36" -o "$1/fonts.css" \
  "https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600;700&family=IBM+Plex+Serif:ital,wght@1,400;1,500&display=swap"
cd "$1/fonts" && grep -oE 'https://fonts.gstatic[^)]+' ../fonts.css | sort -u | xargs -n1 curl -sSO
