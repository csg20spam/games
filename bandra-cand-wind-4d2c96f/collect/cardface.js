/* cardface.js - one card face, drawn from data, at any size.
 *
 * The slip on the HUD is 196 px wide. The share card is 1080. They are the same
 * object at two sizes: every dimension here is a fraction of the width, so the
 * slip and the share card cannot drift apart. The share card adds the url and,
 * for a street, the pin map; it never adds a rating, a price, a rank, a streak
 * or a claim about the food - the field list comes from collection.json's own
 * template, and renderShare refuses to draw a field the template does not list.
 */

const PAPER = '#f3ebd8';
const INK = '#171717';
const MUTED = 'rgba(23,23,23,0.62)';
const STAMP = '#b03a2a';
const RULE = 'rgba(23,23,23,0.16)';

const f = (w, k) => Math.round(w * k * 100) / 100;

function tornTopPath(ctx, w, h, tear) {
  ctx.beginPath();
  ctx.moveTo(0, tear);
  const teeth = 26;
  for (let i = 0; i <= teeth; i++) {
    const x = (i / teeth) * w;
    const y = i % 2 === 0 ? 0 : tear;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
}

function wrap(ctx, text, maxW) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (const word of words) {
    const next = cur ? cur + ' ' + word : word;
    if (ctx.measureText(next).width > maxW && cur) { lines.push(cur); cur = word; }
    else cur = next;
  }
  if (cur) lines.push(cur);
  return lines;
}

/* the paper, shared by every face.
   A slip of printed paper, not a panel: a torn top edge, a die-cut bottom edge,
   a warm tone that is never pure white, grain that does not move between
   redraws, and a shadow with a little contact so it sits on something. */
function paperShape(ctx, w, h, tear) {
  ctx.beginPath();
  ctx.moveTo(0, tear);
  const teeth = 26;
  for (let i = 0; i <= teeth; i++) {
    const x = (i / teeth) * w;
    const y = i % 2 === 0 ? 0 : tear;
    ctx.lineTo(x, y);
  }
  /* the cut bottom: shallow, irregular, four notches */
  const cut = Math.max(1.5, h * 0.012);
  ctx.lineTo(w, h - cut * 0.4);
  ctx.lineTo(w - w * 0.18, h - cut);
  ctx.lineTo(w - w * 0.46, h - cut * 0.2);
  ctx.lineTo(w - w * 0.72, h);
  ctx.lineTo(w * 0.22, h - cut * 0.7);
  ctx.lineTo(0, h - cut * 0.3);
  ctx.closePath();
}

/* deterministic grain: the slip is redrawn on every fare tick, so a random
   speckle would crawl. Same width, same speckles. */
function grain(ctx, w, h, count, seed) {
  let s = seed >>> 0 || 1;
  const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  ctx.save();
  for (let i = 0; i < count; i++) {
    const x = rnd() * w, y = rnd() * h;
    const a = 0.012 + rnd() * 0.03;
    const r = 0.4 + rnd() * 1.1;
    ctx.fillStyle = rnd() > 0.55 ? `rgba(90,70,40,${a})` : `rgba(255,255,255,${a * 1.6})`;
    ctx.beginPath(); ctx.arc(x, y, r * Math.max(0.6, w / 300), 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function paper(ctx, w, h, tear) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.34)';
  ctx.shadowBlur = f(w, 0.05);
  ctx.shadowOffsetY = f(w, 0.018);
  paperShape(ctx, w, h, tear);
  ctx.fillStyle = PAPER;
  ctx.fill();
  ctx.restore();
  /* contact shadow: a thin dark line under the cut edge, so the slip is lying on
     something rather than floating in a div */
  ctx.save();
  ctx.globalAlpha = 0.20;
  ctx.strokeStyle = 'rgba(40,28,14,1)';
  ctx.lineWidth = Math.max(1, f(w, 0.006));
  ctx.beginPath(); ctx.moveTo(0, h - 0.5); ctx.lineTo(w, h - 0.5); ctx.stroke();
  ctx.restore();
  /* the paper itself: a warm edge falloff and the grain */
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, 'rgba(120,90,50,0.05)');
  g.addColorStop(0.5, 'rgba(255,255,255,0)');
  g.addColorStop(1, 'rgba(120,90,50,0.07)');
  ctx.save();
  paperShape(ctx, w, h, tear);
  ctx.clip();
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  grain(ctx, w, h, 90, Math.round(w * 7919));
  ctx.restore();
}

