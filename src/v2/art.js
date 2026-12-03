// Title-page drawings, in the same axonometric line style as the game's 3D view: thin ink
// edges, pale fills, true right angles. A tiny isometric renderer draws boxes face by face,
// back to front, so every joint meets cleanly.
//   x runs right-back, y runs left-back, z is up (all in feet).
const INK = '#1E1E1E';
const C30 = Math.cos(Math.PI / 6);
const P = (x, y, z) => [(x - y) * C30, (x + y) * 0.5 - z];
const pts = (list) => list.map(([x, y, z]) => P(x, y, z).map((v) => v.toFixed(2)).join(',')).join(' ');

// A box's three visible faces (top, the +x side, the +y side), plus any decorations.
function box(b, { top = '#fff', right = '#F3F1EC', left = '#E9E6DF', opacity = 1, sw = 0.06, dash = '' } = {}) {
  const { x, y, z, w, d, h } = b;
  const X = x + w, Y = y + d, Z = z + h;
  const st = `stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round"${dash ? ` stroke-dasharray="${dash}"` : ''}`;
  return `<g opacity="${opacity}">
    <polygon points="${pts([[X, y, z], [X, Y, z], [X, Y, Z], [X, y, Z]])}" fill="${right}" ${st}/>
    <polygon points="${pts([[x, Y, z], [X, Y, z], [X, Y, Z], [x, Y, Z]])}" fill="${left}" ${st}/>
    <polygon points="${pts([[x, y, Z], [X, y, Z], [X, Y, Z], [x, Y, Z]])}" fill="${top}" ${st}/>
  </g>`;
}
const line = (a, b, attrs = '') => { const [x1, y1] = P(...a), [x2, y2] = P(...b); return `<line x1="${x1.toFixed(2)}" y1="${y1.toFixed(2)}" x2="${x2.toFixed(2)}" y2="${y2.toFixed(2)}" stroke="${INK}" ${attrs}/>`; };
const poly = (list, attrs) => `<polygon points="${pts(list)}" ${attrs}/>`;

// Fit everything drawn into the card, with a background colour behind it.
function frame(svgBody, corners, bg, cls, label, { pad = 1.2, aspect = 320 / 150 } = {}) {
  const ps = corners.map((c) => P(...c));
  let x0 = Math.min(...ps.map((p) => p[0])) - pad, x1 = Math.max(...ps.map((p) => p[0])) + pad;
  let y0 = Math.min(...ps.map((p) => p[1])) - pad, y1 = Math.max(...ps.map((p) => p[1])) + pad;
  // widen the shorter side so the drawing sits centred in a 320 × 150 card
  const w = x1 - x0, h = y1 - y0;
  if (w / h < aspect) { const nw = h * aspect; x0 -= (nw - w) / 2; x1 = x0 + nw; } else { const nh = w / aspect; y0 -= (nh - h) / 2; y1 = y0 + nh; }
  return `<svg class="${cls}" viewBox="${x0.toFixed(2)} ${y0.toFixed(2)} ${(x1 - x0).toFixed(2)} ${(y1 - y0).toFixed(2)}" role="img" aria-label="${label}" preserveAspectRatio="xMidYMid slice">
    <rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" fill="${bg}"/>${svgBody}</svg>`;
}
const cornersOf = (b) => [[b.x, b.y, b.z], [b.x + b.w, b.y + b.d, b.z + b.h], [b.x + b.w, b.y, b.z], [b.x, b.y + b.d, b.z + b.h], [b.x, b.y + b.d, b.z], [b.x + b.w, b.y, b.z + b.h]];

// ---------- a stack of moving boxes ----------
const KRAFT = { top: '#F4E3CF', right: '#E8CBAA', left: '#DDB993' };
const TAPE = '#C9A27E';
function movingBox(b) {
  const { x, y, z, w, d, h } = b, X = x + w, Y = y + d, Z = z + h, m = y + d / 2, t = Math.min(0.22, d * 0.08);
  let s = box(b, KRAFT);
  // tape across the top seam and down the +x side
  s += poly([[x, m - t, Z], [X, m - t, Z], [X, m + t, Z], [x, m + t, Z]], `fill="${TAPE}" stroke="${INK}" stroke-width=".035"`);
  s += poly([[X, m - t, Z], [X, m + t, Z], [X, m + t, Z - h * 0.35], [X, m - t, Z - h * 0.35]], `fill="${TAPE}" stroke="${INK}" stroke-width=".035"`);
  s += line([x, m, Z], [X, m, Z], 'stroke-width=".035"');
  // a label on the front (+y) face
  const lx = x + w * 0.18, lw = Math.min(w * 0.32, 1.1), lz = z + h * 0.42, lh = Math.min(h * 0.28, 0.7);
  s += poly([[lx, Y, lz], [lx + lw, Y, lz], [lx + lw, Y, lz + lh], [lx, Y, lz + lh]], `fill="#fff" stroke="${INK}" stroke-width=".035"`);
  s += line([lx + 0.12, Y, lz + lh * 0.62], [lx + lw - 0.12, Y, lz + lh * 0.62], 'stroke-width=".03"') + line([lx + 0.12, Y, lz + lh * 0.32], [lx + lw * 0.6, Y, lz + lh * 0.32], 'stroke-width=".03"');
  return s;
}
const STACK = [
  { x: 0, y: 0, z: 0, w: 3, d: 2.4, h: 2 },
  { x: 3.2, y: 0.3, z: 0, w: 2.4, d: 2.1, h: 2 },
  { x: 0.7, y: 0.3, z: 2, w: 3.4, d: 2, h: 1.7 },
  { x: 1.5, y: 0.6, z: 3.7, w: 2, d: 1.5, h: 1.3 },
];
// back to front, bottom to top
const order = (list) => [...list].sort((a, b) => a.z - b.z || (a.x + a.y) - (b.x + b.y));

