#!/bin/sh
# publish.sh <build-folder> "<commit message>" [--dry-run]
#
# ONE COMMAND, AND IT REFUSES TO COMMIT IF ANYTHING IS WRONG. Written after a build went out
# whose patch script had failed an assertion: a step that can fail silently is a step that
# has not run, so every check here aborts the publish instead of printing and carrying on.
#
#   set -e            any failing command stops the script
#   prepare-index     inserts the walls/boards/props mounts and FAILS if one is still missing
#   mount grep        the mounts are checked in the final text, not in the script's intent
#   node --check      every .js and .mjs in the folder must parse
#   --dry-run         everything above, then stop before git add
#   --staged          publish the folder without moving games/bandra/, for a build that is
#                     going to Pages to be driven or reviewed before anything links to it
set -e

FOLDER="$1"
MSG="$2"
DRY="$3"

if [ -z "$FOLDER" ] || [ -z "$MSG" ]; then
  echo "usage: ./publish.sh <build-folder> \"<commit message>\" [--dry-run]" >&2
  exit 2
fi
if [ ! -f "$FOLDER/index.html" ]; then
  echo "FAIL: $FOLDER/index.html not found" >&2
  exit 1
fi

echo "== 1/4 prepare-index"
node prepare-index.mjs "$FOLDER"

echo "== 1b/4 this folder is not a byte copy of the previous build"
# 12al WAS AN EMPTY DUPLICATE AND IT GOT PUBLISHED. A patch script asserted out before writing, so
# the folder was a copy of 12ak, and the publish ran on the next line of the same shell command and
# shipped it. An assertion that stops a write must stop the publish too, structurally, so the build
# step now refuses a folder that differs from the newest previous build by nothing at all.
PREV=$(ls -dt bandra-next* 2>/dev/null | grep -v "^$FOLDER$" | head -1)
if [ -n "$PREV" ] && [ -d "$PREV" ]; then
  if diff -rq "$PREV" "$FOLDER" >/dev/null 2>&1; then
    echo "FAIL: $FOLDER is byte-identical to $PREV - nothing was patched, so nothing is published" >&2
    exit 1
  fi
  echo "   differs from $PREV"
fi

echo "== 2/4 mounts present in the final text"
for m in mountWallGrime mountBoards mountProps; do
  n=$(grep -c "$m" "$FOLDER/index.html" || true)
  if [ "$n" -lt 1 ]; then echo "FAIL: $m missing from $FOLDER/index.html" >&2; exit 1; fi
  echo "   $m x$n"
done

echo "== 2b/4 no code reaches through a global before it is assigned"
# THE 12aa BUG, AS A GATE. patienceFor() read window.__job.patienceFor while window.__job was
# only assigned 96 lines below its first call; the TypeError was caught and printed as one
# warn line, so the build passed every check we had and shipped with no errand in it.
if grep -n 'window\.__job\.' "$FOLDER/index.html"; then
  echo "FAIL: index.html reads window.__job as a property - use the local 'job'" >&2
  exit 1
fi
if [ "$(grep -c 'window.__jobReady = true' "$FOLDER/index.html")" -lt 1 ]; then
  echo "FAIL: index.html never sets window.__jobReady - the job layer cannot be probed" >&2
  exit 1
fi
echo "   window.__job. absent, __jobReady declared"

echo "== 2c/4 the job object has every method index.html calls"
node check-job-api.mjs "$FOLDER"