const font = (ctx, w, size, weight = 700, style = '') =>
  (ctx.font = `${style} ${weight} ${Math.round(w * size)}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`);

/* ---------- the dish face: the slip and the share card ----------
   Every position is a fraction of the width, and the vertical rhythm is a
   fraction of the height, so 196x250 and 1080x1350 are the same composition. */
export function drawDishFace(ctx, { w, h, values, theme = 'paper', under }) {
  const tear = f(w, 0.018);
  paper(ctx, w, h, tear);
  const pad = f(w, 0.062);
  /* a place with no published menu has no dish: then the place is the hero */
  const heroIsPlace = !values.dish && !!values.place;
  /* the shop's own colour, as a band across the head of the slip: the cheapest
     identity a 168 px card can carry, and the one thing that makes two cards
     from the same street look like they came from different shops */
  let headH = 0;
  if (values.fascia) {
    /* the band and the hero are measured in units of the width, not fractions of
       the height, so a slip that ends earlier does not rearrange its head */
    headH = f(w, 0.106);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, tear, w, headH);
    ctx.clip();
    ctx.fillStyle = values.fascia;
    ctx.fillRect(0, tear, w, headH);
    /* the band is printed, so it is slightly uneven at its lower edge */
    ctx.fillStyle = 'rgba(0,0,0,0.10)';
    ctx.fillRect(0, tear + headH - Math.max(1, h * 0.006), w, Math.max(1, h * 0.006));
    ctx.restore();
    /* the band carries the shop's own name: a shopboard is read from across the
       street, and the street is the small line in the body, said once */
    const bandText = values.bandLabel || (heroIsPlace ? values.street : values.place);
    if (bandText) {
      const label = String(bandText).toUpperCase();
      /* THE SHOP IS THE SECOND THING ON THE CARD, NOT A CAPTION ON IT. It was set at 0.046w
         (about 9 px on the 197 px slip) while the STREET - a fact about the block, and the same
         fact for most of the doors on it - took the first line of the body. At arm's length on a
         phone the card said one thing (the dish) and then a street; the shop, which is what makes
         this card different from the one next door, was the smallest text on the paper. So the
         band's type is the second weight on the card, after the hero and above the street. */
      let size = 0.062;
      /* the visit tag is measured first: the shop name shrinks to clear it, never under it */
      const visitTag = (values.visit && values.visit > 1) ? 'VISIT ' + values.visit : '';
      let tagW = 0;
      if (visitTag) { font(ctx, w, 0.038, 800); tagW = ctx.measureText(visitTag).width + f(w, 0.028); }
      font(ctx, w, size, 800);
      let guard = 0;
      while (ctx.measureText(label).width > w - pad * 2 - tagW && size > 0.030 && guard++ < 30) {
        size -= 0.002;
        font(ctx, w, size, 800);
      }
      if (ctx.measureText(label).width <= w - pad * 2 - tagW) {
        ctx.fillStyle = values.fasciaInk || 'rgba(255,255,255,0.94)';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, pad, tear + headH * 0.52);
        /* WHAT A REPEAT COLLECTION CHANGES, AND IT IS THE ONLY THING IT CHANGES: the count. A
           first visit and a fifth look the same object because the paper prints the same
           dish, shop and street; the visit number is the one fact that is different, so it is
           the one fact the band carries, hard right, at the weight of the shop's own label
           rather than as a footnote. Nothing else on the card moves for a repeat. */
        if (visitTag) {
          font(ctx, w, 0.038, 800);
          ctx.textAlign = 'right';
          ctx.fillStyle = values.fasciaInk || 'rgba(255,255,255,0.94)';
          ctx.fillText(visitTag, w - pad, tear + headH * 0.52);
          ctx.textAlign = 'left';
        }
        ctx.textBaseline = 'alphabetic';
      }
    }
  }
  /* ink that goes UNDER the type: the stamp is pressed into the paper, so the
     type sits on top of it and the ink sits on top of nothing */
  if (typeof under === 'function') under(ctx, w, h);
  const right = w - pad;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';

  const hero = values.dish || values.place || '';
  let heroBaseY = f(w, 0.144) + headH + f(w, 0.094);
  if (hero) {
    let size = w < 260 ? 0.094 : 0.105;
    let lines = [];
    for (let i = 0; i < 12; i++) {
      font(ctx, w, size, 800);
      lines = wrap(ctx, hero, right - pad);
      if (lines.length <= 2 || size < 0.06) break;
      size -= 0.006;
    }
    font(ctx, w, size, 800);
    ctx.fillStyle = INK;
    let y = f(w, 0.144) + headH + f(w, size);
    for (const line of lines) {
      ctx.fillText(line, pad, y);
      heroBaseY = y;
      y += f(w, size * 1.06);
    }
  }

  /* the body flows from the top, under the band, the way a till prints: header,
     items, total. The fare is pinned to the bottom band and whatever slack is
     left sits between the last line and the fare, at the foot of the paper -
     never as a hole in the middle of the card, which is where the eye starts */
  font(ctx, w, 0.048, 500, 'italic');
  const lineLines = values.line ? wrap(ctx, values.line, right - pad) : [];
  const RULE_GAP = f(w, 0.03), RULE_H = f(w, 0.012);
  const captionLines = values.caption ? wrap(ctx, values.caption, right - pad) : [];
  const captionH = captionLines.length * f(w, 0.05);
  /* a repeat visit is a receipt: a till prints lines, not air. Each row is a
     label on the left and a value hard right, the way a paper till sets them */
  const rows = (Array.isArray(values.rows) ? values.rows : [])
    .filter(r => r && r[0] && r[1] != null && r[1] !== '')
    .map(r => [String(r[0]), String(r[1])]);
  let LINE_STEP = f(w, 0.062), LINE_LEAD = f(w, 0.052), ROW_STEP = f(w, 0.078);
  const ROW_LEAD = f(w, 0.050);
  /* the fare is set on a baseline low on the paper and its cap rises ~0.09w, so
     the body has to clear that, not the baseline */
  const bottomBand = (values.fare != null ? f(w, 0.219) : f(w, 0.144)) + f(w, 0.03);
  const limit = h - bottomBand;
  const need = () =>
    (values.line ? RULE_GAP + RULE_H + LINE_LEAD + (lineLines.length - 1) * LINE_STEP : 0) +
    (rows.length ? RULE_GAP + RULE_H + ROW_LEAD + (rows.length - 1) * ROW_STEP : 0);

  let y = Math.round(heroBaseY + f(w, 0.075));
  if (values.street) {
    /* the street is printed as the data gives it, house numbers and all: no
       stripping and no short form. A long one wraps to two lines and shrinks
       before it would run off the paper. */
    let ssize = 0.038;   /* third order: the street is the same fact for most of the block */
    let stLines = [];
    for (let i = 0; i < 7; i++) {
      font(ctx, w, ssize, 500);
      stLines = wrap(ctx, values.street, right - pad);
      if (stLines.length <= 2 || ssize <= 0.032) break;
      ssize -= 0.002;
    }
    ctx.fillStyle = MUTED;
    for (const ln of stLines) {
      ctx.fillText(ln, pad, y);
      y += f(w, 0.05);
    }
  }
  /* a caption, when the data has one. No caption, no line: never a placeholder. */
  if (values.caption) {
    font(ctx, w, 0.042, 500);
    ctx.fillStyle = 'rgba(23,23,23,0.78)';
    for (const line of wrap(ctx, values.caption, right - pad)) {
      y += f(w, 0.05);
      ctx.fillText(line, pad, y);
    }
  }
  /* if the body would run into the fare, the leading tightens before anything is
     dropped: a card that overflows its own paper is a bug, and a shorter line
     height still reads as a till */
  if (y + need() > limit) {
    const k = Math.max(0.6, (limit - y) / Math.max(1, need()));
    LINE_STEP *= k; LINE_LEAD *= k; ROW_STEP *= k;
  }

  if (values.line) {
    y += RULE_GAP;
    ctx.strokeStyle = 'rgba(23,23,23,0.30)';
    ctx.lineWidth = Math.max(1, f(w, 0.005));
    ctx.beginPath(); ctx.moveTo(pad, y); ctx.lineTo(right, y); ctx.stroke();
    font(ctx, w, 0.048, 500, 'italic');
    ctx.fillStyle = 'rgba(23,23,23,0.90)';
    let ly = y + RULE_H + LINE_LEAD;
    for (const line of lineLines) {
      ctx.fillText(line, pad, ly);
      ly += LINE_STEP;
    }
    /* the cursor has to move past the joke, or a till block underneath it prints
       on top of the writing */
    y = ly - LINE_STEP;
  }

  if (rows.length) {
    y += RULE_GAP;
    ctx.strokeStyle = 'rgba(23,23,23,0.30)';
    ctx.lineWidth = Math.max(1, f(w, 0.005));
    ctx.beginPath(); ctx.moveTo(pad, y); ctx.lineTo(right, y); ctx.stroke();
    let ry = y + RULE_H + ROW_LEAD;
    for (const [label, value] of rows) {
      /* a long item name shrinks to clear its own value rather than colliding
         with it: the label never runs under the number */
      font(ctx, w, 0.046, 700);
      ctx.textAlign = 'right';
      const valueW = ctx.measureText(value).width;
      ctx.textAlign = 'left';
      const avail = (right - pad) - valueW - f(w, 0.055);
      let size = 0.046;
      let text = label.toUpperCase();
      while (ctx.measureText(text).width > avail && size > 0.030) {
        size -= 0.002;
        font(ctx, w, size, 700);
      }
      /* a street too long even at the floor ends in an ellipsis: it may never
         run under its own value */
      if (ctx.measureText(text).width > avail) {
        while (text.length > 4 && ctx.measureText(text + '\u2026').width > avail) text = text.slice(0, -1);
        text += '\u2026';
      }
      ctx.fillStyle = 'rgba(23,23,23,0.62)';
      ctx.fillText(text, pad, ry);
      font(ctx, w, 0.046, 700);
      ctx.textAlign = 'right';
      ctx.fillStyle = INK;
      ctx.fillText(value, right, ry);
      ctx.textAlign = 'left';
      ry += ROW_STEP;
    }
    /* the cursor ends on the last row, so the paper can be cut to it */
    y = ry - ROW_STEP;
  }

  if (values.fare != null) {
    /* a fare with no word on it is a score. The word is the game's own: the save
       counts fares, so the paper says FARE */
    /* THE FARE IS A SCORE, NOT THE CARD'S SECOND LINE. At 0.09w it was the second-largest thing
       on the paper, bigger than the shop's own name, so a card for a 10-fare said +10 louder
       than it said where you got it. It keeps the bottom band and the ink, at the weight of a
       total on a till rather than a headline. */
    font(ctx, w, 0.062, 800);
    ctx.fillStyle = INK;
    ctx.textAlign = 'right';
    const num = `+${values.fare}`;
    /* THE FARE RIDES WITH THE CONTENT, NOT WITH THE PAPER'S EDGE. Measured on the real renderer:
       a repeat card's content ends 58 canvas px higher than a first visit's (no joke line), but the
       fare was pinned to the cut edge (h - 0.119w) and the bottom padding is a fixed w * 0.30, so
       the slack all landed between the last till row and the FARE - 62 CSS px on a repeat against
       41 on a first visit, which is the "hole where the joke used to be". Pinning the fare to the
       content closes it on a repeat and leaves a first visit untouched, because that card's content
       already sits below the ceiling. */
    const fareY = Math.min(h - f(w, 0.119), y + f(w, 0.118));
    ctx.fillText(num, right, fareY);
    const numW = ctx.measureText(num).width;
    font(ctx, w, 0.032, 800);
    ctx.fillStyle = 'rgba(23,23,23,0.62)';
    ctx.fillText('FARE', right - numW - f(w, 0.03), fareY);
    ctx.textAlign = 'left';
  }

  if (values.garage) {
    font(ctx, w, 0.042, 700);
    ctx.fillStyle = '#7a5a00';
    ctx.fillText(values.garage, pad, h - f(w, 0.119));
  }

  if (values.url) {
    font(ctx, w, 0.032, 500);
    ctx.fillStyle = MUTED;
    ctx.fillText(values.url, pad, h - f(w, 0.03));
  }
  /* the lowest line of the body: the caller sizes the paper to this plus the
     fare band, so the card is exactly as long as what is printed on it */
  return { bottom: y };
}

