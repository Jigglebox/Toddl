#!/usr/bin/env bash
# Rebuild www/vendor/toddl-3d.js (three.js + cannon-es, tree-shaken
# and minified) for the 3D Blocks game. Run after changing entry.js
# or bumping a version below.
set -euo pipefail
cd "$(dirname "$0")"
TMP="$(mktemp -d)"
cp entry.js "$TMP/"
cd "$TMP"
npm init -y >/dev/null
npm i -q three@0.187.0 cannon-es@0.20.0 esbuild@0.25 >/dev/null
npx esbuild entry.js --bundle --minify --format=esm --target=es2019 \
  --legal-comments=none --outfile="$OLDPWD/../../www/vendor/toddl-3d.js"
rm -rf "$TMP"
