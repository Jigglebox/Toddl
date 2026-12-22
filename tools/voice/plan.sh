#!/usr/bin/env bash
# Reads what to render (the workflow's manual inputs, else tools/voice/redo.txt)
# and hands it to the workflow as step outputs: lang, only, dir.
set -euo pipefail
LANG_CODE="${IN_LANG:-}"
ONLY="${IN_ONLY:-}"
if [ -z "$LANG_CODE$ONLY" ]; then
  LINE="$(grep -v '^#' tools/voice/redo.txt | grep -m1 . || true)"
  LANG_CODE="$(printf '%s' "${LINE%%:*}" | xargs)"
  ONLY="$(printf '%s' "${LINE#*:}" | xargs)"
fi
LANG_CODE="${LANG_CODE:-en}"
[ "$LANG_CODE" = en ] && DIR=www/audio/words || DIR="packs/$LANG_CODE"
{
  echo "lang=$LANG_CODE"
  echo "only=$ONLY"
  echo "dir=$DIR"
} >> "$GITHUB_OUTPUT"
echo "render: $LANG_CODE / ${ONLY:-nothing} -> $DIR"