# ---- import resolution: every relative import in the folder must point at a file that exists.
# A missing module does not degrade the build, it deletes it: job.js importing an absent
# astar-route.mjs left the page with no job object at all, and no string check inside a file
# could see it. Comment-only specifiers are ignored because they are examples, not edges.
python3 - "$FOLDER" <<'PYIMPORTS' || exit 1
import os, re, sys
root = sys.argv[1]
bad = []
for dirpath, dirs, files in os.walk(root):
    if '.git' in dirpath: continue
    for f in files:
        if not f.endswith(('.js', '.mjs')): continue
        p = os.path.join(dirpath, f)
        src = open(p, encoding='utf-8', errors='replace').read()
        # strip block comments and line comments so an example import is not read as an edge
        src = re.sub(r'/\*.*?\*/', '', src, flags=re.S)
        src = re.sub(r'^\s*//.*$', '', src, flags=re.M)
        for spec in re.findall(r"(?:from|import)\s*\(?\s*['\"](\.[^'\"]+)['\"]", src):
            tgt = os.path.normpath(os.path.join(dirpath, spec))
            if not os.path.exists(tgt):
                bad.append((os.path.relpath(p, root), spec))
if bad:
    for p, spec in bad:
        print('FAIL: %s imports %s which is not in the folder' % (p, spec), file=sys.stderr)
    sys.exit(1)
print('== 2c import resolution: every relative import resolves inside the folder')
PYIMPORTS

echo "== 3/4 syntax"
# node --check on a .js file that uses import/export parses it as CommonJS and can return 0
# on a file with a syntax error. Copying each .js to a .mjs first makes node parse it as a
# module, which is how the browser will parse it. Found by feeding it a deliberately broken
# job.js and watching it pass.
for f in $(find "$FOLDER" -type f \( -name '*.js' -o -name '*.mjs' \) | sort); do
  tmp="/tmp/pubcheck-$$.mjs"
  cp "$f" "$tmp"
  node --check "$tmp" || { rm -f "$tmp"; echo "FAIL: $f does not parse" >&2; exit 1; }
  rm -f "$tmp"
done
echo "   $(find "$FOLDER" -type f \( -name '*.js' -o -name '*.mjs' \) | wc -l) files parse"

echo "== 3b/4 the inline module script in index.html parses"
# node --check covers every .js and .mjs in the folder and NONE of index.html's own module
# script, which is where most of the game layer lives. A patch that removed a hint block left
# a stray ", 12000);" behind and every gate passed. Extract and parse it.
python3 - "$FOLDER" <<'PYEOF'
import re, sys, subprocess
folder = sys.argv[1]
s = open(folder + '/index.html').read()
blocks = re.findall(r'<script[^>]*type="module"[^>]*>(.*?)</script>', s, re.S)
if not blocks:
    print('FAIL: no module script found in index.html', file=sys.stderr); sys.exit(1)
open('/tmp/pubcheck-inline.mjs', 'w').write('\n'.join(blocks))
r = subprocess.run(['node', '--check', '/tmp/pubcheck-inline.mjs'], capture_output=True, text=True)
if r.returncode:
    print('FAIL: index.html inline module script does not parse\n' + r.stderr, file=sys.stderr); sys.exit(1)
print('   ' + str(len(blocks)) + ' module block(s), ' + str(sum(len(b) for b in blocks)) + ' chars, parse OK')
PYEOF

echo "== 3c/4 build.json manifest"
node make-build-json.mjs "$FOLDER"
# THE MANIFEST IS CHECKED THE MOMENT IT IS WRITTEN. 158 shipped a manifest recording 157's
# index.html: the two files are the same size and differ only in their ?v= queries, so every
# size check passed and one line of JSON was wrong. This hashes every file against it, and
# walks the other way so an unlisted file fails too.
node verify-build-json.mjs "$FOLDER" || { echo "FAIL: $FOLDER/build.json does not describe the folder it was written for" >&2; exit 1; }

echo "== 3d/4 every armed door is on the fare board"
# THE 142 DEFECT, AS A GATE. Five doors were armed in collect/doors-linking.js and absent from
# game/phase2.js's own DOORS table. They counted in the album's denominator and no fare could
# reach them, so five of twenty-one cards were uncollectable and the album could not be finished.
# Every gate above passed on that build. This one imports both tables and refuses the publish.
node check-fare-board.mjs "$FOLDER"

