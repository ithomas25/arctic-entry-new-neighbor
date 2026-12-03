// The New Neighbor: the site (a house, turned, with the entry against one side), storm wind
// drawn as moving squiggles that slide around buildings and leave a calm lee behind them,
// and a simple N/E/S/W compass. Coordinates are feet, screen-style: x right, y down, north up.
// The site's size: a 32 × 20 ft house and an 8 ft square entry. (Kept here, not in the rules,
// so the scoring code can use the wind without a circular import.)
export const HOUSE = { w: 32, d: 20 };
export const ENTRY_SQ = 8;
export const sideLen = (side) => (side % 2 === 0 ? HOUSE.w : HOUSE.d);

const rotate = ([x, y], a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const mul = (a, k) => [a[0] * k, a[1] * k];
const RAD = Math.PI / 180;
export const BEARINGS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
export const bearingName = (deg) => BEARINGS[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
const BEARING_WORDS = { N: 'the north', NE: 'the northeast', E: 'the east', SE: 'the southeast', S: 'the south', SW: 'the southwest', W: 'the west', NW: 'the northwest' };
export const bearingWords = (deg) => BEARING_WORDS[bearingName(deg)];

// Where the storm wind travels, as a unit vector (storms "from the north" blow south, down the page).
export const windTravel = (stormDeg) => [-Math.sin(stormDeg * RAD), Math.cos(stormDeg * RAD)];

// A house side in the house's own frame: where it starts, which way it runs, which way it faces.
function sideFrame(side) {
  const w = HOUSE.w / 2, d = HOUSE.d / 2;
  return [
    { start: [-w, -d], dir: [1, 0], normal: [0, -1] },
    { start: [w, -d], dir: [0, 1], normal: [1, 0] },
    { start: [w, d], dir: [-1, 0], normal: [0, 1] },
    { start: [-w, d], dir: [0, -1], normal: [-1, 0] },
  ][side];
}

// The house and entry as polygons on the site, plus the point where the entry meets the house
// (the middle of its house wall) and the way the entry faces.
export function sitePolys(site) {
  const a = site.rot * RAD;
  const w = HOUSE.w / 2, d = HOUSE.d / 2;
  const house = [[-w, -d], [w, -d], [w, d], [-w, d]].map((p) => rotate(p, a));
  const f = sideFrame(site.side);
  const anchorL = add(f.start, mul(f.dir, site.t));
  const h = ENTRY_SQ / 2;
  const entry = [add(anchorL, mul(f.dir, -h)), add(anchorL, mul(f.dir, h)), add(add(anchorL, mul(f.dir, h)), mul(f.normal, ENTRY_SQ)), add(add(anchorL, mul(f.dir, -h)), mul(f.normal, ENTRY_SQ))].map((p) => rotate(p, a));
  return { house, entry, anchor: rotate(anchorL, a), normal: rotate(f.normal, a), along: rotate(f.dir, a) };
}

// The design plan always has the house at the bottom. This turns site directions into plan
// directions: the entry's outward face becomes "up".
export function planTurn(site) {
  const { normal } = sitePolys(site);
  return -Math.PI / 2 - Math.atan2(normal[1], normal[0]);
}
// The house as a polygon in plan feet, for a room W wide with its house wall at y = wallY.
export function housePlanPoly(site, W, wallY) {
  const { house, anchor } = sitePolys(site);
  const a = planTurn(site);
  return house.map((p) => add([W / 2, wallY], rotate([p[0] - anchor[0], p[1] - anchor[1]], a)));
}
export const planVector = (site, v) => rotate(v, planTurn(site));

// Which way the entry's outside door faces in the wind. Walls on the plan: 0 the top (away from
// the house), 1 the right, 3 the left; the plan is turned, so turn the wall's face back first.
const facing = (n, storm) => { const w = windTravel(storm), d = n[0] * w[0] + n[1] * w[1]; return d < -0.35 ? 'storm' : d > 0.35 ? 'lee' : 'side'; };
export function doorExposure(site, storm, wall) {
  const n = [[0, -1], [1, 0], [0, 1], [-1, 0]][wall];
  return facing(rotate(n, -planTurn(site)), storm);
}

// How the entry sits in the wind: sheltered (its outward face looks downwind), facing the
// storm, or side-on.
export function exposure(site, stormDeg) {
  const { normal } = sitePolys(site);
  const dot = normal[0] * windTravel(stormDeg)[0] + normal[1] * windTravel(stormDeg)[1];
  return dot > 0.35 ? 'lee' : dot < -0.35 ? 'storm' : 'side';
}

// ---------- geometry for the squiggles ----------
function inside(poly, [x, y]) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
function nearestEdge(poly, p) {
  let best = null;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const ab = [b[0] - a[0], b[1] - a[1]], L2 = ab[0] ** 2 + ab[1] ** 2;
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * ab[0] + (p[1] - a[1]) * ab[1]) / L2));
    const q = [a[0] + ab[0] * t, a[1] + ab[1] * t], dist = Math.hypot(p[0] - q[0], p[1] - q[1]);
    if (!best || dist < best.dist) best = { dist, dir: mul(ab, 1 / Math.sqrt(L2)) };
  }
  return best;
}

