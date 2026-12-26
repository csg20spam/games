// boards.mjs - the shop's own name on the shop's own fascia.
// One quad per door, one atlas of names, UVs taken from the placement spec.
// 24 doors plus 4 blank cover panels: inside the build's tile window, passed the board test, and NOT already
// named by the shipped shopfront module - Guru Kripa (BDR-067) carries its own board
// from shopfront.mjs on the same fascia, and a second name there is a double print.
// Nothing here invents a claim: the only text drawn is the shop's name and, where a
// photograph of the real board shows it, that board's Devanagari.
//
// DEVANAGARI PROVENANCE, corrected 22 Dec 21:50 after an audit of the source.
// A dev string goes on a board only when a photograph of that shop's own board shows it,
// with the photograph and the date recorded here. Nothing else qualifies: not a map tag,
// not a transliteration, not a name in the right script from a different source.
//
// ONE BOARD HERE CARRIES DEVANAGARI, and it is the only one with a photograph behind it:
//   BDR-004 ELCO  एल्को  - Indian Express, 27 Sep 2025, photograph by Akash Patil, read at
//   1024 px. The fascia reads ELCO with PANI PURI CENTER | VEG. RESTAURANT; the return face
//   reads एल्को with पाणीपुरी सेंटर | वेज रेस्टॉरेंट. Armed 22 Dec 22:00 and read back off a
//   frame from its own stand: एल्को above ELCO, both legible at 3.5 m.
//
// EVERY OTHER BOARD IS LATIN, and that is the audited answer rather than an omission. Two
// earlier builds carried कॉपर चिमनी on BDR-068 and पर्शियन दरबार on BDR-094 on the strength
// of a Devanagari name delivered for those shops. On audit that name's source is an
// OpenStreetMap name:mr tag (node/12926036241 and node/12853058852), NOT a photograph of
// either fascia, and the placement spec this module was built from records
// devanagari: null, devanagari_status: "not_in_data" for both. A map tag is a written name,
// not a reading of the board, so both went Latin-only at 21:50 on 22 Dec. If a photograph
// of either fascia turns up, put the string back and record the photograph beside it here.