echo "== 3e/4 no synthetic save or daily record in the folder"
# A FRAME MUST NOT SHIP ITS FIXTURE. The shift card is the writer of bandra.daily.v3, so rendering
# a card from a synthetic fares array writes a synthetic record into whatever browser it ran in -
# and a fixture that ever reached the published folder would show a player a day he never played.
# This refuses a build carrying a JSON-shaped save: a quoted save key with a colon after it.
if grep -RIn --include=*.js --include=*.html --include=*.json --include=*.mjs \
     -E '"(startedAt|finishedAt|bestShift|bestFare|seen|stamps)"[[:space:]]*:' "$FOLDER" | grep -v '/\*' | grep -q .; then
  echo "   REFUSED: a JSON-shaped save record is in the folder:"
  grep -RIn --include=*.js --include=*.html --include=*.json --include=*.mjs \
     -E '"(startedAt|finishedAt|bestShift|bestFare|seen|stamps)"[[:space:]]*:' "$FOLDER" | head -5
  exit 1
fi
echo "   no save fixture found"

echo "== 3f/4 no module ships that nothing imports"
# TWO VERSIONS OF ONE MODULE IS A SECOND SOURCE, and 146 shipped r7 and r15 together: r15 was
# imported and r7 was left behind by an install-and-revert cycle, still advertised in the import
# map so the next reader could not tell which one was live. A module in the folder that no other
# file names is either dead weight or a missing import; either way it must not ship silently.
STALE=""
for f in $(cd "$FOLDER" && find . -type f \( -name '*.mjs' -o -name '*.js' \) | sed 's|^\./||' | sort); do
  base=$(basename "$f")
  hits=$(grep -rl --include=*.js --include=*.mjs --include=*.html -F "$base" "$FOLDER" | grep -v "$FOLDER/$f$" | wc -l)
  if [ "$hits" -eq 0 ]; then STALE="$STALE $f"; fi
done
if [ -n "$STALE" ]; then
  echo "   REFUSED: module(s) in the folder that nothing imports:$STALE"
  exit 1
fi
echo "   every module is named by another file"

echo "== 3h/4 the fare matrix holds together"
# A WRONG NUMBER IN THE MATRIX IS INVISIBLE ON SCREEN: a short CARRY against a clock set from it is a
# fare that cannot be finished, and nothing tells the player why. 148 was one step from shipping a row
# that named 21 destinations where the matrix has 17 venues. check-matrix.mjs is the test.
node check-matrix.mjs "$FOLDER" || { echo "   REFUSED: the fare matrix in $FOLDER does not hold together" >&2; exit 1; }

echo "== 3g/4 no shared page loses a share-preview tag"
# TWICE IN ONE DAY A LANE COMMITTED A STALE COPY OF A SHARED PAGE and silently reverted another
# lane's work: 0f9296d took the Gully Kicks card off the hub, and 291e866 took the Spot Ladder
# share-preview fix back to spot-landing.png at 1080x1350. A metadata tag that was in the
# committed page and is gone from yours is that fault, so this refuses it instead of shipping it.
KEYS="og:title og:description og:image og:image:width og:image:height twitter:card twitter:image"
LOST=""
for f in $(git diff --name-only HEAD -- '*.html' 2>/dev/null); do
  [ -f "$f" ] || continue
  for k in $KEYS; do
    if git show HEAD:"$f" 2>/dev/null | grep -q "$k" && ! grep -q "$k" "$f"; then LOST="$LOST $f($k)"; fi
  done
done
if [ -n "$LOST" ]; then
  echo "   REFUSED: a shared page drops a share-preview tag the committed one has:$LOST" >&2
  echo "   Rebase onto the committed version instead of overwriting it." >&2
  exit 1
fi
echo "   every share-preview tag the committed pages carry is still there"

echo "== 4/4 commit"
if [ "$DRY" = "--dry-run" ]; then
  echo "   dry run: stopping before git add. Everything above passed."
  exit 0
