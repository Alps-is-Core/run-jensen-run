#!/bin/sh
# Bundles js/ + three.js into one minified file (game.min.js) and stamps index.html so
# browsers fetch the new build. Run after any change in js/: npm install (once), npm run build
set -e
cd "$(dirname "$0")/.."
npx esbuild js/main.js --bundle --minify --format=esm --target=es2022 \
  --alias:three=./node_modules/three/build/three.module.js --legal-comments=none --outfile=game.min.js
v=$(date +%s)
sed -i '' -E "s/(game\.min\.js|style\.css)\?v=[0-9]+/\1?v=$v/g" index.html
gzip -c game.min.js | wc -c | awk '{printf "game.min.js: %d KB gzipped\n", $1/1024}'