// FITTING A QUAD, the rule this module learned three times tonight: the source winding
// cannot tell you which side the street is on, and a normal returned by a ray-cast from
// the pavement points INTO the building as often as out of it. Take the normal from the
// quad's own winding, order the corners so that (b-a) x (d-a) points at that door's own
// stand point, and offset the quad OUTWARD by 3 cm along that normal. Get it wrong and the
// board sits inside the wall and renders as nothing, with no error anywhere - the only
// symptom is a bare fascia in a frame.
//
const DOORS = [
  { id: 'BDR-004', name: 'ELCO', bakedName: false, dev: 'एल्को', street: 'Hill Road', w: 4.600, h: 0.820, stand: [-142.97, 679.83], quad: [[-145.692, 2.210, 676.393], [-141.112, 2.210, 675.969], [-141.112, 3.030, 675.969], [-145.692, 3.030, 676.393]] },
  { id: 'BDR-055', name: 'Dessertaria', bakedName: false, dev: '', street: 'Linking Road', w: 4.004, h: 0.757, stand: [235.830, 218.900], quad: [[238.455, 2.255, 223.448], [238.625, 2.255, 219.447], [238.625, 3.012, 219.447], [238.455, 3.012, 223.448]] },
  { id: 'BDR-063', name: 'Kuuraku', bakedName: false, dev: '', street: 'Swami Vivekanand Road', w: 1.417, h: 0.845, stand: [271.830, 128.650], quad: [[262.305, 2.452, 127.661], [262.490, 2.452, 126.256], [262.490, 3.297, 126.256], [262.305, 3.297, 127.661]] },
  { id: 'BDR-064', name: 'Seasee', bakedName: false, dev: '', street: 'Swami Vivekanand Road', w: 1.416, h: 0.845, stand: [271.980, 124.120], quad: [[262.529, 2.452, 125.959], [262.714, 2.452, 124.555], [262.714, 3.297, 124.555], [262.529, 3.297, 125.959]] },
  { id: 'BDR-068', name: 'Copper Chimney', bakedName: false, dev: '', street: 'Linking Road', w: 5.330, h: 0.786, stand: [199.14, 120.29], quad: [[203.275, 2.321, 121.746], [203.805, 2.321, 116.442], [203.805, 3.107, 116.442], [203.275, 3.107, 121.746]] },
  { id: 'BDR-079', name: 'Hakkasan', bakedName: false, dev: '', street: 'Waterfield Road', w: 3.105, h: 1.023, stand: [-12.490, 150.530], quad: [[-0.978, 2.845, 148.646], [-1.142, 2.845, 151.747], [-1.142, 3.868, 151.747], [-0.978, 3.868, 148.646]] },
  { id: 'BDR-094', name: 'Persian Darbar', bakedName: true, dev: '', street: 'Linking Road', w: 4.333, h: 0.698, stand: [230.030, 203.310], quad: [[234.669, 2.124, 202.348], [236.219, 2.124, 206.395], [236.219, 2.822, 206.395], [234.669, 2.822, 202.348]] },
  { id: 'BDR-103', name: 'Tavaa Restaurant', bakedName: true, dev: '', street: '24th Road', w: 4.027, h: 0.727, stand: [-218.650, 260.700], quad: [[-216.297, 2.190, 261.042], [-216.723, 2.190, 265.046], [-216.723, 2.917, 265.046], [-216.297, 2.917, 261.042]] },
  { id: 'BDR-108', name: 'Bora Bora', bakedName: false, dev: '', street: 'RK Patkar Marg', w: 1.913, h: 0.845, stand: [-18.550, -17.100], quad: [[-22.942, 2.452, -14.496], [-24.845, 2.452, -14.694], [-24.845, 3.297, -14.694], [-22.942, 3.297, -14.496]] },
  { id: 'BDR-109', name: 'GOH JIA TING', bakedName: false, dev: '', street: 'RK Patkar Marg', w: 1.913, h: 0.845, stand: [-22.650, -17.270], quad: [[-25.143, 2.452, -14.725], [-27.046, 2.452, -14.923], [-27.046, 3.297, -14.923], [-25.143, 3.297, -14.725]] },
  { id: 'BDR-113', name: 'Masa Bakery Bandra', bakedName: false, dev: '', street: '36th Road', w: 3.701, h: 0.727, stand: [253.490, -201.090], quad: [[263.248, 2.190, -197.449], [263.332, 2.190, -193.749], [263.332, 2.917, -193.749], [263.248, 2.917, -197.449]] },
  { id: 'BDR-119', name: 'Bombay Coffee House', bakedName: false, dev: '', street: 'Waterfield Road', w: 4.733, h: 1.111, stand: [20.000, -150.400], quad: [[31.479, 3.042, -153.555], [32.002, 3.042, -158.259], [32.002, 4.153, -158.259], [31.479, 4.153, -153.555]] },
  { id: 'BDR-125', name: 'Doner Shack', bakedName: false, dev: '', street: 'Waterfield Road', w: 4.634, h: 1.111, stand: [24.200, -169.200], quad: [[32.180, 3.042, -160.455], [32.701, 3.042, -165.059], [32.701, 4.153, -165.059], [32.180, 4.153, -160.455]] },
  { id: 'BDR-127', name: 'Eat Around the Corner', bakedName: false, dev: '', street: '24th Road', w: 4.873, h: 0.727, stand: [-179.870, -40.620], quad: [[-184.397, 2.190, -50.845], [-185.184, 2.190, -46.036], [-185.184, 2.917, -46.036], [-184.397, 2.917, -50.845]] },
  { id: 'BDR-198', name: 'The Bar Stock Exchange', bakedName: true, dev: '', street: '33rd Road', w: 4.800, h: 1.082, stand: [-41.170, -383.310], quad: [[-42.250, 2.976, -385.540], [-47.050, 2.976, -385.540], [-47.050, 4.058, -385.540], [-42.250, 4.058, -385.540]] },
  { id: 'BDR-235', name: 'Vietnom Mumbai', bakedName: false, dev: '', street: "23rd Road (St. Theresa's Road)", w: 4.944, h: 0.905, stand: [-127.900, -425.530], quad: [[-132.584, 2.583, -432.045], [-133.197, 2.583, -427.140], [-133.197, 3.488, -427.140], [-132.584, 3.488, -432.045]] },
  { id: 'BDR-042', name: "Merwans Cake Shop", bakedName: true, dev: '', street: "Gurunanak Marg", w: 3.371, h: 1.037, stand: [382.350, 416.630], quad: [[384.860, 2.916, 413.931], [386.924, 2.916, 416.596], [386.924, 3.953, 416.596], [384.860, 3.953, 413.931]] },
  { id: 'BDR-075', name: "Maaji's Foods", bakedName: false, dev: '', street: "General Arun Kumar Vaidya Marg", w: 3.113, h: 0.846, stand: [-269.880, 991.490], quad: [[-274.728, 2.452, 987.906], [-271.977, 2.452, 986.444], [-271.977, 3.298, 986.444], [-274.728, 3.298, 987.906]] },
  { id: 'BDR-239', name: "Pomodoro", bakedName: false, dev: '', street: "Padmashree Mohammed Rafi Marg (16th Road)", w: 1.724, h: 0.901, stand: [-366.650, -266.640], quad: [[-365.421, 2.585, -269.723], [-365.550, 2.585, -268.004], [-365.550, 3.486, -268.004], [-365.421, 3.486, -269.723]] },
  { id: 'BDR-242', name: "Tamari", bakedName: false, dev: '', street: "Padmashree Mohammed Rafi Marg (16th Road)", w: 1.724, h: 0.901, stand: [-366.320, -272.070], quad: [[-365.250, 2.585, -272.004], [-365.379, 2.585, -270.284], [-365.379, 3.486, -270.284], [-365.250, 3.486, -272.004]] },
  { id: 'BDR-258', name: "Bombay Brioche", bakedName: false, dev: '', street: "Padmashree Mohammed Rafi Marg (16th Road)", w: 1.691, h: 0.846, stand: [-365.130, -337.310], quad: [[-363.379, 2.452, -341.190], [-363.350, 2.452, -339.499], [-363.350, 3.298, -339.499], [-363.379, 3.298, -341.190]] },
  { id: 'BDR-260', name: "Chocolateria San Churro", bakedName: false, dev: '', street: "Padmashree Mohammed Rafi Marg (16th Road)", w: 1.691, h: 0.846, stand: [-365.110, -342.810], quad: [[-363.421, 2.452, -343.684], [-363.392, 2.452, -341.993], [-363.392, 3.298, -341.993], [-363.421, 3.298, -343.684]] },
  { id: 'BDR-261', name: "Kunafa World", bakedName: false, dev: '', street: "Padmashree Mohammed Rafi Marg (16th Road)", w: 1.691, h: 0.846, stand: [-365.090, -346.110], quad: [[-363.450, 2.452, -345.399], [-363.421, 2.452, -343.708], [-363.421, 3.298, -343.708], [-363.450, 3.298, -345.399]] },
  { id: 'BDR-267', name: "Sixteen 33", bakedName: false, dev: '', street: "Padmashree Mohammed Rafi Marg (16th Road)", w: 3.526, h: 0.764, stand: [-376.110, -363.780], quad: [[-378.722, 2.254, -359.872], [-378.550, 2.254, -363.398], [-378.550, 3.018, -363.398], [-378.722, 3.018, -359.872]] },
  { id: 'BDR-042-C3', name: "", bakedName: true, dev: '', street: "Gurunanak Marg", w: 3.920, h: 2.260, stand: [382.350, 416.630], quad: [[384.884, 1.690, 413.912], [387.284, 1.690, 417.012], [387.284, 3.950, 417.012], [384.884, 3.950, 413.912]] },
  { id: 'BDR-094-C4', name: "", bakedName: true, dev: '', street: "Linking Road", w: 5.030, h: 1.565, stand: [230.030, 203.310], quad: [[234.581, 1.260, 202.007], [236.381, 1.260, 206.707], [236.381, 2.825, 206.707], [234.581, 2.825, 202.007]] },
  { id: 'BDR-103-C3', name: "", bakedName: true, dev: '', street: "24th Road", w: 4.730, h: 1.615, stand: [-218.650, 260.700], quad: [[-216.220, 1.300, 260.698], [-216.720, 1.300, 265.398], [-216.720, 2.915, 265.398], [-216.220, 2.915, 260.698]] },
  { id: 'BDR-198-C3', name: "", bakedName: true, dev: '', street: "33rd Road", w: 5.500, h: 3.320, stand: [-41.170, -383.310], quad: [[-47.400, 1.060, -385.580], [-41.900, 1.060, -385.580], [-41.900, 4.380, -385.580], [-47.400, 4.380, -385.580]] },
];

