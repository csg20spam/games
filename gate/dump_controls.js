// Paste into cloud_browser execute-js on the state you want to gate.
// Returns the visible controls and their boxes; feed the JSON to gate.py.
(() => {
  const out = [];
  for (const el of document.querySelectorAll('button, a.g-btn, [role=button]')) {
    const r = el.getBoundingClientRect();
    if (r.width < 5 || r.height < 5) continue;
    out.push({ text: (el.textContent || '').trim().slice(0, 60),
               rect: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)] });
  }
  return JSON.stringify({ url: document.URL, iw: innerWidth, ih: innerHeight,
                          scrollY: Math.round(scrollY), controls: out });
})()
