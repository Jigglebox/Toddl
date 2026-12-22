#!/usr/bin/env bash
# Reads what to render (the workflow's manual inputs, else tools/voice/redo.txt)
# and hands it to the workflow as step outputs: lang, only, dir, takes.
set -euo pipefail
LANG_CODE="${IN_LANG:-}"
ONLY="${IN_ONLY:-}"
if [ -z "$LANG_CODE$ONLY" ]; then
  LINE="$(grep -v '^#' tools/voice/redo.txt | grep -v '^collect:' | grep -m1 . || true)"
  LANG_CODE="$(printf '%s' "${LINE%%:*}" | xargs)"
  ONLY="$(printf '%s' "${LINE#*:}" | xargs)"
fi
# optional second line "collect: <run id>": also commit the clips an earlier
# run rendered but never committed (a batch timed out or was cancelled)
COLLECT="$(grep -m1 '^collect:' tools/voice/redo.txt | cut -d: -f2 | xargs || true)"
LANG_CODE="${LANG_CODE:-en}"
[ "$LANG_CODE" = en ] && DIR=www/audio/words || DIR="packs/$LANG_CODE"
# a redo of a few stubborn clips gets twice the takes to choose from
[ "$ONLY" = all ] && TAKES=6 || TAKES=12
{
  echo "lang=$LANG_CODE"
  echo "only=$ONLY"
  echo "dir=$DIR"
  echo "takes=$TAKES"
  echo "collect=$COLLECT"
} >> "$GITHUB_OUTPUT"
echo "render: $LANG_CODE / ${ONLY:-nothing} -> $DIR"