/* THE COVERS RULE IS A FIELD, NOT A LIST OF FOUR JUDGEMENTS. Every entry says whether the door
 * it stands on already carries a baked shop-name panel on its own fascia band; a cover panel
 * exists iff that is true, and the two are checked against each other here rather than trusted.
 * Sixteen 33 is the case that proved the need - it was given a cover and had it taken away
 * inside one session, because "does this fascia already say a name" was a judgement nobody
 * could re-run. The values come from the fascia frames of 66, measured as the board's centroid
 * against the nearest baked shopfront panel inside the board's own height band: 0.98 m away and
 * 0.5 m BELOW for Sixteen 33, so no; directly under the board at the same width for Persian
 * Darbar, so yes. Re-run that measurement and this guard tells you if a value has drifted. */
{
  const COVERS = DOORS.filter(d => /-C\d+$/.test(d.id));
  for (const c of COVERS) {
    const base = DOORS.find(d => c.id.startsWith(d.id + '-C'));
    if (!base) throw new Error('boards.mjs: cover ' + c.id + ' stands on no door');
    if (!base.bakedName) throw new Error('boards.mjs: cover ' + c.id + ' on ' + base.id + ', which says its fascia carries no baked name');
  }
  for (const d of DOORS) {
    if (!d.bakedName) continue;
    if (/-C\d+$/.test(d.id)) continue;   /* a cover is the consequence, not a door to be covered */
    const n = COVERS.filter(c => c.id.startsWith(d.id + '-C')).length;
    if (n !== 1) throw new Error('boards.mjs: ' + d.id + ' says bakedName but has ' + n + ' cover panels');
  }
}


