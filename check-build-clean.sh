#!/bin/sh
# check-build-clean.sh <build-folder> <previous-folder>
# Two checks that have each cost a stage-and-sweep cycle:
#  1. no scratch markers in anything served
#  2. if a served module changed, the index's version queries must have changed with it
set -e
F="$1"; P="$2"
[ -d "$F" ] || { echo "FAIL: $F not found" >&2; exit 1; }
echo "== 1 scratch markers"
HITS=$(grep -rn -E "ISOLATION TEST|\(scratch\)|scratch:|scratch\)|FIXME|XXX|DO NOT SHIP|do not ship" "$F" --include=*.js --include=*.mjs --include=*.html 2>/dev/null | grep -v "console.warn" || true)
if [ -n "$HITS" ]; then echo "$HITS" | head -20; echo "FAIL: scratch markers present" >&2; exit 1; fi
echo "   none"
if [ -n "$P" ] && [ -d "$P" ]; then
  echo "== 2 version queries vs changed modules"
  CHANGED=""
  for m in $(cd "$F" && ls game/*.js game/*.mjs *.mjs *.js 2>/dev/null); do
    if [ -f "$P/$m" ]; then cmp -s "$F/$m" "$P/$m" || CHANGED="$CHANGED $m"; else CHANGED="$CHANGED $m(new)"; fi
  done
  VF=$(grep -o "?v=[0-9]*" "$F/index.html" | sort -u | tr -d '\n')
  VP=$(grep -o "?v=[0-9]*" "$P/index.html" | sort -u | tr -d '\n')
  echo "   modules changed:$CHANGED"
  echo "   version $VP -> $VF"
  if [ -n "$CHANGED" ] && [ "$VF" = "$VP" ]; then
    echo "FAIL: modules changed but the version queries did not" >&2; exit 1
  fi
  echo "   ok"
fi
echo "PASS"
