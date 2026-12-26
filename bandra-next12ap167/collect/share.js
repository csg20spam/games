/* share.js - the three share objects, 1080 by 1350, from data.
 *
 * The field list of each one is collection.json's own template, and the banned
 * list attached to it is enforced: a renderer here cannot draw a field the
 * template does not name, and no renderer draws a rating, a price, a percentage
 * of the whole city, a rank or a streak. The only joke is the layer's own line,
 * printed unedited.
 */

import { drawStreetFace, drawDishFace, drawHuntFace, assertShareFields } from './cardface.js';

export const SHARE_W = 1080;
export const SHARE_H = 1350;

function size(canvas) {
  canvas.width = SHARE_W;
  canvas.height = SHARE_H;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, SHARE_W, SHARE_H);
  return ctx;
}

/* a real PNG, from the canvas, with no server: the game hands this to a download,
   and the page shows it as an image so a phone can long-press and save it. */
export function toPNG(canvas) {
  return canvas.toDataURL('image/png');
}

export function shareUrl(base = location.origin + location.pathname.replace(/index\.html$/, ''), ref = '') {
  const clean = String(ref || '').replace(/[^a-z0-9]/gi, '').slice(0, 12).toLowerCase();
  return clean ? `${base}?from=${clean}` : base;
}

/* the street card: name, found of total, the pin map, the url */
export function renderStreetCard(canvas, { collection, save, streetId, url }) {
  const street = collection.street(streetId);
  if (!street) throw new Error('no such street: ' + streetId);
  const stamped = save.stamped();
  const prog = collection.streetProgress(streetId, stamped);
  const values = {
    street: prog.label,
    found: prog.found,
    total: prog.total,
    pin_map: prog.cards.map(c => ({ name: c.name, stamped: c.stamped })),
    url: url || shareUrl()
  };
  assertShareFields('street', collection.share.street_card, {
    street: values.street, found: values.found, total: values.total, pin_map: values.pin_map, url: values.url
  });
  const ctx = size(canvas);
  drawStreetFace(ctx, { w: SHARE_W, h: SHARE_H, values: { ...values, pins: values.pin_map } });
  return { kind: 'street', values: { street: values.street, found: values.found, total: values.total }, png: toPNG(canvas) };
}

/* the dish card: dish, place, street, the line unedited, the mark, the url */
export function renderDishCard(canvas, { collection, save, cardId, line, caption, url }) {
  const card = collection.card(cardId) || collection.hunt(cardId);
  if (!card) throw new Error('no such card: ' + cardId);
  const hunt = collection.isHunt(cardId) ? collection.hunt(cardId) : null;
  const values = {
    dish: card.dish || '',
    place: card.name || '',
    street: card.street || '',
    line: line || '',
    caption: caption || '',
    mark: hunt ? hunt.mark : '',
    url: url || shareUrl()
  };
  assertShareFields('dish', collection.share.dish_card, values);
  const ctx = size(canvas);
  drawDishFace(ctx, { w: SHARE_W, h: SHARE_H, values });
  return { kind: 'dish', values: { dish: values.dish, place: values.place, street: values.street }, png: toPNG(canvas) };
}

/* the hidden eight: a count, the names of the found ones, silhouettes for the
   rest, and never the list of the unfound ones or a hint. */
export function renderHuntCard(canvas, { collection, save, url }) {
  const stamped = save.stamped();
  const hunts = collection.huntList();
  const found = hunts.filter(h => stamped.has(h.id));
  const values = {
    found: found.length,
    total: hunts.length,
    marks: hunts.map(h => ({ found: stamped.has(h.id), name: h.name })),
    url: url || shareUrl()
  };
  assertShareFields('hidden_eight', collection.share.hidden_eight, {
    found: values.found, total: values.total, marks: values.marks, url: values.url
  });
  const ctx = size(canvas);
  drawHuntFace(ctx, { w: SHARE_W, h: SHARE_H, values });
  return { kind: 'hidden_eight', values: { found: values.found, total: values.total }, png: toPNG(canvas) };
}

/* the in-game slip uses the same face at 196 wide; this is the proof that one
   object serves both sizes */
export function renderSlip(canvas, { w = 196, h = 250, values }) {
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  drawDishFace(ctx, { w, h, values });
  return { w, h };
}

/* the run card: the whole street, 1080 by 1350, the collected cards laid out.
   This is the end-of-run object - the one a person screenshots - so it carries
   the cards themselves rather than a score: every slip he collected, the count,
   the street, and the link. */