// No shop's colours are sourced. These are palette assignments, not the shops' real
// colours, spread by a stable hash so neighbours do not repeat: 7 grounds, cream ink on
// the dark ones, near-black on the light ones.
const GROUNDS = [
  { bg: '#12351f', ink: '#f2e6c2', rule: '#c9b478' },   // deep green
  { bg: '#5b1d18', ink: '#f4e3b8', rule: '#d8a06a' },   // maroon
  { bg: '#b98a2e', ink: '#241a0c', rule: '#f0dcae' },   // mustard
  { bg: '#e9dcb4', ink: '#2b2620', rule: '#8a6b3a' },   // cream
  { bg: '#23262b', ink: '#f0e6cf', rule: '#9aa0a6' },   // charcoal
  { bg: '#1d3a5c', ink: '#eef0e8', rule: '#b8c6d6' },   // enamel blue
  { bg: '#a52a1e', ink: '#f7ecd6', rule: '#e8c07a' },   // post-office red
];

function hash32(s){
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++){ h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h >>> 0;
}

const LAT = '"DejaVu Sans", Arial, sans-serif';
const DEV = '"Noto Sans Devanagari", "Nirmala UI", "DejaVu Sans", sans-serif';

function fitText(g, text, maxW, startPx, font, spacing){
  let px = startPx;
  for (let i = 0; i < 60; i++){
    g.font = (font.bold ? 'bold ' : '') + px + 'px ' + font.family;
    if ('letterSpacing' in g) g.letterSpacing = (spacing || 0) + 'px';
    if (g.measureText(text).width <= maxW) break;
    px -= Math.max(1, Math.round(px * 0.06));
    if (px < 10) break;
  }
  return px;
}