// Wind as moving streamlines on a canvas over a drawing, like a weather map: long, smooth,
// tapering lines with an arrowhead, bending around buildings. set() describes the scene in feet:
//   dir       unit vector the wind travels along
//   obstacles polygons the wind goes around (house, entry)
//   bounds    {x0, y0, x1, y1} of the visible area
//   measure   () → a function from feet to canvas pixels (called each frame)
export class WindView {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.parts = [];
    this.scene = null;
    this.last = performance.now();
    this.still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const loop = (t) => { this.frame(t); this.raf = requestAnimationFrame(loop); };
    this.raf = requestAnimationFrame(loop);
  }
  dispose() { cancelAnimationFrame(this.raf); }
  set(scene) {
    const fresh = !this.scene || this.scene.dir[0] !== scene.dir[0] || this.scene.dir[1] !== scene.dir[1];
    this.scene = scene;
    const { bounds: b, dir, obstacles } = scene;
    const perp = [-dir[1], dir[0]];
    const across = obstacles.flatMap((p) => p.map((q) => q[0] * perp[0] + q[1] * perp[1]));
    this.wake = across.length ? Math.min(Math.max(...across) - Math.min(...across), (b.x1 - b.x0) * 0.9) * 1.4 : 0;
    this.diag = Math.hypot(b.x1 - b.x0, b.y1 - b.y0);
    this.speed = (b.x1 - b.x0) / 4.5;
    this.step = (b.x1 - b.x0) / 100; // trail points every 1% of the view, so lines are the same length at any frame rate
    const n = Math.round(Math.min(60, Math.max(20, ((b.x1 - b.x0) * (b.y1 - b.y0)) / (this.diag * this.diag) * 90)));
    if (fresh || this.parts.length !== n) this.parts = Array.from({ length: n }, () => this.spawn(true));
  }
  spawn(anywhere = false) {
    const { bounds: b, dir } = this.scene;
    const perp = [-dir[1], dir[0]];
    const c = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
    const p = anywhere ? [b.x0 + Math.random() * (b.x1 - b.x0), b.y0 + Math.random() * (b.y1 - b.y0)]
      : add(add(c, mul(dir, -this.diag * 0.6)), mul(perp, (Math.random() - 0.5) * this.diag * 1.2));
    // lines placed on the page at the start come already drawn out behind their heads
    const trail = anywhere ? Array.from({ length: 24 }, (_, k) => add(p, mul(dir, -this.step * (24 - k)))) : [];
    return { p, a: 0, v: dir, trail };
  }
  hidden(p) {
    const { obstacles, dir } = this.scene;
    if (obstacles.some((o) => inside(o, p))) return true;
    // the lee: look back upwind a little way; behind a building the air is calm
    for (let k = 1; k <= 10; k++) if (obstacles.some((o) => inside(o, add(p, mul(dir, (-this.wake * k) / 10))))) return true;
    return false;
  }
  flow(p) {
    const { dir: d0, obstacles } = this.scene;
    // a gentle, slowly drifting meander across the wind, so the lines bend like a weather map's
    const across = p[0] * -d0[1] + p[1] * d0[0], along = p[0] * d0[0] + p[1] * d0[1];
    const bend = 0.22 * Math.sin(across / (this.diag * 0.09) + this.clock * 0.25) + 0.12 * Math.sin(along / (this.diag * 0.13) - this.clock * 0.15);
    const dir = rotate(d0, bend);
    const ahead = add(p, mul(dir, this.diag * 0.035));
    const hit = obstacles.find((o) => inside(o, ahead));
    if (!hit) return dir;
    // slide along the nearest wall, the way the wind is already going
    const e = nearestEdge(hit, p);
    const t = e.dir[0] * dir[0] + e.dir[1] * dir[1] >= 0 ? e.dir : mul(e.dir, -1);
    return t;
  }
  frame(t) {
    const dt = Math.min(0.05, (t - this.last) / 1000); this.last = t;
    this.clock = (this.clock ?? 0) + dt;
    const cv = this.canvas, ctx = this.ctx;
    const r = cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(r.width * dpr) || cv.height !== Math.round(r.height * dpr)) { cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, r.width, r.height);
    if (!this.scene) return;
    const { bounds: b } = this.scene;
    const toPx = this.scene.measure ? this.scene.measure() : this.scene.toPx; // re-measured each frame, so resizing never misaligns
    const c = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#2E78C2'; ctx.fillStyle = '#2E78C2';
    const TRAIL = 26;
    for (const q of this.parts) {
      if (!this.still) {
        const v = this.flow(q.p);
        q.v = [q.v[0] * 0.85 + v[0] * 0.15, q.v[1] * 0.85 + v[1] * 0.15];
        q.p = add(q.p, mul(q.v, this.speed * dt));
      }
      const away = (q.p[0] - c[0]) * this.scene.dir[0] + (q.p[1] - c[1]) * this.scene.dir[1];
      if (away > this.diag * 0.62) { Object.assign(q, this.spawn()); continue; }
      const hide = this.hidden(q.p);
      const want = hide ? 0 : 0.9;
      q.a += (want - q.a) * Math.min(1, dt * 5);
      // the line grows behind the moving head, and melts away in the calm of the lee
      if (hide) q.trail.splice(0, 2);
      else {
        const last = q.trail[q.trail.length - 1];
        if (!last || Math.hypot(q.p[0] - last[0], q.p[1] - last[1]) >= this.step) { q.trail.push(q.p); if (q.trail.length > TRAIL) q.trail.shift(); }
      }
      if (q.trail.length < 3 || q.a < 0.03) continue;
      const pts = [...q.trail, q.p].map(([x, y]) => toPx(x, y));
      // tapering: faint and thin at the tail, solid at the head
      const parts = 5;
      for (let k = 0; k < parts; k++) {
        const i0 = Math.floor((k * (pts.length - 1)) / parts), i1 = Math.floor(((k + 1) * (pts.length - 1)) / parts);
        if (i1 <= i0) continue;
        ctx.globalAlpha = q.a * (0.2 + 0.8 * ((k + 1) / parts));
        ctx.lineWidth = 1 + 1.2 * ((k + 1) / parts);
        ctx.beginPath();
        ctx.moveTo(pts[i0][0], pts[i0][1]);
        for (let i = i0 + 1; i < i1; i++) { const mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2; ctx.quadraticCurveTo(pts[i][0], pts[i][1], mx, my); }
        ctx.lineTo(pts[i1][0], pts[i1][1]);
        ctx.stroke();
      }
      // an arrowhead at the front, the way the wind goes
      const h = pts[pts.length - 1], t = pts[Math.max(0, pts.length - 4)];
      const L = Math.hypot(h[0] - t[0], h[1] - t[1]);
      if (L > 0.5) {
        const ux = (h[0] - t[0]) / L, uy = (h[1] - t[1]) / L;
        ctx.globalAlpha = q.a;
        ctx.beginPath();
        ctx.moveTo(h[0] + ux * 3, h[1] + uy * 3);
        ctx.lineTo(h[0] - ux * 4 - uy * 3.2, h[1] - uy * 4 + ux * 3.2);
        ctx.lineTo(h[0] - ux * 4 + uy * 3.2, h[1] - uy * 4 - ux * 3.2);
        ctx.closePath(); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }
}