export function renderRunCard(canvas, { cards, street = 'Linking Road', total = 7, url, note = '' }) {
  canvas.width = SHARE_W; canvas.height = SHARE_H;
  const ctx = canvas.getContext('2d');
  const W = SHARE_W, H = SHARE_H;
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#1d1a16'); bg.addColorStop(1, '#12100e');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

  const margin = 60, gap = 20;
  const cols = 3;
  const cellW = Math.floor((W - margin * 2 - gap * (cols - 1)) / cols);   // 306
  const cellH = 320;
  const gridTop = 235;

  /* head: the street, then the count on one line, then one sentence */
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#f3ebd8';
  ctx.font = '800 28px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(String(street).toUpperCase(), margin, 78);
  const big = String(cards.length);
  ctx.font = '800 96px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(big, margin, 172);
  const bigW = ctx.measureText(big).width;
  ctx.font = '700 34px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  ctx.fillStyle = '#a89c86';
  ctx.fillText('of ' + total + ' cards', margin + bigW + 14, 172);
  ctx.fillStyle = '#6f6555';
  ctx.font = '600 19px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(note || 'Every card on the street, one slip each.', margin, 208);

  /* the slips themselves: each one drawn at double size, measured, then cut to its
     own content the way the card in the game is cut, so no slip carries a band of
     empty paper. A run card is the one artefact that leaves the game. */
  const FASCIA = ['#8f2f24', '#1f5f5b', '#b06a1f', '#2d3f6b', '#5c6b2f', '#7a2f4f', '#25505f'];
  const off = document.createElement('canvas');
  const octx = off.getContext('2d');
  cards.forEach((c, i) => {
    const cx = margin + (i % cols) * (cellW + gap);
    const cy = gridTop + Math.floor(i / cols) * (cellH + gap);
    const W2 = cellW * 2, H2 = cellH * 2;
    off.width = W2; off.height = H2;
    octx.clearRect(0, 0, W2, H2);
    const values = {
      dish: c.dish || '', place: c.name || '', street: c.street || street,
      line: '', fare: c.fare == null ? 10 : c.fare,
      rows: [['VISIT', String(c.n || 1)]].concat(c.also ? [['ALSO', String(c.also)]] : []),
      bandLabel: c.name || '', fascia: FASCIA[i % FASCIA.length]
    };
    const m = drawDishFace(octx, { w: W2, h: H2, values });
    const need = Math.round(((m && m.bottom) || 0) + W2 * 0.30);
    const cut = Math.max(Math.round(W2 * 0.92), Math.min(H2, need));
    if (cut !== H2) { off.height = cut; octx.clearRect(0, 0, W2, cut); drawDishFace(octx, { w: W2, h: cut, values }); }
    const hCss = cut / 2;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 6;
    ctx.fillStyle = '#f3ebd8'; ctx.fillRect(cx, cy, cellW, hCss);
    ctx.restore();
    ctx.drawImage(off, 0, 0, W2, cut, cx, cy, cellW, hCss);
  });

  /* the eighth cell is the stamp: the street is done */
  const si = cards.length;
  if (si < cols * 3) {
    const cx = margin + (si % cols) * (cellW + gap);
    const cy = gridTop + Math.floor(si / cols) * (cellH + gap);
    ctx.save();
    ctx.translate(cx + cellW / 2, cy + cellH / 2);
    ctx.rotate(-0.06);
    ctx.strokeStyle = 'rgba(196,64,48,.85)'; ctx.lineWidth = 5;
    const bw = cellW * 0.86, bh = 96;
    ctx.strokeRect(-bw/2, -bh/2, bw, bh);
    ctx.lineWidth = 2; ctx.strokeRect(-bw/2 + 9, -bh/2 + 8, bw - 18, bh - 16);
    ctx.fillStyle = 'rgba(196,64,48,.92)';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '800 34px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    ctx.fillText('STREET DONE', 0, -4);
    ctx.font = '700 15px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    ctx.fillText(String(street).toUpperCase(), 0, 26);
    ctx.restore();
  }

  /* foot: the link, printed the way the other games print theirs */
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#f3ebd8';
  ctx.font = '700 22px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(url || shareUrl(), margin, H - 44);
  ctx.fillStyle = '#6f6555';
  ctx.font = '600 18px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('Bandra, on foot', W - margin, H - 44);
  ctx.textAlign = 'left';
  return { kind: 'run', count: cards.length, png: toPNG(canvas) };
}