function boxesHero(bg, cls, label) {
  const floor = `<ellipse cx="${P(2.8, 1.3, 0)[0]}" cy="${P(2.8, 1.3, 0)[1] + 0.25}" rx="4.6" ry="1.1" fill="${INK}" opacity=".07"/>`;
  const body = floor + order(STACK).map(movingBox).join('');
  return frame(body, STACK.flatMap(cornersOf), bg, cls, label, { pad: 1.4 });
}
export const neighborHero = (cls = 'home-art') => boxesHero('#D7E4F4', `${cls} hero-art-box`, 'A stack of moving boxes');
export const offlineHero = (cls = 'home-art') => boxesHero('#F6E3CF', `${cls} hero-art-box`, 'A stack of moving boxes');

// ---------- an arctic entry, like the game's 3D view, standing still ----------
export function householdsHero(cls = 'home-art') {
  const W = 13, D = 8, H = 7, T = 0.3;
  const wall = { top: '#FAF8F3', right: '#FAF8F3', left: '#FAF8F3' };
  const fix = { top: '#fff', right: '#F6F5F2', left: '#ECEAE5' };
  let s = '';
  // floor and its grid
  s += poly([[0, 0, 0], [W, 0, 0], [W, D, 0], [0, D, 0]], 'fill="#DCEBF0" stroke="#9FB9C2" stroke-width=".04"');
  for (let i = 1; i < W; i++) s += line([i, 0, 0], [i, D, 0], 'stroke="#BFD6DE" stroke-width=".03"');
  for (let j = 1; j < D; j++) s += line([0, j, 0], [W, j, 0], 'stroke="#BFD6DE" stroke-width=".03"');
  // back walls: along y = 0 (with a window) and along x = 0 (with the outside door)
  s += box({ x: 0, y: -T, z: 0, w: W, d: T, h: H }, { ...wall, opacity: 0.55 });
  s += box({ x: -T, y: -T, z: 0, w: T, d: D + T, h: H }, { ...wall, opacity: 0.55 });
  // window outline on the back wall, door outline on the left wall
  s += poly([[W - 4, 0, 3.2], [W - 1.6, 0, 3.2], [W - 1.6, 0, 5.8], [W - 4, 0, 5.8]], `fill="#E3EEF7" stroke="${INK}" stroke-width=".05"`);
  s += line([W - 2.8, 0, 3.2], [W - 2.8, 0, 5.8], 'stroke-width=".03"');
  s += poly([[0, 3, 0], [0, 5.8, 0], [0, 5.8, 6.6], [0, 3, 6.6]], `fill="#fff" stroke="${INK}" stroke-width=".05"`);
  // fixtures, back to front: shelving against the back wall, a counter, a freezer, floating shelves, a bench
  const shelves = { x: 0.2, y: 0, z: 0, w: 3, d: 1.4, h: 6 };
  s += box({ ...shelves, w: 0.1 }, fix) + box({ ...shelves, x: 3.1, w: 0.1 }, fix);
  for (const zz of [0.3, 2.3, 4.2, 5.92]) s += box({ x: 0.2, y: 0, z: zz, w: 3, d: 1.4, h: 0.08 }, fix);
  const counter = { x: 3.8, y: 0, z: 2.85, w: 4, d: 2, h: 0.15 };
  for (const [lx, ly] of [[3.8, 0], [7.65, 0], [3.8, 1.85], [7.65, 1.85]]) s += box({ x: lx, y: ly, z: 0, w: 0.15, d: 0.15, h: 2.85 }, fix);
  s += box(counter, fix);
  s += box({ x: 4.2, y: 0, z: 5.9, w: 3.6, d: 1, h: 0.15 }, fix); // floating shelf over the counter
  s += box({ x: 0, y: 6, z: 5.6, w: 1, d: 1.8, h: 0.15 }, fix); // floating shelf on the left wall
  s += box({ x: 0, y: 1.6, z: 0, w: 1.5, d: 1.2, h: 1.4 }, fix); // a bench by the door
  s += box({ x: W - 3.8, y: D - 2.6, z: 0, w: 3.8, d: 2.6, h: 3 }, { top: '#F3F7FB', right: '#EAF1F7', left: '#E1EAF2' }); // chest freezer
  s += line([W - 3.8, D, 2.6], [W, D, 2.6], 'stroke-width=".035"') + line([W, D - 2.6, 2.6], [W, D, 2.6], 'stroke-width=".035"');
  // front walls, nearly see-through, so the room reads as a box
  s += box({ x: W, y: -T, z: 0, w: T, d: D + T, h: H }, { ...wall, opacity: 0.18 });
  s += box({ x: -T, y: D, z: 0, w: W + 2 * T, d: T, h: H }, { ...wall, opacity: 0.18 });
  const corners = [[-T, -T, H], [W + T, D + T, 0], [W + T, -T, H], [-T, D + T, 0], [-T, -T, 0], [W + T, D + T, H]];
  return frame(s, corners, '#F3EEE7', `${cls} hero-art-box`, 'An arctic entry drawn in 3D, with shelves, a counter and a freezer', { pad: 0.8 });
}