function drawBoard(g, d, x0, y0, w, h, pal, variant, style){
  // ground
  g.fillStyle = pal.bg;
  g.fillRect(x0, y0, w, h);
  // a little uneven paint, so 16 boards do not look like 16 rectangles of flat fill
  const mott = g.createLinearGradient(x0, y0, x0 + w, y0 + h);
  mott.addColorStop(0, 'rgba(255,255,255,0.06)');
  mott.addColorStop(0.55, 'rgba(255,255,255,0)');
  mott.addColorStop(1, 'rgba(0,0,0,0.10)');
  g.fillStyle = mott;
  g.fillRect(x0, y0, w, h);

  g.textBaseline = 'middle';
  // layout axes, so fifteen boards are not fifteen copies of one layout: the
  // alignment, the weight, whether there is a rule, and whether there is a painted
  // border all come off the board's own hash. Every combination is a shape you see
  // painted on a Bandra shopfront.
  const st = style % 4;
  const align = st === 2 ? 'left' : 'center';
  const withRule = st !== 1;
  const withBorder = st === 0 || st === 1;
  const boldName = st !== 3;
  const track = st === 1 ? 0.060 : st === 2 ? 0.020 : st === 3 ? 0.045 : 0.035;
  g.textAlign = align;

  const padX = Math.round(h * 0.16);
  const maxW = w - padX * 2;
  const cx = x0 + w / 2;

  if (variant === 'dev' && d.dev){
    // Devanagari above, Latin under it, the way a Bandra board is painted
    const devPx = fitText(g, d.dev, maxW, Math.round(h * 0.44), { family: DEV, bold: true }, 0);
    g.fillStyle = pal.ink;
    g.font = 'bold ' + devPx + 'px ' + DEV;
    g.fillText(d.dev, cx, y0 + h * 0.34);
    const latPx = fitText(g, d.name.toUpperCase(), maxW, Math.round(h * 0.24), { family: LAT, bold: true }, Math.round(h * 0.03));
    g.font = 'bold ' + latPx + 'px ' + LAT;
    if ('letterSpacing' in g) g.letterSpacing = Math.round(h * 0.03) + 'px';
    g.fillText(d.name.toUpperCase(), cx, y0 + h * 0.74);
  } else if (variant === 'two'){
    // first word large, the rest smaller under it
    const sp = d.name.indexOf(' ');
    const a = d.name.slice(0, sp), b = d.name.slice(sp + 1);
    const aPx = fitText(g, a.toUpperCase(), maxW, Math.round(h * 0.40), { family: LAT, bold: true }, 0);
    g.fillStyle = pal.ink;
    g.font = 'bold ' + aPx + 'px ' + LAT;
    g.fillText(a.toUpperCase(), align === 'left' ? x0 + padX : cx, y0 + h * 0.33);
    const bPx = fitText(g, b, maxW, Math.round(h * 0.26), { family: LAT, bold: false }, Math.round(h * 0.02));
    g.font = bPx + 'px ' + LAT;
    if ('letterSpacing' in g) g.letterSpacing = Math.round(h * 0.02) + 'px';
    g.fillText(b, align === 'left' ? x0 + padX : cx, y0 + h * 0.70);
  } else {
    // one line, with the tracking and the rule the board's style asks for
    const txt = d.name.toUpperCase();
    const px = fitText(g, txt, maxW, Math.round(h * 0.46), { family: LAT, bold: boldName }, Math.round(h * track));
    g.fillStyle = pal.ink;
    g.font = (boldName ? 'bold ' : '') + px + 'px ' + LAT;
    if ('letterSpacing' in g) g.letterSpacing = Math.round(h * track) + 'px';
    const tx = align === 'left' ? x0 + padX : cx;
    g.fillText(txt, tx, y0 + h * 0.46);
    if (withRule){
      g.fillStyle = pal.rule;
      // under the name itself when the board is left-aligned, under the whole board otherwise
      const rw = align === 'left'
        ? Math.min(maxW, Math.max(w * 0.30, g.measureText(txt).width))
        : w * 0.64;
      const rx = align === 'left' ? tx : x0 + w * 0.18;
      g.fillRect(rx, y0 + h * 0.74, rw, Math.max(2, Math.round(h * 0.035)));
    }
  }

  // frame: some boards have a painted border, some do not
  if (withBorder){
    g.strokeStyle = pal.rule;
    g.lineWidth = Math.max(2, Math.round(h * 0.045));
    g.strokeRect(x0 + w * 0.02, y0 + h * 0.05, w * 0.96, h * 0.90);
  }
}

