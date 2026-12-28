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
    /* NOT THE ADDRESS. The footer printed location.host + pathname, which on the phone read
       "csg20spam.github.io/games/..." in the card album - a debug string on a player's page.
       What belongs there is what the page is: the street's own book. */
    ctx.fillText('BANDRA', M, PAGE_H - 58);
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

  /* THE ROAD, SMALL, AT THE TOP: the street's own shape and where its doors stand on it.
     It is a header, not the page. */
  const mapTop = 210, mapBottom = 430, mapL = M + 40, mapR = PAGE_W - M - 40;
  const cx = (mapL + mapR) / 2;
  const mapPts = total === 1
    ? [[cx, (mapTop + mapBottom) / 2]]
    : ordered.map(c => [mapL + ((c.x - minX) / spanX) * (mapR - mapL),
                        mapTop + ((c.z - minZ) / spanZ) * (mapBottom - mapTop)]);
  /* TWO DOORS CAN STAND AT THE SAME POINT ON THE ROAD, AND A PLAYER COUNTS THE MARKS.
     16th Road has six doors and the normalised map drew two of them on top of each other, so
     the header said 2 of 6 beside five visible marks. Coincident marks are nudged apart along
     the line between them until every one is its own dot - the map is a header, so a few
     pixels of honest separation beat a hidden door. */
  for (let a = 0; a < mapPts.length; a++) {
    for (let b = a + 1; b < mapPts.length; b++) {
      let dx = mapPts[b][0] - mapPts[a][0], dy = mapPts[b][1] - mapPts[a][1];
      let d = Math.hypot(dx, dy);
      if (d >= 26) continue;
      if (d < 0.01) { dx = 0; dy = 1; d = 1; }
      const push = (26 - d) / 2 + 0.5;
      const ux = dx / d, uy = dy / d;
      mapPts[a][0] -= ux * push; mapPts[a][1] -= uy * push;
      mapPts[b][0] += ux * push; mapPts[b][1] += uy * push;
    }
  }
  if (mapPts.length > 1) {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(23,21,18,0.16)'; ctx.lineWidth = 1;
    const path = (off) => { ctx.beginPath(); mapPts.forEach(([x, y], i) => (i ? ctx.lineTo(x + off, y) : ctx.moveTo(x + off, y))); };
    path(-7); ctx.stroke(); path(7); ctx.stroke();
    ctx.strokeStyle = 'rgba(23,21,18,0.72)'; ctx.lineWidth = 3;
    path(0); ctx.stroke();
  }
  mapPts.forEach(([x, y], i) => {
    const got = !!ordered[i].got;
    ctx.beginPath(); ctx.arc(x, y, 8, 0, Math.PI * 2);
    ctx.fillStyle = got ? INK : PAPER; ctx.fill();
    if (!got) { ctx.strokeStyle = 'rgba(23,21,18,0.7)'; ctx.lineWidth = 2.2; ctx.stroke(); }
  });

  /* THE LIST IS THE PAGE. The street page is a 1080x1350 canvas shown at 0.333 on a 360
     screen, and the slips it used to draw were 200x118 page pixels with the shop name at
     10.5 * (h/118) - 10.5 page px, which is 3.5 CSS px on the glass. That is why the
     uncollected names read as smears and why a collected card was legible only in the
     loupe: the smallest type on the page was authored for a page held at full size.
     Names are 30 page px here - 10 CSS px at 360 - and every door on the street gets a
     row, collected or not, because the ones he has not got are the reason to open it. */
  const listTop = 470, listBottom = PAGE_H - 150;
  const rowH = Math.max(64, Math.min(112, (listBottom - listTop) / Math.max(1, ordered.length)));
  const nameMax = PAGE_W - M * 2 - 150;
  ordered.forEach((c, i) => {
    const y = listTop + i * rowH;
    const got = !!c.got;
    /* the mark: a filled dot for a card he holds, a hollow one for a card still out there */
    ctx.beginPath(); ctx.arc(M + 11, y + rowH * 0.42, 8, 0, Math.PI * 2);
    ctx.fillStyle = got ? INK : PAPER; ctx.fill();
    if (!got) { ctx.strokeStyle = 'rgba(23,21,18,0.65)'; ctx.lineWidth = 2; ctx.stroke(); }
    const rawName = String(c.name || '').toUpperCase();
    let size = 30;
    ctx.font = '800 ' + size + 'px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    while (size > 18 && ctx.measureText(rawName).width > nameMax) {
      size -= 1; ctx.font = '800 ' + size + 'px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    }
    ctx.fillStyle = got ? INK : 'rgba(23,21,18,0.62)';
    ctx.textAlign = 'left';
    ctx.fillText(rawName, M + 34, y + rowH * 0.42 + 10);
    /* the dish is the answer, so a card he does not hold does not print one */
    if (got) {
      if (c.dish) {
        ctx.fillStyle = FADED;
        ctx.font = '600 21px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
        ctx.fillText(String(c.dish), M + 34, y + rowH * 0.42 + 38);
      }
      if (c.on) {
        ctx.fillStyle = FADED;
        ctx.font = '600 19px ui-monospace, monospace';
        ctx.textAlign = 'right';
        ctx.fillText(String(c.on), PAGE_W - M, y + rowH * 0.42 + 10);
        ctx.textAlign = 'left';
      }
      /* the collected row opens the same loupe the collected slip did */
      canvas.__layout.slips.push({ x: M, y, w: PAGE_W - M * 2, h: rowH, i, card: c });
    }
    if (i < ordered.length - 1) {
      ctx.strokeStyle = 'rgba(23,21,18,0.12)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(M, y + rowH - 1); ctx.lineTo(PAGE_W - M, y + rowH - 1); ctx.stroke();
    }
  });

  /* the foot */
  ctx.strokeStyle = RULE; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(M, PAGE_H - 96); ctx.lineTo(PAGE_W - M, PAGE_H - 96); ctx.stroke();
  ctx.fillStyle = INK;
  ctx.font = '700 20px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  ctx.textAlign = 'left';
  /* NOT THE ADDRESS - see the note in the zero-door branch above. */
  ctx.fillText('BANDRA', M, PAGE_H - 58);
  ctx.fillStyle = FADED;
  ctx.font = '600 17px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(held.length + (held.length === 1 ? ' card' : ' cards') + ', on foot', PAGE_W - M, PAGE_H - 58);
  ctx.textAlign = 'left';
  return canvas;
}