/* ---------- the street face: name, found of total, the pin map ---------- */
export function drawStreetFace(ctx, { w, h, values }) {
  const tear = f(w, 0.018);
  paper(ctx, w, h, tear);
  const pad = f(w, 0.062);
  const right = w - pad;
  ctx.textBaseline = 'alphabetic';

  font(ctx, w, 0.04, 700);
  ctx.fillStyle = MUTED;
  ctx.fillText('S T R E E T', pad, h * 0.085);

  let y = h * 0.085 + f(w, 0.1);
  let size = 0.105;
  let lines = [];
  for (let i = 0; i < 10; i++) {
    font(ctx, w, size, 800);
    lines = wrap(ctx, values.street, right - pad);
    if (lines.length <= 2 || size < 0.06) break;
    size -= 0.006;
  }
  font(ctx, w, size, 800);
  ctx.fillStyle = INK;
  for (const line of lines) { ctx.fillText(line, pad, y); y += f(w, size * 1.06); }

  y = h * 0.36;
  font(ctx, w, 0.095, 800);
  ctx.fillStyle = INK;
  ctx.fillText(`${values.found} of ${values.total}`, pad, y);
  font(ctx, w, 0.042, 600);
  ctx.fillStyle = MUTED;
  ctx.fillText('places on this street', pad, y + f(w, 0.052));

  /* the pin map: one pin per card on the street, lit when stamped */
  const pins = values.pins || [];
  const cols = Math.min(6, Math.max(3, Math.ceil(Math.sqrt(pins.length))));
  const cell = Math.min(f(w, 0.115), (right - pad) / cols - f(w, 0.014));
  const gap = f(w, 0.014);
  const top = h * 0.52;
  for (let i = 0; i < pins.length; i++) {
    const p = pins[i];
    const cx = pad + (i % cols) * (cell + gap);
    const cy = top + Math.floor(i / cols) * (cell + gap);
    if (p.stamped) {
      ctx.fillStyle = INK;
      ctx.fillRect(cx, cy, cell, cell);
    } else {
      ctx.strokeStyle = 'rgba(23,23,23,0.22)';
      ctx.lineWidth = Math.max(1, f(w, 0.004));
      ctx.strokeRect(cx, cy, cell, cell);
    }
  }

  if (values.url) {
    font(ctx, w, 0.032, 500);
    ctx.fillStyle = MUTED;
    ctx.fillText(values.url, pad, h - f(w, 0.03));
  }
}

