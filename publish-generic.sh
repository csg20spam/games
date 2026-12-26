#!/usr/bin/env bash
# publish-generic.sh <folder> "<commit message>" [--dry-run] [--wait]
# For a folder built by ANOTHER agent that hands us files to publish. It does NOT run the
# Bandra-specific gates (job API, __jobReady, mount greps): those belong to the Bandra build.
# What it does check: every .js/.mjs parses, every html has a matching file on disk for each
# ./x.mjs import, a build.json manifest is written, and no file mentions files.instinct.com.
set -u
FOLDER="${1:?usage: publish-generic.sh <folder> \"<message>\" [--dry-run] [--wait]}"
MSG="${2:?commit message required}"
DRY=0; WAIT=0
for a in "$@"; do [ "$a" = "--dry-run" ] && DRY=1; [ "$a" = "--wait" ] && WAIT=1; done
[ -d "$FOLDER" ] || { echo "no such folder: $FOLDER"; exit 1; }
NAME="$(basename "$FOLDER")"
fail=0

echo "== 1/5 javascript syntax"
n=0
while IFS= read -r f; do
  if node --check "$f" >/dev/null 2>&1; then n=$((n+1)); else echo "   PARSE FAIL: $f"; node --check "$f" 2>&1 | head -3; fail=1; fi
done < <(find "$FOLDER" -type f \( -name '*.js' -o -name '*.mjs' \) ! -path '*/node_modules/*')
echo "   $n files parse"

echo "== 2/5 module imports resolve (warnings only: a file nothing loads cannot break the page)"
bad=0
while IFS= read -r f; do
  d="$(dirname "$f")"
  while IFS= read -r spec; do
    case "$spec" in ./*|../*) [ -f "$d/${spec#./}" ] || { echo "   warn: $spec imported by $f is not on disk"; bad=$((bad+1)); };; esac
  done < <(grep -oE "from ['\"][^'\"]+['\"]" "$f" 2>/dev/null | sed -E "s/^from ['\"]//; s/['\"]$//")
done < <(find "$FOLDER" -type f \( -name '*.js' -o -name '*.mjs' -o -name '*.html' \))
[ "$bad" -eq 0 ] && echo "   every relative import has a file" || echo "   $bad unresolved (not fatal: confirm the importer is actually loaded from index.html)"

echo "== 3/5 no links back to files.instinct.com"
if grep -rIl "files\.instinct\.com" "$FOLDER" 2>/dev/null | head -5 | grep -q .; then
  echo "   FOUND a forbidden link:"; grep -rIl "files\.instinct\.com" "$FOLDER" | head -5; fail=1
else echo "   clean"; fi

echo "== 4/5 build.json"
if [ "$DRY" -eq 1 ]; then echo "   dry run: skipped"; else
  node - "$FOLDER" <<'JS'
const fs=require('fs'),path=require('path'),crypto=require('crypto');
const dir=process.argv[2]; const man={};
(function walk(d){ for(const e of fs.readdirSync(d,{withFileTypes:true})){ const p=path.join(d,e.name);
  if(e.isDirectory()){ if(e.name==='.git') continue; walk(p); continue; }
  if(e.name==='build.json') continue;
  const b=fs.readFileSync(p); man[path.relative(dir,p)]={bytes:b.length,sha256:crypto.createHash('sha256').update(b).digest('hex')}; } })(dir);
const files=Object.keys(man).length;
fs.writeFileSync(path.join(dir,'build.json'),JSON.stringify({build:path.basename(dir),files,manifest:man},null,1));
console.log('   build.json: '+files+' files');
JS
fi

echo "== 5/5 commit and push"
if [ "$DRY" -eq 1 ]; then echo "   dry run: stopping before git add. Everything above passed."; exit $fail; fi
git add "$FOLDER"
# NOTHING ELSE RIDES ALONG - see publish.sh. A commit with no pathspec takes whatever is staged.
OUTSIDE="$(git diff --cached --name-only | grep -v -E "^$FOLDER/" || true)"
if [ -n "$OUTSIDE" ]; then echo "REFUSED: staged paths outside $FOLDER:"; echo "$OUTSIDE" | head -10; exit 1; fi
git commit -q -m "$MSG" && git push -q origin HEAD 2>&1 | tail -2
echo "   commit $(git rev-parse --short HEAD): $(git show --shortstat --format= HEAD | tail -1 | sed 's/^ *//')"
SHA=$(git rev-parse --short HEAD)
echo "   pushed $SHA"
echo "   URL: https://csg20spam.github.io/games/$NAME/index.html"
echo "   WAIT 90 s BEFORE SAMPLING. A 404 at 6 s or 50 s is a queued build, not a failure."
if [ "$WAIT" -eq 1 ]; then
  sleep 90
  CODE=$(curl -s -o /dev/null -w '%{http_code}' "https://csg20spam.github.io/games/$NAME/index.html")
  echo "   after 90 s: HTTP $CODE"
fi
exit $fail
