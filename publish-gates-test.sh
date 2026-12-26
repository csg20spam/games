#!/bin/sh
# publish-gates-test.sh - proves each gate in publish.sh refuses the case it exists for.
#
# Every case runs publish.sh --dry-run on a throwaway copy in /tmp, so nothing is committed and no
# published folder is touched. A gate that cannot be shown to refuse is not a gate; this script is
# how each one is shown. Run from the repo root: ./publish-gates-test.sh
set -u
REPO=$(pwd)
BASE=bandra-next12ap176
PUB="$REPO/publish.sh"
pass=0; fail=0
setup() {
  d="$1"; rm -rf "$d"; mkdir -p "$d"; cd "$d" || exit 1
  cp "$REPO"/prepare-index.mjs "$REPO"/check-job-api.mjs "$REPO"/make-build-json.mjs \
     "$REPO"/check-fare-board.mjs "$REPO"/check-matrix.mjs "$REPO"/verify-build-json.mjs . 2>/dev/null
  cp -r "$REPO/$BASE" . || exit 1
  git init -q . ; git add -A ; git -c user.email=t@t -c user.name=t commit -qm base
  cd "$d" || exit 1
}
bootrec() { python3 - "$1" "$2" <<'PY'
import json,sys
p=sys.argv[1]+'/boot-check.json'; b=json.load(open(p)); b['folder']=sys.argv[2]; json.dump(b,open(p,'w'))
PY
}
expect() { # expect <name> <folder> <must contain>
  out=$(sh "$PUB" "$2" test --dry-run 2>&1)
  if printf '%s' "$out" | grep -q "$3"; then echo "PASS  $1"; pass=$((pass+1));
  else echo "FAIL  $1 (wanted: $3)"; printf '%s\n' "$out" | tail -4; fail=$((fail+1)); fi
}
allow() { # allow <name> <folder>
  out=$(sh "$PUB" "$2" test --dry-run 2>&1)
  if printf '%s' "$out" | grep -q "Everything above passed"; then echo "PASS  $1"; pass=$((pass+1));
  else echo "FAIL  $1 (expected the publish to be allowed)"; printf '%s\n' "$out" | tail -4; fail=$((fail+1)); fi
}
setup /tmp/pgt1
expect "boot record missing" "$BASE" "carries no boot-check.json"
printf '{"folder":"%s","commit":"x","at":"2026-12-26T16:40:00+05:30","consoleErrors":2,"consoleWarns":2,"drove":"drove a fare end to end"}' "$BASE" > "$BASE/boot-check.json"
expect "boot record with console errors" "$BASE" "logged 2 console error"
printf '{"folder":"%s","commit":"x","at":"2026-12-26T16:40:00+05:30","consoleErrors":0,"consoleWarns":2,"drove":"drove a fare end to end"}' "$BASE" > "$BASE/boot-check.json"
allow "a driven build passes" "$BASE"
# copied folder, only the version changed
cp -r "$BASE" bandra-next12ap179; sed -i 's/?v=176/?v=179/g' bandra-next12ap179/index.html; bootrec bandra-next12ap179 bandra-next12ap179
expect "folder copied, versions changed" bandra-next12ap179 "the folder was copied, not built"
# a previous build's page copied in byte for byte
cp -r "$BASE" bandra-next12ap183; bootrec bandra-next12ap183 bandra-next12ap183
expect "a previous build's page copied in" bandra-next12ap183 "byte-identical to bandra-next12ap176/index.html"
# a module edited, version untouched, page otherwise different
cp -r "$BASE" bandra-next12ap181; echo '<!-- not a byte copy -->' >> bandra-next12ap181/index.html; echo '// touched' >> bandra-next12ap181/game/shift.js; bootrec bandra-next12ap181 bandra-next12ap181
expect "module changed, version untouched" bandra-next12ap181 "modules changed but the version queries did not"
sed -i 's/?v=176/?v=181/g' bandra-next12ap181/index.html
allow "same change with the version bumped" bandra-next12ap181
# a module nothing imports, named only in a comment
cp -r "$BASE" bandra-next12ap182; sed -i 's/?v=176/?v=182/g' bandra-next12ap182/index.html; echo 'export const x = 1;' > bandra-next12ap182/game/dead.js
python3 - bandra-next12ap182 <<'PY'
import sys
p=sys.argv[1]+'/index.html'; s=open(p).read(); s=s.replace('<head>','<head>\n<!-- dead.js is mentioned here and nowhere else -->',1); open(p,'w').write(s)
PY
bootrec bandra-next12ap182 bandra-next12ap182
expect "module named only in a comment" bandra-next12ap182 "nothing imports: game/dead.js"
echo
echo "$pass passed, $fail failed"
[ "$fail" -eq 0 ]