function makeAtlas(THREE){
  const COLS = 4, ROWS = 8, TW = 512, TH = 128;   // 2048x1024 = 8.39 MB, 32 cells for 28 entries (24 boards + 4 cover panels), 4 spare.
  // A runtime canvas: this is GPU memory, not download. The build's wall is the payload.
  const cv = document.createElement('canvas');
  // a cell index past the grid draws at y >= canvas height and is clipped away with no
  // error and no symptom except a blank board. Fail loudly instead.
  if (DOORS.length > COLS * ROWS)
    throw new Error('boards.mjs: ' + DOORS.length + ' boards but the atlas holds only ' + (COLS * ROWS) + ' cells');
  cv.width = COLS * TW; cv.height = ROWS * TH;
  const g = cv.getContext('2d');
  g.fillStyle = '#101010';
  g.fillRect(0, 0, cv.width, cv.height);
  const slots = [];
  DOORS.forEach((d, i) => {
    const cx = (i % COLS) * TW, cy = Math.floor(i / COLS) * TH;
    // the board's own aspect inside its tile, so no name is stretched
    const ar = d.w / d.h;
    let w = TW - 8, h = Math.round(w / ar);
    if (h > TH - 8){ h = TH - 8; w = Math.round(h * ar); }
    const x0 = cx + Math.round((TW - w) / 2), y0 = cy + Math.round((TH - h) / 2);
    const pal = GROUNDS[(i * 5 + 2) % GROUNDS.length];   // spread, so neighbours differ
    // fill the whole tile with the board's own ground first: at distance the mip
    // chain averages neighbouring texels, and a dark #101010 margin would put a
    // black halo round every board. The margin is now the board's own colour.
    g.fillStyle = pal.bg;
    g.fillRect(cx, cy, TW, TH);
    const hh = hash32(d.id + d.name);
    // a two-line split has to say something: "BORA" over "Bora" is the same word
    // twice, and "THE" is not a shop's name, so those stay on one line
    const sp = d.name.indexOf(' ');
    const w0 = sp > 0 ? d.name.slice(0, sp) : d.name;
    const w1 = sp > 0 ? d.name.slice(sp + 1) : '';
    const splitOk = w0.length >= 4 && w1.length > 0 && w0.toLowerCase() !== w1.toLowerCase();
    const style = d.dev ? 0 : hh % 4;   // a Devanagari board is a painted board: framed
    // A one-line fit that still overflows is a name cut off at the board's edge: the fit
    // stops at the 10 px floor and fillText draws past the cell. Measure it here and split
    // the name in two when it allows, rather than shipping a name with its ends shaved.
    let clips = false;
    if (!d.dev){
      const bold1 = style !== 3;
      const tr = style === 1 ? 0.060 : style === 2 ? 0.020 : style === 3 ? 0.045 : 0.035;
      const mw = w - 2 * Math.round(h * 0.16);
      const px1 = fitText(g, d.name.toUpperCase(), mw, Math.round(h * 0.46), { family: LAT, bold: bold1 }, Math.round(h * tr));
      g.font = (bold1 ? 'bold ' : '') + px1 + 'px ' + LAT;
      if ('letterSpacing' in g) g.letterSpacing = Math.round(h * tr) + 'px';
      clips = g.measureText(d.name.toUpperCase()).width > mw;
    }
    const variant = d.dev ? 'dev' : ((hh % 5 === 3 || clips) && splitOk ? 'two' : 'one');
    drawBoard(g, d, x0, y0, w, h, pal, variant, style);
    slots.push({ x0, y0, w, h, variant, style, bg: pal.bg });
  });
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return { tex, slots, W: cv.width, H: cv.height };
}