// A small compass: north points along `north` (a unit vector on the page). The coral arrow
// shows the storm coming in from its bearing.
export function compassSVG({ north = [0, -1], storm = null, size = 92 } = {}) {
  const turn = Math.atan2(north[0], -north[1]) / RAD;
  const letters = [['N', 0], ['E', 90], ['S', 180], ['W', 270]].map(([l, a]) => {
    const [x, y] = [Math.sin(a * RAD) * 31, -Math.cos(a * RAD) * 31];
    return `<text x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}" text-anchor="middle" font-size="${l === 'N' ? 12 : 10}" font-weight="${l === 'N' ? 700 : 500}" fill="#1E1E1E" transform="rotate(${-turn} ${x.toFixed(1)} ${y.toFixed(1)})">${l}</text>`;
  }).join('');
  const arrow = storm == null ? '' : (() => {
    const a = storm * RAD, out = [Math.sin(a) * 44, -Math.cos(a) * 44], inn = [Math.sin(a) * 18, -Math.cos(a) * 18];
    const back = [Math.sin(a) * 26, -Math.cos(a) * 26], side = [Math.cos(a) * 5, Math.sin(a) * 5];
    return `<path d="M${out[0].toFixed(1)} ${out[1].toFixed(1)}L${inn[0].toFixed(1)} ${inn[1].toFixed(1)}" stroke="#F15C55" stroke-width="3" stroke-linecap="round"/>
      <path d="M${inn[0].toFixed(1)} ${inn[1].toFixed(1)}L${(back[0] + side[0]).toFixed(1)} ${(back[1] + side[1]).toFixed(1)}L${(back[0] - side[0]).toFixed(1)} ${(back[1] - side[1]).toFixed(1)}z" fill="#F15C55"/>`;
  })();
  return `<svg class="compass" viewBox="-48 -48 96 96" width="${size}" height="${size}" role="img" aria-label="Compass${storm == null ? '' : `: storms come from ${bearingWords(storm)}`}">
    <circle r="42" fill="#fff" fill-opacity=".9" stroke="#1E1E1E" stroke-width="1.2"/>
    <g transform="rotate(${turn.toFixed(1)})">
      <path d="M0 -24L5 0L0 -4L-5 0z" fill="#1E1E1E"/><path d="M0 24L5 0L0 4L-5 0z" fill="none" stroke="#1E1E1E" stroke-width="1"/>
      ${letters}${arrow}
    </g>
  </svg>`;
}
