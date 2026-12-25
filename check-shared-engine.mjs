// check-shared-engine.mjs - fail the bake when the two spot pages stop agreeing.
// spot-landing.html and spot-ladder.html are each self-contained, so the flight engine
// (stepSim, landNow, scoreRun, verdictWord, predict, the K constants) exists twice. Every change
// must be made in both files by hand and nothing in the build compares them.
// USAGE: node check-shared-engine.mjs <a> <b>      a and b are file paths or http(s) URLs
// EXIT:  0 every block present in both is identical
//        1 a divergence, named with the first line that differs, on stderr
//        2 bad usage or an unreadable source
import fs from 'fs';

const A = process.argv[2];
const B = process.argv[3];
if (!A || !B) {
  console.error('usage: node check-shared-engine.mjs <file-or-url> <file-or-url>');
  process.exit(2);
}

function isUrl(s) { return s.startsWith('http://') || s.startsWith('https://'); }

async function read(src) {
  if (isUrl(src)) {
    const r = await fetch(src);
    if (!r.ok) throw new Error(src + ': HTTP ' + r.status);
    return await r.text();
  }
  return fs.readFileSync(src, 'utf8');
}

function isNameChar(c) {
  const k = c.charCodeAt(0);
  return (k >= 48 && k <= 57) || (k >= 65 && k <= 90) || (k >= 97 && k <= 122) || k === 95 || k === 36;
}

function matchBrace(text, openIdx) {
  let depth = 0;
  for (let i = openIdx; i < text.length; i++) {
    const c = text[i];
    if (c === '{' || c === '[') depth++;
    else if (c === '}' || c === ']') { depth--; if (depth === 0) return i; }
  }
  return -1;
}

function blocks(text) {
  const out = new Map();
  let from = 0;
  while (true) {
    const i = text.indexOf('function ', from);
    if (i < 0) break;
    let p = i + 9;
    let name = '';
    while (p < text.length && isNameChar(text[p])) { name += text[p]; p++; }
    from = p + 1;
    if (!name) continue;
    const open = text.indexOf('{', p);
    if (open < 0) continue;
    const end = matchBrace(text, open);
    if (end > 0) out.set(name, text.slice(i, end + 1));
  }
  const consts = [['var K', 'var K = {'], ['var CHALLENGES', 'var CHALLENGES = [']];
  for (const pair of consts) {
    const i = text.indexOf(pair[1]);
    if (i < 0) continue;
    const open = i + pair[1].length - 1;
    const end = matchBrace(text, open);
    if (end > 0) out.set(pair[0], text.slice(i, end + 1));
  }
  return out;
}

const LF = String.fromCharCode(10);
const CR = String.fromCharCode(13);

function stripEnd(line) {
  let e = line.length;
  while (e > 0 && (line[e - 1] === ' ' || line[e - 1] === String.fromCharCode(9))) e--;
  return line.slice(0, e);
}

function lines(text) {
  return text.split(CR + LF).join(LF).split(CR).join(LF).split(LF).map(stripEnd);
}

function firstDiff(a, b) {
  const la = lines(a);
  const lb = lines(b);
  const n = Math.max(la.length, lb.length);
  for (let i = 0; i < n; i++) {
    const x = i < la.length ? la[i] : '(no line)';
    const y = i < lb.length ? lb[i] : '(no line)';
    if (x !== y) return { line: i + 1, a: x, b: y };
  }
  return { line: 0, a: '(identical after trimming)', b: '(identical after trimming)' };
}

let textA = null;
let textB = null;
try {
  textA = await read(A);
  textB = await read(B);
} catch (e) {
  console.error('could not read a source: ' + e.message);
  process.exit(2);
}

const ba = blocks(textA);
const bb = blocks(textB);
const shared = [];
for (const name of ba.keys()) if (bb.has(name)) shared.push(name);
const onlyA = [];
for (const name of ba.keys()) if (!bb.has(name)) onlyA.push(name);
const onlyB = [];
for (const name of bb.keys()) if (!ba.has(name)) onlyB.push(name);

// Allowed to differ, and only these five: page screen and spawn plumbing, not the flight engine.
// newRun carries the spawn, startRun the entry screen, showResult the result card and its storage
// key, boot the first frame, runTests the audit harness. If the check names a function NOT here,
// that is the fault it exists to catch: the engine diverged, or a new page-specific function needs
// adding here deliberately, with a reason.
const PAGE_SPECIFIC = new Set(["newRun", "startRun", "showResult", "boot", "runTests"]);
let bad = 0;
let skipped = 0;
for (const name of shared) {
  if (PAGE_SPECIFIC.has(name)) { skipped++; continue; }
  if (lines(ba.get(name)).join(LF) === lines(bb.get(name)).join(LF)) continue;
  bad++;
  const d = firstDiff(ba.get(name), bb.get(name));
  console.error('DIVERGED ' + name + ': first difference at line ' + d.line + ' of the block');
  console.error('  ' + A + ': ' + d.a.trim());
  console.error('  ' + B + ': ' + d.b.trim());
}

console.log('shared blocks: ' + shared.length + ' | engine compared: ' + (shared.length - skipped) + ' | identical: ' + (shared.length - skipped - bad) + ' | diverged: ' + bad + ' | page-specific allowed to differ: ' + skipped);
if (onlyA.length) console.log('only in ' + A + ': ' + onlyA.join(', '));
if (onlyB.length) console.log('only in ' + B + ': ' + onlyB.join(', '));
process.exit(bad ? 1 : 0);