export function mountBoards({ THREE, scene, world, camera, seed = 0 }){
  const t0 = performance.now();
  const { tex, slots, W, H } = makeAtlas(THREE);

  const pos = [], uv = [], nrm = [];
  const stats = { boards: 0, variants: {}, grounds: {} };
  DOORS.forEach((d, i) => {
    const s = slots[i];
    const q = d.quad;                      // [bl, br, tr, tl] in world metres
    // outward normal of the quad, so the board lights from the street side
    const ux = q[1][0]-q[0][0], uy = q[1][1]-q[0][1], uz = q[1][2]-q[0][2];
    const vx = q[3][0]-q[0][0], vy = q[3][1]-q[0][1], vz = q[3][2]-q[0][2];
    let nx = uy*vz-uz*vy, ny = uz*vx-ux*vz, nz = ux*vy-uy*vx;
    const nl = Math.hypot(nx, ny, nz) || 1; nx/=nl; ny/=nl; nz/=nl;
    // uv corners inside the atlas slot (v flipped: canvas y grows down, uv grows up)
    let u0 = s.x0 / W, u1 = (s.x0 + s.w) / W;
    const v1 = 1 - s.y0 / H, v0 = 1 - (s.y0 + s.h) / H;
    // the viewer's right for a wall of normal n is (nz, 0, -nx). If the quad's u axis
    // runs against it, the name reads mirrored from the pavement - swap the u pair.
    // viewer-right for a wall whose normal points at the viewer is (nz, 0, -nx); take the
    // normal from the door's own stand so the sign cannot be ambiguous
    {
      const vx2 = d.stand[0] - (q[0][0] + q[2][0]) / 2, vz2 = d.stand[1] - (q[0][2] + q[2][2]) / 2;
      const vl = Math.hypot(vx2, vz2) || 1;
      const rx = vz2 / vl, rz = -vx2 / vl;
      if (ux * rx + uz * rz < 0){ const t = u0; u0 = u1; u1 = t; }
    }
    // the quad's front must be the street side, or the name reads mirrored from the
    // pavement: compare the winding normal with the direction to the door's own stand
    const cx = (q[0][0]+q[2][0])/2, cz = (q[0][2]+q[2][2])/2;
    const sx = d.stand[0]-cx, sz = d.stand[1]-cz;
    const front = (nx*sx + nz*sz) >= 0;
    const tri = front ? [
      [q[0], [u0, v0]], [q[1], [u1, v0]], [q[2], [u1, v1]],
      [q[0], [u0, v0]], [q[2], [u1, v1]], [q[3], [u0, v1]],
    ] : [
      [q[0], [u0, v0]], [q[2], [u1, v1]], [q[1], [u1, v0]],
      [q[0], [u0, v0]], [q[3], [u0, v1]], [q[2], [u1, v1]],
    ];
    for (const [p, t] of tri){ pos.push(p[0], p[1], p[2]); uv.push(t[0], t[1]); nrm.push(nx, ny, nz); }
    stats.boards++;
    stats.variants[s.variant] = (stats.variants[s.variant] || 0) + 1;
    stats.grounds[s.bg] = (stats.grounds[s.bg] || 0) + 1;
  });

  // ---- host binding -------------------------------------------------------------
  // A board is one merged mesh that is always drawn, and the wall it hangs on is a
  // chunk the world hides by distance (world-r1 updateStream sets o.visible on the
  // chunk). So a board can outlive its host: when the chunk that carries the wall goes
  // away the board is still submitted, and it hangs in the air. The fix is to bind each
  // board to its host surface and collapse the quad when the host is not in the scene -
  // collapse, not hide, because a hidden quad still costs a draw and a degenerate one
  // costs nothing.
  const hosts = [];
  for (let i = 0; i < DOORS.length; i++){
    const q = DOORS[i].quad;
    const cx = (q[0][0] + q[2][0]) / 2, cy = (q[0][1] + q[2][1]) / 2, cz = (q[0][2] + q[2][2]) / 2;
    const ux = q[1][0]-q[0][0], uy = q[1][1]-q[0][1], uz = q[1][2]-q[0][2];
    const vx = q[3][0]-q[0][0], vy = q[3][1]-q[0][1], vz = q[3][2]-q[0][2];
    let nx = uy*vz-uz*vy, ny = uz*vx-ux*vz, nz = ux*vy-uy*vx;
    const nl = Math.hypot(nx, ny, nz) || 1; nx/=nl; ny/=nl; nz/=nl;
    // the quad's own normal may point either way; the street side is the side the door's
    // stand point is on, so flip it there and the probe always goes into the wall
    const sx = DOORS[i].stand[0] - cx, sz = DOORS[i].stand[1] - cz;
    if (nx*sx + nz*sz < 0){ nx = -nx; ny = -ny; nz = -nz; }
    hosts.push({
      v0: i * 18,                                  // first float of this board's 6 vertices
      orig: pos.slice(i * 18, i * 18 + 18),
      cx, cy, cz, nx, ny, nz,
      probe: new THREE.Vector3(cx - nx * 0.45, cy - ny * 0.45, cz - nz * 0.45),
      centre: new THREE.Vector3(cx, cy, cz),
      attached: true, found: true,
    });
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  geo.computeBoundingSphere();

  const mat = new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'shop-boards';
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  scene.add(mesh);

  // ---- the host test ------------------------------------------------------------
  // Every 0.3 s: is there a drawn surface where this board's wall should be? The probe
  // goes 0.45 m into the wall and asks whether any visible mesh's world box contains it.
  // Boxes, not raycasts: a ray against a 40k-vertex chunk mesh is 40k triangle tests,
  // and sixteen of those four times a second is real work on a phone; a box test is
  // sixteen multiplications. The candidate list is rebuilt every couple of seconds so
  // chunks that stream in later are in it.
  const attr = geo.attributes.position;
  const boxT = new THREE.Box3();
  let cands = [], candT = -1e9, lastT = -1e9, checks = 0, flips = 0, lastMs = 0;
  const isWallish = (o) => {
    if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return false;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    const bb = o.geometry.boundingBox;
    return !!bb && (bb.max.y - bb.min.y) > 2.5;
  };
  const drawn = (o) => {
    let q = o;
    while (q){ if (q.visible === false) return false; q = q.parent; }
    return true;
  };
  function refreshCands(now){
    if (now - candT < 1800) return;
    candT = now;
    cands = [];
    scene.traverse(o => { if (o !== mesh && isWallish(o)) cands.push(o); });
  }
  function setAttached(h, on){
    if (h.attached === on) return;
    h.attached = on;
    flips++;
    const a = attr.array;
    if (on) a.set(h.orig, h.v0);
    else for (let k = 0; k < 6; k++){
      a[h.v0 + k*3] = h.cx; a[h.v0 + k*3 + 1] = h.cy; a[h.v0 + k*3 + 2] = h.cz;
    }
    attr.needsUpdate = true;
  }
  function update(force){
    const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    if (!force && now - lastT < 300) return;
    lastT = now;
    const t0u = now;
    refreshCands(now);
    for (const o of cands){ if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); }
    // candidates outer, boards inner: one box transform per candidate instead of one per
  // candidate per board, which is the difference between 153 matrix multiplies and 2295
    for (const h of hosts) h.found = false;
    for (const o of cands){
      if (!drawn(o)) continue;
      boxT.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
      for (const h of hosts){
        if (h.found) continue;
        // the probe 0.45 m inside the wall, and the board centre on it: the probe catches
        // a chunk that is present, the centre catches a wall that sits exactly on a chunk
        // boundary and has no depth behind it, where the inside point would fall outside
        if (boxT.containsPoint(h.probe) || boxT.containsPoint(h.centre)) h.found = true;
      }
    }
    for (const h of hosts){ setAttached(h, h.found); checks++; }
    lastMs = Math.round(((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0u) * 100) / 100;
  }
  if (world && world.addSystem) world.addSystem('boardHosts', 191, () => update(false));

  const ms = performance.now() - t0;
  return {
    stats: Object.assign(stats, {
      drawCalls: 1, triangles: DOORS.length * 2, vertices: pos.length / 3,
      atlas: [W, H], atlasBytes: W * H * 4, mountMs: Math.round(ms),
    }),
    mesh,
    update,                                             // force one host pass
    state: () => ({ boards: hosts.length, attached: hosts.filter(h => h.attached).length,
                    candidates: cands.length, checks, flips, lastMs }),
    // for a before/after frame: pretend every host is present and skip the test
    forceAttached(v){ for (const h of hosts) setAttached(h, true); if (v) cands = []; else { candT = -1e9; update(true); } },
    dispose(){
      scene.remove(mesh);
      geo.dispose(); mat.dispose(); tex.dispose();
    },
  };
}

export default mountBoards;