/* ---------- the cover ---------- */
export function renderAtlasCover(canvas, { streets, url = (location.host + location.pathname).replace(/index\.html$/, ''), subtitle = 'the streets of Bandra, one card at a time' }) {
  /* ROWS COME FROM THE DOORS, NOT FROM THE DECLARED STREET LIST. A street with no armed door can
     never be collected, so its row is a permanent promise nothing can keep: the eleventh street
     read "0 of 0", struck through, with a NOT YET beside it. The row set and every denominator on
     this page are the streets that have at least one door the player can actually reach. */
  const rows = (streets || []).filter(s => s && s.hasDoors);
  /* TWO STATEMENTS, TWO MEANINGS, AND NEITHER IS CALLED "FINISHED". The word carried both - the
     stamp (a reward for doing enough on a street) and the count (how many of its cards you hold) -
     and two surfaces reading it as one produced a panel that said INKED at 3 of 4 and "Still out:
     Linking Road 3/4" in the same breath. So: THE BADGE IS THE STAMP and shows its date, or shows
     nothing at all, because absence is a state. THE COUNT IS THE PROGRESS, always with its
     denominator. THE FOOTER lists streets with cards remaining, whatever their stamp says. All
     three can be true at once, which is the test the old pair failed. */
  const stamped = (s) => !!s.finishedOn;
  const owes = (s) => (s.done || 0) < (s.total || 0);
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
  const rowH = Math.min(178, (bodyBottom - top) / Math.max(1, rows.length));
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
  rows.forEach((s, i) => {
    const y = top + i * rowH + Math.min(46, rowH * 0.34);
    canvas.__layout.rows.push({ id: s.id || s.name, name: s.name, x: M, y: y - 62, w: PAGE_W - M * 2, h: rowH,
      done: stamped(s), hasDoors: !!s.hasDoors });
    const done = stamped(s);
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
    /* A FINISHED ROW PRINTS WHAT HE COLLECTED, NOT HOW MANY DOORS THE STREET HAS. It printed
       cards(s.total) - every armed door - so RK Patkar Marg read "2 cards" while he held one
       (Bora Bora stamps it; GOH JIA TING is a lane find on the same street), Linking Road read
       "4 cards" when its threshold is 3, and 16th Road read "6 cards" when its threshold is 4.
       Three of the seven stamps overstated the collection. The open row already printed the
       count held; this makes the finished row do the same. */
    /* THE OPEN ROW SAYS WHAT THE STAMP ACTUALLY NEEDS. "2 of 6 cards" reads as "collect all six";
       16th Road's stamp needs four. The threshold is already computed by rows() and was thrown
       away at this line. It prints only when it is fewer than the street's doors, because on a
       one-card street "1 for the stamp" is noise. */
    const needTxt = (!done && open && s.need && s.need < s.total) ? ' \u00b7 ' + s.need + ' for the stamp' : '';
    /* A STAMPED ROW PRINTS THE DENOMINATOR TOO. It used to print only what he held - "1 card" -
       so a street whose stamp is earned with one of its two doors read as if that was all there
       was, and the cover gave him no reason to walk back down it. The count was true and the
       denominator was missing, and its absence is what leaves a player with no pointer. */
    const line = done ? (s.done || 0) + ' of ' + cards(s.total || 0)
      : open ? (s.done || 0) + ' of ' + cards(s.total) + needTxt
      : s.total ? s.total + ' places' : 'no cards yet';
    ctx.fillText(line, M, y + smallSize + 8);
    /* WALK-IN ONLY, on the row itself. A one-card street with no fare that reaches it reads
       as a one-fare street unless the page says otherwise, and this is the only street in the
       build like that. Right-aligned on the count line so it never collides with the count. */
    if (!done && s.walkIn && s.total) {
      ctx.save();
      ctx.fillStyle = 'rgba(150,44,34,0.62)';
      ctx.font = '800 ' + smallSize + 'px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('WALK-IN ONLY', PAGE_W - M, y + smallSize + 8);
      ctx.restore();
    }
    if (done) {
      /* A DATE IS INFORMATION, NOT A STATE, and a street finished by its count with no stamp
         record has no date to print. It printed the string "undefined" here - the state was right
         and the line under it was nonsense. */
      if (typeof s.finishedOn === 'string' && s.finishedOn) {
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
        /* TWO ACHIEVEMENTS MUST NOT WEAR ONE RUBBER. A lane find stamps nothing, but on a street
           whose only armed door is a lane find the row inked exactly like a stamp, so a player who
           held one believed he had stamped the street. The word follows what the row actually did:
           INKED where a stamp was earned, FOUND where a card was simply found. */
        ctx.fillText(s.stamp ? 'INKED' : 'FOUND', stampW / 2, stampH / 2 + 1);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.restore();
      }
    } else {
      /* NO BADGE. A street without a stamp says nothing here on purpose: the row's count already
         states its progress, and a word in this slot claimed a state the model does not keep. An
         earlier version printed NOT YET, then printed it only on empty streets, then on every
         unstamped one - three versions of a claim that was never true. Absence is the state. */
      /* a dotted rule: paper waiting to be written on, not a hole */
      ctx.save();
      ctx.strokeStyle = 'rgba(23,21,18,0.25)'; ctx.lineWidth = 1.2; ctx.setLineDash([3, 6]);
      ctx.beginPath(); ctx.moveTo(M, y + rowH - 26); ctx.lineTo(PAGE_W - M, y + rowH - 26); ctx.stroke();
      ctx.restore();
    }
    if (i < rows.length - 1) {
      ctx.strokeStyle = 'rgba(23,21,18,0.14)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(M, top + (i + 1) * rowH - 6); ctx.lineTo(PAGE_W - M, top + (i + 1) * rowH - 6); ctx.stroke();
    }
  });

  /* WHAT IS STILL OUT, NAMED. full() needs every armed door, so a cover with all seven stamps
     inked can still be four doors short and say nothing about it. This line is the album doing
     its job - telling him where to go next - and it is drawn from the same rows the stamps are,
     so the count and the pointer cannot disagree. */
  /* THE FOOTER IS "STILL OUT" AND IT MEANS CARDS. It lists every street with cards remaining,
     whatever its stamp says, because a stamped street can still have cards to find and that is
     exactly the pointer a player needs. The badge above says only that a stamp was earned; the
     count on the row says how many cards are held. Neither of them claims the street is done,
     which is what let this footer and the badge contradict each other before. */
  const owing = rows.filter(owes);
  if (owing.length) {
    /* NAMES ONLY, AND ON AS MANY LINES AS IT TAKES. The counts are on the rows directly above, so
       the footer's only job is to name what is still out - and the per-street "0/2" was what pushed
       the line past the page on an empty album: fitText hit its 11px floor and then CUT, and the
       frame read "... RK Patkar Marg" with Swami Vivekanand Road and Waterfield Road dropped off
       the end. A pointer that hides two of ten streets is worse than no pointer at all. */
    const FAM = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    const LEAD = 'Still out: ', SEP = ' \u00b7 ';
    ctx.save();
    ctx.font = '700 15px ' + FAM;
    const maxW = PAGE_W - M * 2;
    const indent = ctx.measureText(LEAD).width;
    const lines = [];
    let cur = LEAD;
    for (const s of owing) {
      const cand = cur + (cur === LEAD ? '' : SEP) + s.name;
      const room = lines.length ? maxW - indent : maxW;
      if (cur !== LEAD && ctx.measureText(cand).width > room) { lines.push(cur); cur = s.name; }
      else cur = cand;
    }
    lines.push(cur);
    ctx.fillStyle = 'rgba(150,44,34,0.78)';
    ctx.textAlign = 'left';
    lines.forEach((ln, i) => {
      const y = PAGE_H - 84 - (lines.length - 1 - i) * 21;
      const x = M + (i === 0 ? 0 : indent);
      const fittedOut = fitText(ctx, ln, maxW - (i === 0 ? 0 : indent), 15, 11, '700', FAM);
      ctx.fillText(typeof fittedOut === 'number' ? ln : fittedOut, x, y);
    });
    ctx.restore();
  }
  ctx.fillStyle = INK;
  ctx.font = '700 20px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  ctx.textAlign = 'left';
  /* the cover's footer is not an address either: the same debug string the street page had */
  ctx.fillText('BANDRA', M, PAGE_H - 58);
  ctx.fillStyle = FADED;
  ctx.font = '600 17px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('Bandra, on foot', PAGE_W - M, PAGE_H - 58);
  ctx.textAlign = 'left';
  return canvas;
}
