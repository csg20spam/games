/* atlas.js - the album as paper: a page per street, and the cover they make.
 *
 * Two functions, both canvas only, both 1080 by 1350, the same size as the run
 * card so a phone renders one image and nothing else:
 *
 *   renderStreetPage(canvas, { street, cards, finishedOn, note, url })
 *   renderAtlasCover(canvas, { streets, url })
 *
 * THE RULE THIS HOLDS: no percentage, no rank, no streak, no completion meter. A
 * street is either inked or it is blank paper waiting for ink. The blank ones are
 * the reason to come back, and they work because they are blank.
 */

export const PAGE_W = 1080;
export const PAGE_H = 1350;

const PAPER = '#f3ebd8';
const INK = '#171512';
const FADED = '#8a7f6c';
const RULE = 'rgba(23,21,18,0.22)';
const FASCIA = ['#8f2f24', '#1f5f5b', '#b06a1f', '#2d3f6b', '#5c6b2f', '#7a2f4f', '#25505f'];

function page(canvas) {
  canvas.width = PAGE_W; canvas.height = PAGE_H;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = PAPER; ctx.fillRect(0, 0, PAGE_W, PAGE_H);
  /* the grain: a few thousand specks, deterministic, so two renders match */
  let seed = 1234567;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  ctx.save();
  for (let i = 0; i < 5200; i++) {
    const x = rnd() * PAGE_W, y = rnd() * PAGE_H, a = rnd() * 0.05;
    ctx.fillStyle = `rgba(90,70,40,${a.toFixed(3)})`;
    ctx.fillRect(x, y, 1.2, 1.2);
  }
  ctx.restore();
  return ctx;
}

function smallCaps(ctx, text, x, y, size, color = INK, weight = 800, spacing = 0.16) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  const s = String(text).toUpperCase();
  let cx = x;
  for (const ch of s) {
    ctx.fillText(ch, cx, y);
    cx += ctx.measureText(ch).width + size * spacing;
  }
  ctx.restore();
  return cx - x;
}

/* cards ordered along the street's long axis: the farthest-apart pair gives the axis */
/* the width smallCaps will actually draw, so a long street name can be fitted before it
   is drawn instead of running off the page and under the count */
