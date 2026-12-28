/* marker.js - wayfinding that survives a player who is not reading the HUD.
 *
 * The job card says how far and never which way. This is the which way, in three parts and
 * in the order they matter:
 *
 *   1. a pin over the target itself, with the dish on it, drawn over everything so a
 *      building cannot hide it, growing as he closes;
 *   2. an edge arrow, only while the pin is off screen - two guides at once is one guide
 *      too many - so he can turn the right way;
 *   3. the distance, which the plate already carries and which stays.
 *
 * Not a minimap: a minimap is a different game's answer and it covers the street he is
 * meant to be looking at. Not breadcrumbs on the ground: the ground is where the food
 * decals and the shop openings are. Nothing here needs a second finger.
 */
import * as THREE from 'three';

const PAPER = '#f3ebd8', INK = '#171512', PIN = '#f2c400', COLD = '#8f2f24';

export function createMarker(root) {
  let pin = null, label = null, arrow = null;
  const v = new THREE.Vector3();
  let shown = false, arrowShown = false;

  function build() {
    pin = document.createElement('div');
    pin.style.cssText = 'position:fixed;left:0;top:0;z-index:7;pointer-events:none;display:none;' +
      'transform:translate(-50%,-100%);text-align:center;will-change:transform,left,top;' +
      'filter:drop-shadow(0 4px 8px rgba(0,0,0,.45))';
    pin.innerHTML =
      '<div style="width:12px;height:12px;margin:0 auto 3px;border:2px solid ' + PAPER + ';' +
      'border-radius:50%;background:' + PIN + ';box-sizing:border-box"></div>' +
      '<div class="lbl" style="background:' + PAPER + ';color:' + INK + ';padding:3px 8px 4px;' +
      'border-radius:2px;font:800 11px/1.15 system-ui,sans-serif;letter-spacing:.04em;' +
      'white-space:nowrap"></div>';
    label = pin.querySelector('.lbl');
    root.appendChild(pin);

    arrow = document.createElement('div');
    /* ABOVE THE HUD, not under it. At z-index 7 the arrow sat beneath the action cluster and
       elementFromPoint at its centre returned the buttons - the only wayfinding at distance
       was painted under the thumb controls. It also steps out of the cluster's rectangle
       below, because an arrow drawn over a button is a different bug from an arrow under it. */
    arrow.style.cssText = 'position:fixed;left:0;top:0;z-index:30;pointer-events:none;display:none;' +
      'width:0;height:0;border-left:9px solid transparent;border-right:9px solid transparent;' +
      'border-bottom:15px solid ' + PAPER + ';filter:drop-shadow(0 2px 6px rgba(0,0,0,.5));' +
      'transform-origin:50% 50%';
    root.appendChild(arrow);
    return pin;
  }

  /* p is { x, z, label, kind }; cam is the live THREE camera */
  function update(cam, px, pz, p) {
    if (!pin) build();
    if (!p || !cam) { if (shown) { pin.style.display = 'none'; shown = false; } if (arrowShown) { arrow.style.display = 'none'; arrowShown = false; } return; }

    const dist = Math.hypot(p.x - px, p.z - pz);
    /* THE PIN SITS ON THE SHOP, NOT IN THE SKY.
     * At 3.1 m and clamped under the plate, a shop twelve metres away put the dot at y 108
     * of a 500 px frame with the shopfront's base at y 203 - a lone dot ninety pixels above
     * the shop it was meant to name, which reads as a stray pixel, not a pointer. So the
     * anchor drops as he closes: far away it hangs over the awning where a building could
     * hide the door, close in it comes down onto the shopfront itself and the label hangs
     * below the dot, on the shop. */
    const near = dist < 26;
    v.set(p.x, near ? 0.7 : 3.1, p.z);
    const camSpace = v.clone().applyMatrix4(cam.matrixWorldInverse);
    const behind = camSpace.z > -0.2;
    const ndc = v.clone().project(cam);
    const w = window.innerWidth, h = window.innerHeight;
    const sx = (ndc.x * 0.5 + 0.5) * w;
    let sy = (-ndc.y * 0.5 + 0.5) * h;   /* let, not const: the pin is clamped below the plate */
    const onScreen = !behind && ndc.x > -1 && ndc.x < 1 && ndc.y > -1 && ndc.y < 1;

    if (onScreen) {
      if (arrowShown) { arrow.style.display = 'none'; arrowShown = false; }
      /* obvious at 180 m and obvious at 20 m: the size range is small on purpose, so it
         reads at distance without becoming a wall at arm's length */
      const k = Math.max(0.82, Math.min(1.35, 1.35 - dist / 260));
      /* THE PLATE OWNS THE TOP OF THE SCREEN. The pin is projected from a real world point,
         and at nine metres that point sits exactly where the plate is - two things at the
         top centre, one of them illegible, which is the collision that killed the old hint
         pill. The pin is clamped below the plate instead. */
      const topLimit = 108;
      let clamped = false;
      if (!near && sy < topLimit) { sy = topLimit; clamped = true; }
      pin.style.display = 'block';
      pin.style.left = sx.toFixed(1) + 'px';
      pin.style.top = sy.toFixed(1) + 'px';
      /* close in, the pin hangs BELOW its anchor so the dot lands on the shopfront and the
         label sits under it, on the shop; far out it hangs above, clear of the awning */
      /* THE PULSE, ON A SCREEN ELEMENT RATHER THAN A DECAL. 1.00 to 1.15 and 0.75 to 1.00 on a
         1.6 s period, eased in and out; at full opacity and 1.0 scale once he is inside the serve
         radius, because arrival ends the signal. The base scale k still does its own job - it is
         how the pin stays readable at 180 m and at 20 m - so the pulse multiplies it rather than
         replacing it. */
      const now = (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
      const ph = (now % 1.6) / 1.6;
      const ease = 0.5 - 0.5 * Math.cos(ph * 2 * Math.PI);      /* 0 -> 1 -> 0, smooth at both ends */
      const pulse = p.arrived ? 1 : (1 + 0.15 * ease);
      const op = p.arrived ? 1 : (0.75 + 0.25 * ease);
      pin.style.opacity = op.toFixed(3);
      pin.style.transform = (near ? 'translate(-50%,0)' : 'translate(-50%,-100%)') + ' scale(' + (k * pulse).toFixed(3) + ')';
      pin.style.flexDirection = '';
      /* ONE FACT PER LABEL. The plate already prints the dish ("PICK UP THE BUTTER CHICKEN")
         and the drop ("TAKE IT TO THE TABLE"), so a pin repeating either is the same name
         twice in the top of the frame. The pin carries the fact the plate does not: the name
         on the fascia. The drop carries none - the plate has it. */
      /* NO LABEL AT ALL NOW. The plate names the destination and the disc in the corner points
         at it, so a word on the pin is the same name a third time - the defect the plate and
         the pin already had once. The pin does the one job they cannot: it marks the point. */
      const text = '';
      if (label.textContent !== text) label.textContent = text;
      /* the label stays at every range: a bare dot with nothing written on it is the thing
         that read as a stray pixel. It only goes when the plate is already naming the shop
         at arm's length. */
      /* ONE NAME AT THE TOP. When the pin is clamped under the plate, the plate is already
         naming this exact thing directly above it - the dish name was printed twice inside
         the top 111 px of a 412 px frame. The pin then does the only job the plate cannot:
         it points. Its label comes back as soon as the pin is out from under the plate. */
      label.style.display = (!text || dist < 5 || clamped) ? 'none' : 'block';
      label.style.color = p.cold ? COLD : INK;
      shown = true;
      return;
    }

    /* off screen: one arrow, on the edge, pointing at it */
    if (shown) { pin.style.display = 'none'; shown = false; }
    let dx = sx - w / 2, dy = sy - h / 2;
    if (behind) { dx = -dx; dy = -dy; }
    if (Math.abs(dx) < 1e-3 && Math.abs(dy) < 1e-3) dy = -1;
    const ang = Math.atan2(dy, dx);
    const m = 26;
    const rx = (w / 2 - m), ry = (h / 2 - m);
    const scale = Math.min(rx / Math.max(1e-3, Math.abs(Math.cos(ang))), ry / Math.max(1e-3, Math.abs(Math.sin(ang))));
    let ax = w / 2 + Math.cos(ang) * scale, ay = h / 2 + Math.sin(ang) * scale;
    /* KEEP OFF THE BUTTONS: if the edge point lands inside the action cluster, walk it back
       toward the centre until it clears, rather than stacking one control on another */
    try {
      const A = document.getElementById('actions');
      if (A) { const r = A.getBoundingClientRect();
        for (let i = 0; i < 40; i++) {
          if (ax < r.left - 12 || ax > r.right + 12 || ay < r.top - 12 || ay > r.bottom + 12) break;
          ax = w / 2 + (ax - w / 2) * 0.93; ay = h / 2 + (ay - h / 2) * 0.93;
        } } } catch (e) {}
    arrow.style.display = 'block';
    arrow.style.left = (ax - 9).toFixed(1) + 'px';
    arrow.style.top = (ay - 8).toFixed(1) + 'px';
    arrow.style.transform = 'rotate(' + ((ang * 180 / Math.PI) + 90).toFixed(1) + 'deg)';
    arrowShown = true;
  }

  function hide() {
    if (pin) pin.style.display = 'none';
    if (arrow) arrow.style.display = 'none';
    shown = false; arrowShown = false;
  }

  return { update, hide, get el() { return pin; } };
}