/* ---------- the hidden eight: a count, and only a count ---------- */
export function drawHuntFace(ctx, { w, h, values }) {
  const tear = f(w, 0.018);
  paper(ctx, w, h, tear);
  const pad = f(w, 0.062);
  const right = w - pad;
  ctx.textBaseline = 'alphabetic';

  font(ctx, w, 0.04, 700);
  ctx.fillStyle = MUTED;
  ctx.fillText('D H O O N D H   K E   M I L A', pad, h * 0.085);

  font(ctx, w, 0.17, 800);
  ctx.fillStyle = INK;
  ctx.fillText(`${values.found} / ${values.total}`, pad, h * 0.235);

  font(ctx, w, 0.042, 600);
  ctx.fillStyle = MUTED;
  ctx.fillText('found by looking, not by driving past', pad, h * 0.285);

  /* the names of the found ones; silhouettes for the rest. Never the unfound
     names, never a hint - that is the template's ban, not a style choice. */
  const cols = 2;
  const colW = (right - pad - f(w, 0.03)) / cols;
  const rowH = f(w, 0.1);
  const top = h * 0.38;
  values.marks.forEach((m, i) => {
    const cx = pad + (i % cols) * (colW + f(w, 0.03));
    const cy = top + Math.floor(i / cols) * (rowH + f(w, 0.02));
    if (m.found) {
      ctx.fillStyle = INK;
      font(ctx, w, 0.046, 800);
      const lines = wrap(ctx, m.name, colW);
      ctx.fillText(lines[0], cx, cy + rowH * 0.62);
    } else {
      ctx.fillStyle = 'rgba(23,23,23,0.13)';
      ctx.fillRect(cx, cy + rowH * 0.22, colW * 0.78, rowH * 0.44);
    }
  });

  if (values.url) {
    font(ctx, w, 0.032, 500);
    ctx.fillStyle = MUTED;
    ctx.fillText(values.url, pad, h - f(w, 0.03));
  }
}

/* ---------- the template guard ---------- */
export function allowedFields(template) {
  return (template.fields || []).map(x => x.name);
}

export function assertShareFields(kind, template, values) {
  /* caption is the one field a card may carry that the template does not have to
     list, because it is a column of the data rather than a choice this renderer
     makes. Everything else must be named by the template. */
  const allowed = allowedFields(template).concat(['caption']);
  const used = Object.keys(values).filter(k => values[k] != null);
  const extra = used.filter(k => !allowed.includes(k));
  if (extra.length) throw new Error(`${kind} share would draw fields the template does not list: ${extra.join(', ')}`);
  return true;
}

export const FACE = { paper: PAPER, ink: INK, muted: MUTED, stamp: STAMP };