fi
# THE BANDRA ALIAS MOVES WITH THE BUILD IT NAMES, IN THE SAME COMMIT.
# games/bandra/ is the stable address the hub card points at, so it must never name a folder that
# is not live and must never lag behind one that is. Writing it here, in the same commit as the
# folder, means a half-uploaded build can never be what the alias opens: GitHub Pages deploys a
# commit as a unit, so the alias and the folder it names become live together or not at all.
case "$FOLDER" in
  bandra-next*)
    if [ "$DRY" = "--staged" ]; then
      echo "== 4b/4 staged push: the bandra alias is NOT moved, so nothing points at this build"
    else
    echo "== 4b/4 bandra alias -> $FOLDER"
    mkdir -p bandra
    cat > bandra/index.html <<ALIAS
<!doctype html><html lang="en"><head><meta charset="utf-8" />
<title>Bandra - the street run</title>
<meta http-equiv="refresh" content="0;url=../$FOLDER/" />
<link rel="canonical" href="https://csg20spam.github.io/games/$FOLDER/" />
<script>location.replace("../$FOLDER/"+location.search+location.hash);</script>
</head><body><p>Opening the newest Bandra build... <a href="../$FOLDER/">Continue</a></p></body></html>
ALIAS
    grep -q "$FOLDER" bandra/index.html || { echo "REFUSED: the alias was written without $FOLDER in it" >&2; exit 1; }
    git add bandra/index.html
    fi
    ;;
esac

git add "$FOLDER"

# NOTHING ELSE RIDES ALONG. 167's commit deleted bandra-next12ap159..166 and two repo scripts
# because a commit with no pathspec takes everything staged, and a push that removes 400 files
# reads exactly like a clean one. Everything staged must be inside the folder being published,
# or the alias this script wrote itself; anything else stops the publish before the commit.
OUTSIDE=$(git diff --cached --name-only | grep -v -E "^$FOLDER/|^bandra/index\.html$" || true)
if [ -n "$OUTSIDE" ]; then
  echo "REFUSED: staged paths outside $FOLDER - nothing is committed:" >&2
  echo "$OUTSIDE" | head -10 >&2
  exit 1
fi
git commit -m "$MSG"

# A STAGED PUSH MUST NOT MOVE THE ALIAS, AND SAYING SO IN THE FLAG IS NOT ENOUGH.
# The first --staged run moved games/bandra/ onto an unproven build because the skip used `break`
# inside a case, which does not skip the rest of the case body in this shell. So the check is made
# against the commit that was actually made, not against the flag's intent: if the alias file is in
# this commit and does not name the folder being published, the commit is undone before the push.
if git show --name-only --format= HEAD | grep -qx 'bandra/index.html'; then
  if ! grep -q "$FOLDER" bandra/index.html; then
    echo "REFUSED: this commit moves games/bandra/ and the alias does not name $FOLDER" >&2
    git reset --soft HEAD~1
    exit 1
  fi
fi

# THREE LANES PUSH TO THIS REPO. A publish that is rejected because someone pushed first costs a
# window, so catch up before pushing instead of failing at the last line. If the rebase conflicts,
# stop and report - never force.
git fetch origin main
if ! git merge-base --is-ancestor origin/main HEAD; then
  echo "== 4c/4 origin moved ahead; rebasing the publish onto it"
  if ! git pull --rebase origin main; then
    echo "FAIL: the publish could not rebase onto origin/main. Nothing was pushed; resolve by hand." >&2
    exit 1
  fi
fi
# AND AGAIN BEFORE THE PUSH: anything that edited the folder after the manifest was written
# (a patch step, a prepare-index, a copy that landed late) is caught here, not by a player.
node verify-build-json.mjs "$FOLDER" || { echo "FAIL: $FOLDER no longer matches its manifest - nothing is pushed" >&2; exit 1; }
git push origin main
# WHAT THE COMMIT DID, IN ONE LINE. A publish that deletes 300 files must not look like a clean one.
echo "commit $(git rev-parse --short HEAD): $(git show --shortstat --format= HEAD | tail -1 | sed 's/^ *//')"
echo "PUBLISHED $(git rev-parse --short HEAD) at $(date -u +%H:%M:%SZ)"