function capsWidth(ctx, text, size, spacing = 0.16, weight = 800) {
  ctx.save();
  ctx.font = `${weight} ${size}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
  let w = 0;
  const s = String(text).toUpperCase();
  for (const ch of s) w += ctx.measureText(ch).width + size * spacing;
  ctx.restore();
  return Math.max(0, w - size * spacing);
}

function orderAlongStreet(cards) {
  let a = cards[0], b = cards[0], best = -1;
  for (let i = 0; i < cards.length; i++) for (let j = i + 1; j < cards.length; j++) {
    const d = Math.hypot(cards[j].x - cards[i].x, cards[j].z - cards[i].z);
    if (d > best) { best = d; a = cards[i]; b = cards[j]; }
  }
  let ux = b.x - a.x, uz = b.z - a.z;
  const len = Math.hypot(ux, uz) || 1; ux /= len; uz /= len;
  return cards.slice().sort((p, q) =>
    (q.x * ux + q.z * uz) - (p.x * ux + p.z * uz));
}

/* n points spaced equally by arc length along a polyline through pts */
function spread(pts, n) {
  if (pts.length <= 1) return pts.slice();
  const seg = [];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    seg.push(d); total += d;
  }
  const at = (t) => {
    let want = t * total;
    for (let i = 0; i < seg.length; i++) {
      if (want <= seg[i] || i === seg.length - 1) {
        const k = seg[i] ? Math.min(1, want / seg[i]) : 0;
        return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k,
                pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k];
      }
      want -= seg[i];
    }
    return pts[pts.length - 1];
  };
  const out = [];
  for (let i = 0; i < n; i++) out.push(at(n === 1 ? 0.5 : i / (n - 1)));
  return out;
}

/* ONE SLIP, DRAWN AT ANY SIZE. The page pins them small; a tap brings one up large.
   Both go through here, so the big slip is the same slip and not a second design.
   Every measure scales with the height, so k = h / 118 is the whole story. */
export function drawSlip(ctx, card, { x, y, w, h, i = 0, rot = 0, blank = false, showStreet = false }) {
  const k = h / 118;
  const fam = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  ctx.save();
  ctx.translate(x, y);
  if (rot) ctx.rotate(rot);
  ctx.save();
  ctx.shadowColor = blank ? 'rgba(0,0,0,0.10)' : 'rgba(0,0,0,0.22)';
  ctx.shadowBlur = 9 * k; ctx.shadowOffsetY = 3 * k;
  ctx.fillStyle = blank ? '#f6efdd' : '#fbf5e7'; ctx.fillRect(0, 0, w, h);
  ctx.restore();
  ctx.textAlign = 'left';
  let size = 10.5 * k;
  const name = String(card.name || '').toUpperCase();
  ctx.font = `800 ${size}px ${fam}`;
  while (ctx.measureText(name).width > w - 18 * k && size > 7 * k) {
    size -= 0.4 * k; ctx.font = `800 ${size}px ${fam}`;
  }
  /* R2/R3: a slip for a card he does not hold is the same slip with the paper blank and
     the name in outline - no band, no dish, no street line, no day. The name is what says
     a card is there; the dish would be the answer. */
  if (blank) {
    /* AN OUTLINE AT 0.42 WAS A SMUDGE, NOT A NAME. The gap only works if a player can read
       WHICH shop is missing, so this is a solid grey at 0.66 with a hairline of the same
       colour to hold the weight at 7 px - checked on the longest name on the map,
       CHOCOLATERIA SAN CHURRO, not on a short one. */
    ctx.fillStyle = 'rgba(23,21,18,0.66)';
    ctx.fillText(name, 9 * k, 17 * k);
    ctx.strokeStyle = 'rgba(23,21,18,0.66)';
    ctx.lineWidth = Math.max(0.6, 0.5 * k);
    ctx.strokeText(name, 9 * k, 17 * k);
    ctx.restore();
    return;
  }
  ctx.fillStyle = FASCIA[i % FASCIA.length];
  ctx.fillRect(0, 0, w, 24 * k);
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.fillText(name, 9 * k, 17 * k);
  ctx.fillStyle = INK;
  ctx.font = `800 ${23 * k}px ${fam}`;
  /* THE DISH IS FITTED TOO, AND THEN WRAPPED. It used to be drawn at a fixed 23k with no
     fit at all, which is why the run card - where a slip is 216 px and four go across -
     clipped "Crispy Prawn Tempura Roll" off the right edge and cut "Mutton Seekh Kabab"
     mid-word. It shrinks to a floor, and past the floor it takes a second line, never a cut. */
  const dish = String(card.dish || '');
  const maxW = w - 22 * k;
  let dishSize = 23 * k;
  ctx.font = `800 ${dishSize}px ${fam}`;
  while (ctx.measureText(dish).width > maxW && dishSize > 15 * k) {
    dishSize -= 0.5 * k; ctx.font = `800 ${dishSize}px ${fam}`;
  }
  let lines = [dish];
  if (ctx.measureText(dish).width > maxW) {
    lines = [''];
    for (const word of dish.split(' ')) {
      const t = lines[lines.length - 1] ? lines[lines.length - 1] + ' ' + word : word;
      if (!lines[lines.length - 1] || ctx.measureText(t).width <= maxW) lines[lines.length - 1] = t;
      else lines.push(word);
    }
    if (lines.length > 2) lines = [lines[0], lines.slice(1).join(' ')];
  }
  ctx.fillStyle = INK;
  ctx.font = `800 ${dishSize}px ${fam}`;
  if (lines.length === 1) {
    ctx.fillText(lines[0], 11 * k, 62 * k);
  } else {
    ctx.fillText(lines[0], 11 * k, 56 * k);
    ctx.fillText(lines[1], 11 * k, 56 * k + dishSize * 1.12);
  }
  /* THE STREET LINE IS OFF BY DEFAULT, AND A CALLER THAT WANTS IT HAS TO ASK. Two surfaces
     proved it: on a street page the line is the page title repeated, and on the run card -
     slips 216 px wide, four across - a 38-character street name only fits below 9k, which is
     2.5 px on a phone. Dropping it per slip made a grid where the line was present or absent
     by whether it happened to fit, which reads as a rendering fault rather than a decision.
     So the fit stays, the default is off, and `showStreet: true` is the one word that turns
     it back on for any surface where the line is the only thing that says which street. */
  const streetName = String(card.street || '');
  const streetMin = 9 * k;
  let streetSize = 12 * k;
  ctx.font = `600 ${streetSize}px ${fam}`;
  while (ctx.measureText(streetName).width > maxW && streetSize > streetMin) {
    streetSize -= 0.4 * k; ctx.font = `600 ${streetSize}px ${fam}`;
  }
  const streetFits = streetSize > streetMin - 0.001 && ctx.measureText(streetName).width <= maxW;
  if (showStreet && streetFits && lines.length === 1) {
    ctx.fillStyle = FADED;
    ctx.font = `600 ${streetSize}px ${fam}`;
    ctx.fillText(streetName, 11 * k, 82 * k);
  }
  ctx.textAlign = 'right';
  ctx.fillStyle = '#3a332b';
  ctx.font = `700 ${13 * k}px ui-monospace, monospace`;
  ctx.fillText(String(card.on || ''), w - 11 * k, h - 12 * k);
  ctx.restore();
}

/* ---------- the street page ---------- */
export function renderStreetPage(canvas, { street, doors, finishedOn = '', note = '', url = (location.host + location.pathname).replace(/index\.html$/, '') }) {
  /* R1: `doors` is every door this build arms on the street, collected or not. The page is
     never handed a list already filtered by the save, so it cannot disagree with the album
     about what is out there. Each door carries `got`, and `on` once it is collected. */
  const total = doors ? doors.length : 0;
  const held = doors ? doors.filter(d => d.got) : [];
  const ctx = page(canvas);
  /* where everything landed, for the tap: the whole page turns back, a slip opens big */
  canvas.__layout = { back: { x: 0, y: 0, w: PAGE_W, h: PAGE_H }, slips: [] };
  const M = 72;
  /* R9: the street's own total, where the finished date used to sit alone. The name is
     fitted to the space the count leaves, because at 40 px the longest street name on the
     map ran off the page and straight through this label. */
  const label = held.length + ' of ' + total + (finishedOn ? '  \u00b7  ' + finishedOn : '');
  ctx.fillStyle = FADED;
  ctx.font = '600 19px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  const labelW = ctx.measureText(label).width;
  let nameSize = 40;
  while (nameSize > 17 && M + capsWidth(ctx, street, nameSize, 0.14) > PAGE_W - M - labelW - 26) nameSize -= 1;
  smallCaps(ctx, street, M, 132, nameSize, INK, 800, 0.14);
  ctx.strokeStyle = INK; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(M, 152); ctx.lineTo(PAGE_W - M, 152); ctx.stroke();
  ctx.fillStyle = FADED;
  ctx.font = '600 19px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(label, PAGE_W - M, 132);
  ctx.textAlign = 'left';
  if (note) {
    ctx.fillStyle = '#3a332b';
    ctx.font = 'italic 600 21px Georgia, "Times New Roman", serif';
    ctx.fillText(note, M, 188);
  }

  /* The street's own shape, and its cards in walk order along it.
   *
   * The shape comes from the doors' real points: normalise each axis into the body
   * box and the road bends the way it actually bends. The PINS are then spread by
   * arc length at equal intervals, not at raw metres - five of the seven doors sit
   * inside 220 m and two are 400 m down the road, so raw metres crush the five into
   * one blob. Equal spacing along the real path is a map convention, not a lie: the
   * order and the shape are both true, and every slip carries its own day. */
  /* A STREET WITH NOTHING PINNED IS A PAGE WAITING TO BE WRITTEN ON, NOT A CRASH.
     Opening a street before the first card used to throw inside the ordering below. */
  const top = 268, bottom = PAGE_H - 206;
  /* R7: a street with no armed door is not openable from the cover, so this is the
     zero-door case only. "Nothing pinned here yet." is gone on purpose: with R1 in, an
     empty page no longer means "he has not started", it means "there is nothing here". */
  if (!total) {
    ctx.save();
    ctx.strokeStyle = 'rgba(23,21,18,0.22)'; ctx.lineWidth = 1.2; ctx.setLineDash([3, 7]);
    const mid = top + 96;
    ctx.beginPath(); ctx.moveTo(M, mid); ctx.lineTo(PAGE_W - M, mid); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = 'rgba(23,21,18,0.45)';
    ctx.font = 'italic 600 24px Georgia, "Times New Roman", serif';
    ctx.fillText('No cards on this street.', M, mid + 46);
    ctx.strokeStyle = RULE; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(M, PAGE_H - 96); ctx.lineTo(PAGE_W - M, PAGE_H - 96); ctx.stroke();
    ctx.fillStyle = INK;
    ctx.font = '700 20px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    ctx.fillText(url, M, PAGE_H - 58);
    ctx.fillStyle = FADED;
    ctx.font = '600 17px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('no cards, on foot', PAGE_W - M, PAGE_H - 58);
    ctx.textAlign = 'left';
    return canvas;
  }
  /* order the cards down the page by where they actually sit on the street, not by
     the order they were walked: Bademiya is walked fifth but stands 180 m back up the
     road, so walk order draws a zigzag. Projection on the street's own long axis keeps
     every slip in the place it belongs. */
  /* R5: the order, the normalisation and the spread all run over EVERY door, not the
     collected subset, so the road is the same drawing at 1 of 6 as at 6 of 6. */
  const ordered = orderAlongStreet(doors);
  const xs = ordered.map(c => c.x), zs = ordered.map(c => c.z);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minZ = Math.min(...zs), maxZ = Math.max(...zs);
  const spanX = Math.max(1e-6, maxX - minX), spanZ = Math.max(1e-6, maxZ - minZ);
  const cx = PAGE_W / 2, halfX = 200;
  /* R6: a street with one door has no road to draw; it sits at the centre of the body
     box. It used to normalise to a span of 1e-6 and draw a zero-length line in a corner. */
  const norm = total === 1
    ? [[cx, (top + bottom) / 2]]
    : ordered.map(c => [cx + ((c.x - minX) / spanX - 0.5) * halfX * 2,
                        top + ((c.z - minZ) / spanZ) * (bottom - top)]);
  const pins = total === 1 ? norm : spread(norm, ordered.length);

  /* the road: the path through the pins, plus a hairline either side */
  if (pins.length > 1) {
    const path = (off) => {
      ctx.beginPath();
      pins.forEach(([x, y], i) => (i ? ctx.lineTo(x + off, y) : ctx.moveTo(x + off, y)));
    };
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(23,21,18,0.16)'; ctx.lineWidth = 1;
    path(-9); ctx.stroke(); path(9); ctx.stroke();
    ctx.strokeStyle = 'rgba(23,21,18,0.72)'; ctx.lineWidth = 3;
    path(0); ctx.stroke();
  }

  /* the slips, pinned along the road, alternating sides. Placement is a pass of its own:
     a slip that would land on one already placed, or on a PIN, is nudged down until it
     clears. A pin hidden under a slip and a date line crossed by a leader are the same
     fault as a blank slot behind a full one - the page has to be readable, not merely
     correct - so the leaders go down first, the slips over them, and the pins last. */
  const w = 200, h = 118;
  const GAP = 18;
  const placed = [];
  const pinBoxes = pins.map(([x, y]) => ({ x: x - 15, y: y - 15, w: 30, h: 30 }));
  const places = [];
  ordered.forEach((c, i) => {
    const [x, y] = pins[i];
    const side = i % 2 === 0 ? 1 : -1;
    const sx = side > 0 ? x + 48 : x - 48 - w;
    let sy = Math.max(top - 18, Math.min(bottom - h + 40, y - h / 2));
    for (let g = 0; g < 40; g++) {
      const hit = placed.find(p => sx < p.x + p.w + GAP && sx + w + GAP > p.x
                                && sy < p.y + p.h + GAP && sy + h + GAP > p.y)
              || pinBoxes.find(p => sx < p.x + p.w + GAP && sx + w + GAP > p.x
                                && sy < p.y + p.h + GAP && sy + h + GAP > p.y);
      if (!hit) break;
      sy = Math.min(bottom - h + 40, hit.y + hit.h + GAP);
    }
    placed.push({ x: sx, y: sy, w, h });
    places.push({ c, i, x, y, sx, sy });
  });

  /* the leaders: drawn under the slips, so a line can never cross a date */
  places.forEach(({ x, y, sx, sy }) => {
    const nearX = sx > x ? sx : sx + w;
    ctx.strokeStyle = 'rgba(23,21,18,0.32)'; ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    if (Math.abs(sy + h / 2 - y) < 1) { ctx.lineTo(nearX, y); }
    else { ctx.lineTo(nearX, y); ctx.lineTo(nearX, sy + h / 2); }
    ctx.stroke();
  });

  /* the slips */
  places.forEach(({ c, i, sx, sy }) => {
    drawSlip(ctx, c, { x: sx, y: sy, w, h, i, rot: (i % 2 ? -1 : 1) * 0.007, blank: !c.got, showStreet: false });
    /* R4: only a collected slip opens the loupe; a blank one has nothing to enlarge */
    if (c.got) canvas.__layout.slips.push({ x: sx, y: sy, w, h, i, card: c });
  });

  /* the pins last, so every one is visible: filled for a card he holds, hollow for one he
     does not (R2) */
  places.forEach(({ c, x, y }) => {
    if (c.got) {
      ctx.fillStyle = INK;
      ctx.beginPath(); ctx.arc(x, y, 4.5, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = PAPER;
      ctx.beginPath(); ctx.arc(x, y, 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(23,21,18,0.7)'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(x, y, 4.5, 0, Math.PI * 2); ctx.stroke();
    }
  });

  /* the foot */
  ctx.strokeStyle = RULE; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(M, PAGE_H - 96); ctx.lineTo(PAGE_W - M, PAGE_H - 96); ctx.stroke();
  ctx.fillStyle = INK;
  ctx.font = '700 20px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(url, M, PAGE_H - 58);
  ctx.fillStyle = FADED;
  ctx.font = '600 17px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(held.length + (held.length === 1 ? ' card' : ' cards') + ', on foot', PAGE_W - M, PAGE_H - 58);
  ctx.textAlign = 'left';
  return canvas;
}

/* ---------- the cover ---------- */
export function renderAtlasCover(canvas, { streets, url = (location.host + location.pathname).replace(/index\.html$/, ''), subtitle = 'the streets of Bandra, one card at a time' }) {
  const ctx = page(canvas);
  const M = 84;
  ctx.fillStyle = INK;
  ctx.font = '800 96px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('BANDRA', M, 190);
  ctx.font = 'italic 600 30px Georgia, "Times New Roman", serif';
  ctx.fillStyle = '#3a332b';
  ctx.fillText(subtitle, M, 232);
  ctx.strokeStyle = INK; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(M, 262); ctx.lineTo(PAGE_W - M, 262); ctx.stroke();

  const top = 330, bodyBottom = PAGE_H - 176;
  const rowH = Math.min(178, (bodyBottom - top) / Math.max(1, streets.length));
  /* EVERY ROW'S INSIDES ARE DERIVED FROM THE ROW'S OWN HEIGHT. They were written as fixed
     offsets - count at +30, date at +56, rule at +76, separator at +108 - which is a 108 px
     row, and the cover has eleven streets: rowH is 76.7 there, so every row printed its count
     and its date over the next row's name ("24TH ROAD" across "23 DEC 2026", five rows deep)
     and the INKED stamps landed on the names below them. The budget below is proportional, so
     eleven streets and three streets both fit, and nothing is drawn outside its own row. */
  const nameSize = Math.max(24, Math.min(40, rowH * 0.34));
  const smallSize = Math.max(13, Math.min(18, rowH * 0.16));
  const dateSize = Math.max(12, Math.min(17, rowH * 0.15));
  /* the stamp is drawn on every finished row, at the row's own scale: a 150x54 rubber is
     54 px of a 77 px row, so at eleven streets it is scaled to the row rather than dropped.
     Dropping it was the first attempt and it cost the cover its only finished state - an
     inked street and an open one then read identically. */
  const stampW = Math.min(150, Math.round(rowH * 1.55));
  const stampH = Math.min(54, Math.round(rowH * 0.60));
  const stampFont = Math.max(13, Math.round(stampH * 0.37));
  const stampFits = true;
  /* a name that does not fit is not allowed to run off the page: it is set smaller, and only
     truncated when it still will not fit at the floor size */
  function fitText(ctx, text, maxW, size, floor, weight, family) {
    let px = size;
    for (; px > floor; px -= 1) {
      ctx.font = weight + ' ' + px + 'px ' + family;
      if (ctx.measureText(text).width <= maxW) return px;
    }
    ctx.font = weight + ' ' + px + 'px ' + family;
    if (ctx.measureText(text).width <= maxW) return px;
    let t = text;
    while (t.length > 4 && ctx.measureText(t + '\u2026').width > maxW) t = t.slice(0, -1);
    return t;
  }
  const cards = n => n + (n === 1 ? ' card' : ' cards');
  canvas.__layout = { rows: [] };
  streets.forEach((s, i) => {
    const y = top + i * rowH + Math.min(46, rowH * 0.34);
    canvas.__layout.rows.push({ id: s.id || s.name, name: s.name, x: M, y: y - 62, w: PAGE_W - M * 2, h: rowH,
      done: !!s.finishedOn, hasDoors: !!s.hasDoors });
    const done = !!s.finishedOn;
    /* THREE STATES, THREE LOOKS. Finished is ink and a stamp. Open - doors armed, not
       finished - is solid ink with its count, because a player has to be able to tell
       which street he is meant to walk down. Locked, the only one with no doors in this
       build, is outline and NOT YET. One greyed look for all three was the bug. */
    const open = !done && !!s.hasDoors;
    /* the street name: ink if it is finished, an outline if it is paper waiting */
    ctx.save();
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    const rawName = String(s.name).toUpperCase();
    const nameMax = (done && stampFits) ? (PAGE_W - M * 2) - stampW - 28 : (PAGE_W - M * 2);
    const fitted = fitText(ctx, rawName, nameMax, nameSize, 20, '800',
      'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif');
    const name = (typeof fitted === 'number') ? rawName : fitted;
    if (done || open) {
      ctx.fillStyle = INK;
      ctx.fillText(name, M, y);
    } else {
      ctx.strokeStyle = 'rgba(23,21,18,0.38)';
      ctx.lineWidth = 1.4;
      ctx.strokeText(name, M, y);
    }
    ctx.restore();
    /* the count, and the state. A ROW THAT HAS NO DOORS IS STILL A ROW THAT SAYS SOMETHING:
       the street with no armed door and no places - General Arun Kumar Vaidya Marg - used to
       print nothing at all, no INKED, no count, no NOT YET, because it was neither finished,
       nor open (no doors) nor locked (the street list says it has one), so it fell through
       every branch and read as a blank. */
    ctx.font = '600 ' + smallSize + 'px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = (done || open) ? '#3a332b' : 'rgba(23,21,18,0.42)';
    const line = done ? cards(s.total)
      : open ? (s.done || 0) + ' of ' + cards(s.total)
      : s.total ? s.total + ' places' : 'no cards yet';
    ctx.fillText(line, M, y + smallSize + 8);
    if (done) {
      if (rowH >= 70) {
        ctx.fillStyle = '#3a332b';
        ctx.font = '700 ' + dateSize + 'px ui-monospace, monospace';
        ctx.fillText(s.finishedOn, M, y + smallSize + 8 + dateSize + 10);
      }
      /* a stamp, not a badge: the street is done and it says so the way a rubber does. It
         only goes on a row tall enough to hold it without landing on the row below. */
      if (stampFits) {
        ctx.save();
        ctx.translate(PAGE_W - M - stampW, y - nameSize * 0.50);
        ctx.rotate(-0.045);
        ctx.strokeStyle = 'rgba(150,44,34,0.55)'; ctx.lineWidth = 3;
        ctx.strokeRect(0, 0, stampW, stampH);
        ctx.fillStyle = 'rgba(150,44,34,0.62)';
        ctx.font = '800 ' + stampFont + 'px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('INKED', stampW / 2, stampH / 2 + 1);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.restore();
      }
    } else {
      if (!s.hasDoors) {
        /* a street with no door armed in this build says so plainly: a name, what is on it,
         * and NOT YET. It is a promise the build can keep later, not a count that pads
         * today's denominator. */
        ctx.fillStyle = 'rgba(23,21,18,0.38)';
        ctx.font = '800 15px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText('NOT YET', PAGE_W - M, y + 4);
        ctx.textAlign = 'left';
      }
      /* a dotted rule: paper waiting to be written on, not a hole */
      ctx.save();
      ctx.strokeStyle = 'rgba(23,21,18,0.25)'; ctx.lineWidth = 1.2; ctx.setLineDash([3, 6]);
      ctx.beginPath(); ctx.moveTo(M, y + rowH - 26); ctx.lineTo(PAGE_W - M, y + rowH - 26); ctx.stroke();
      ctx.restore();
    }
    if (i < streets.length - 1) {
      ctx.strokeStyle = 'rgba(23,21,18,0.14)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(M, top + (i + 1) * rowH - 6); ctx.lineTo(PAGE_W - M, top + (i + 1) * rowH - 6); ctx.stroke();
    }
  });

  ctx.fillStyle = INK;
  ctx.font = '700 20px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(url, M, PAGE_H - 58);
  ctx.fillStyle = FADED;
  ctx.font = '600 17px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('Bandra, on foot', PAGE_W - M, PAGE_H - 58);
  ctx.textAlign = 'left';
  return canvas;
}
