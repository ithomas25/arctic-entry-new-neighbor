// The New Neighbor: 2D line drawings. Item cards, the plan, and the wall elevations are all
// SVG strings in feet, drawn in the paper-and-ink style of the first version.
import { wallLen, fixtureRect, fixtureBoxes, levelsOf, slotBox, freeBox, itemDef, openingBoxes, wallRect, HOUSE_WALL, freezerUse, freezerCapacity } from './geom.js';

const INK = '#1E1E1E', SOFT = '#6B675F', PAPER = '#FAF8F3', ACCENT = '#E5263F', GAME = '#00AEB3', ARROW = '#F15C55';
// Cold outside, warm house. An insulated entry takes on the house's colour; an uninsulated one stays cold.
export const COLD = '#D6EBEF', WARM = '#FBD8CE', WARM_LINE = '#F0A99C';
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const f1 = (v) => Number(v.toFixed(2));

// ---------- item line drawings (front view, true proportions) ----------
// A silhouette picked from the item's name and tags, inside its dashed size box.
function silhouette(def, w, h) {
  const n = def.name.toLowerCase();
  const p = [];
  const has = (...k) => k.some((x) => n.includes(x));
  if (def.tags?.includes('Boots') || has('boot') && !has('tray')) {
    p.push(`M${w * 0.25} ${h * 0.12}h${w * 0.32}v${h * 0.55}l${w * 0.3} ${h * 0.1}q${w * 0.08} ${h * 0.05} ${w * 0.05} ${h * 0.2}h${-w * 0.67}z`);
  } else if (has('parka', 'gear', 'suit', 'rain', 'waders', 'coat')) {
    p.push(`M${w * 0.35} ${h * 0.06}q${w * 0.15} ${h * 0.06} ${w * 0.3} 0l${w * 0.3} ${h * 0.12}l${-w * 0.08} ${h * 0.45}l${-w * 0.1} -${h * 0.02}v${h * 0.36}h${-w * 0.54}v${-h * 0.36}l${-w * 0.1} ${h * 0.02}l${-w * 0.08} ${-h * 0.45}z`);
    p.push(`M${w * 0.5} ${h * 0.1}v${h * 0.84}`);
  } else if (has('ski', 'shovel', 'broom', 'auger', 'pole')) {
    p.push(`M${w * 0.5} ${h * 0.04}v${h * 0.7}`);
    p.push(has('shovel') ? `M${w * 0.2} ${h * 0.72}h${w * 0.6}l${-w * 0.08} ${h * 0.24}h${-w * 0.44}z` : has('broom') ? `M${w * 0.3} ${h * 0.74}h${w * 0.4}l${w * 0.1} ${h * 0.22}h${-w * 0.6}z` : has('auger') ? `M${w * 0.42} ${h * 0.74}l${w * 0.16} ${h * 0.05}l${-w * 0.16} ${h * 0.05}l${w * 0.16} ${h * 0.05}l${-w * 0.08} ${h * 0.07}` : `M${w * 0.3} ${h * 0.04}v${h * 0.92}M${w * 0.7} ${h * 0.04}v${h * 0.92}`);
    if (has('shovel', 'auger')) p.push(`M${w * 0.36} ${h * 0.04}h${w * 0.28}`);
  } else if (has('bucket', 'jug', 'can', 'bin', 'tote', 'cooler', 'garbage', 'box', 'jar', 'container', 'basket', 'recycling')) {
    p.push(`M${w * 0.1} ${h * 0.18}h${w * 0.8}l${-w * 0.06} ${h * 0.76}h${-w * 0.68}z`);
    p.push(`M${w * 0.06} ${h * 0.1}h${w * 0.88}v${h * 0.08}h${-w * 0.88}z`);
    if (has('bucket', 'jug', 'can')) p.push(`M${w * 0.3} ${h * 0.1}q${w * 0.2} ${-h * 0.14} ${w * 0.4} 0`);
  } else if (has('bike')) {
    const r = Math.min(w * 0.18, h * 0.3);
    p.push(`M${w * 0.22 + r} ${h * 0.7}a${r} ${r} 0 1 1 ${-2 * r} 0a${r} ${r} 0 1 1 ${2 * r} 0`, `M${w * 0.78 + r} ${h * 0.7}a${r} ${r} 0 1 1 ${-2 * r} 0a${r} ${r} 0 1 1 ${2 * r} 0`);
    p.push(`M${w * 0.22} ${h * 0.7}l${w * 0.22} ${-h * 0.36}h${w * 0.24}l${w * 0.1} ${h * 0.36}M${w * 0.44} ${h * 0.34}l${w * 0.12} ${h * 0.36}l${w * 0.12} ${-h * 0.36}`);
  } else if (has('sled')) {
    p.push(`M${w * 0.04} ${h * 0.5}h${w * 0.82}q${w * 0.12} 0 ${w * 0.1} ${-h * 0.3}M${w * 0.06} ${h * 0.2}h${w * 0.8}v${h * 0.3}M${w * 0.2} ${h * 0.5}v${-h * 0.3}M${w * 0.6} ${h * 0.5}v${-h * 0.3}`);
  } else if (has('bench', 'chair', 'table', 'station')) {
    p.push(`M${w * 0.04} ${h * 0.4}h${w * 0.92}v${h * 0.1}h${-w * 0.92}z`, `M${w * 0.1} ${h * 0.5}v${h * 0.46}M${w * 0.9} ${h * 0.5}v${h * 0.46}`);
  } else if (has('rack', 'hooks', 'rail')) {
    p.push(`M${w * 0.04} ${h * 0.2}h${w * 0.92}`);
    for (let i = 1; i < 5; i++) p.push(`M${w * i * 0.2} ${h * 0.2}v${h * 0.3}q0 ${h * 0.1} ${w * 0.05} ${h * 0.05}`);
  } else {
    p.push(`M${w * 0.12} ${h * 0.22}h${w * 0.76}v${h * 0.72}h${-w * 0.76}z`, `M${w * 0.12} ${h * 0.22}l${w * 0.12} ${-h * 0.14}h${w * 0.76}l${-w * 0.12} ${h * 0.14}`);
  }
  return p.map((d) => `<path d="${d.replace(/-?\d+\.\d+/g, (m) => f1(Number(m)))}" fill="none" stroke="${INK}" stroke-width="1.1" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>`).join('');
}

// A 2D front drawing of an item at true proportions, scaled to fit maxW × maxH pixels.
export function itemFront(def, cat, { maxW = 84, maxH = 70, art = true } = {}) {
  const { w, h } = def.dims;
  const s = Math.min(maxW / w, maxH / h, 30);
  const W = w * s, H = h * s;
  // The offline file carries the drawings inside it (window.AE_ART); online they're files.
  const img = art && def.art ? `<image href="${window.AE_ART?.[def.art] ?? `content/${def.art}`}" x="${W * 0.1}" y="${H * 0.1}" width="${W * 0.8}" height="${H * 0.8}" preserveAspectRatio="xMidYMid meet"/>` : '';
  return `<svg class="front" viewBox="-2 -2 ${f1(W + 4)} ${f1(H + 4)}" width="${f1(W + 4)}" height="${f1(H + 4)}" aria-hidden="true">
    <rect x="0" y="${H - 3}" width="${W}" height="3" fill="${cat.color}"/>
    <rect x="0" y="0" width="${W}" height="${H}" fill="#fff" fill-opacity=".001" stroke="${SOFT}" stroke-dasharray="3 2" stroke-width="1"/>
    <g transform="scale(${f1(W / 100)} ${f1(H / 100)})">${img ? '' : silhouette(def, 100, 100)}</g>${img}
  </svg>`;
}

// ---------- the plan ----------
// opts: { scale, ghost: {rect, ok}, route, selected, showItems, wallHandles, activeWall, labels }
export function planSVG(st, content, nb, opts = {}) {
  const room = st.room;
  const pad = opts.wallHandles ? 2.5 : 1.9, T = 0.35; // margin (wider for the wall arrows), and wall thickness drawn outside the room
  const house = 1.6; // extra room below the plan for the house
  const { W, D } = room;
  const vb = `${-pad} ${-pad} ${W + pad * 2} ${D + pad * 2 + house}`;
  let g = `<rect x="${-pad}" y="${-pad}" width="${W + pad * 2}" height="${D + pad * 2 + house}" fill="${COLD}"/>`;
  // outside: a few drifts of snow (the moving wind replaces them once the site is set)
  if (!opts.housePoly) for (const [x, y] of [[-pad + 0.4, -pad + 1.1], [W + pad - 1.4, -pad + 0.8], [-pad + 0.3, D / 2], [W + pad - 1.2, D / 2 + 1]]) g += `<path d="M${x} ${y}q.3-.25 .6 0t.6 0" fill="none" stroke="#A9C6DE" stroke-width=".05"/>`;
  g += `<text x="${-pad + 0.25}" y="${-pad + 0.5}" font-size=".34" fill="#6E93B3" letter-spacing=".06">OUTSIDE · COLD</text>`;
  // the house, below the house wall: warm fill and simple siding. With a site, it's drawn at
  // its real size and place, so an entry at a corner shows the corner.
  const hy = D + T;
  if (opts.housePoly) {
    const pts = opts.housePoly.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
    const id = `hc${Math.random().toString(36).slice(2, 7)}`;
    g += `<clipPath id="${id}"><polygon points="${pts}"/></clipPath><polygon points="${pts}" fill="${WARM}"/>`;
    g += `<g clip-path="url(#${id})">${Array.from({ length: Math.ceil((pad + house) / 0.45) + 60 }, (_, k) => `<line x1="${-pad - 40}" y1="${hy + 0.45 * (k + 1) - 20}" x2="${W + pad + 40}" y2="${hy + 0.45 * (k + 1) - 20}" stroke="${WARM_LINE}" stroke-width=".025"/>`).join('')}</g>`;
    g += `<polygon points="${pts}" fill="none" stroke="${INK}" stroke-width=".1" opacity=".7"/>`;
    g += `<text x="${W / 2}" y="${D + pad + house - 0.45}" font-size=".38" text-anchor="middle" fill="#9A5548" letter-spacing=".06" paint-order="stroke" stroke="${WARM}" stroke-width=".1">THE HOUSE · WARM</text>`;
  } else {
    g += `<rect x="${-pad}" y="${hy}" width="${W + pad * 2}" height="${pad + house - T}" fill="${WARM}"/>`;
    for (let y = hy + 0.45; y < D + pad + house; y += 0.45) g += `<line x1="${-pad}" y1="${y}" x2="${W + pad}" y2="${y}" stroke="${WARM_LINE}" stroke-width=".025"/>`;
    g += `<rect x="${-pad}" y="${hy}" width="${W + pad * 2}" height=".12" fill="${INK}" opacity=".7"/>`;
    g += `<text x="${W / 2}" y="${D + pad + house - 0.45}" font-size=".38" text-anchor="middle" fill="#9A5548" letter-spacing=".06">THE HOUSE · WARM</text>`;
  }
  // the entry's floor: warm if insulated, cold if not
  g += `<rect x="0" y="0" width="${W}" height="${D}" fill="${room.insulated ? WARM : COLD}"/>`;
  if (room.insulated) for (let y = 0.45; y < D; y += 0.45) g += `<line x1="0" y1="${y}" x2="${W}" y2="${y}" stroke="${WARM_LINE}" stroke-width=".02" opacity=".6"/>`;
  // floor grid
  for (let x = 0.5; x < W; x += 0.5) g += `<line x1="${x}" y1="0" x2="${x}" y2="${D}" stroke="${Number.isInteger(x) ? '#CFCBC2' : '#E6E3DC'}" stroke-width="${Number.isInteger(x) ? 0.025 : 0.015}"/>`;
  for (let y = 0.5; y < D; y += 0.5) g += `<line x1="0" y1="${y}" x2="${W}" y2="${y}" stroke="${Number.isInteger(y) ? '#CFCBC2' : '#E6E3DC'}" stroke-width="${Number.isInteger(y) ? 0.025 : 0.015}"/>`;
  // passage
  if (opts.route?.length) {
    g += `<polyline points="${opts.route.map(([x, y]) => `${x},${y}`).join(' ')}" fill="none" stroke="${opts.routeOk === false ? '#F15C55' : '#7FBF8E'}" stroke-opacity=".35" stroke-width="${nb.room.pathWidthFt}" stroke-linejoin="round" stroke-linecap="round"/>`;
    g += `<polyline points="${opts.route.map(([x, y]) => `${x},${y}`).join(' ')}" fill="none" stroke="${INK}" stroke-opacity=".5" stroke-width=".05" stroke-dasharray=".25 .2"/>`;
  }
  // walls
  const wallRects = [
    { x: -T, y: -T, w: W + 2 * T, h: T }, { x: W, y: -T, w: T, h: D + 2 * T },
    { x: -T, y: D, w: W + 2 * T, h: T }, { x: -T, y: -T, w: T, h: D + 2 * T },
  ];
  wallRects.forEach((r, i) => {
    const on = opts.activeWall === i;
    const fixed = opts.wallHandles && i === HOUSE_WALL;
    const cls = fixed ? 'wall-fixed' : opts.wallHandles ? 'wall-handle' : 'wall-pick';
    g += `<rect class="${cls}" data-wall="${i}" x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="${on ? ACCENT : INK}">${fixed ? '<title>The house wall stays put</title>' : ''}</rect>`;
    if (room.insulated) g += `<path d="${insulation(r)}" fill="none" stroke="${WARM}" stroke-width=".05" pointer-events="none"/>`;
  });
  if (opts.wallHandles) g += wallGrips(room, T);
  // openings: break the wall, then draw the door leaf and swing, or the window's glass lines
  for (const d of room.doors) {
    const r = wallRect(room, d.wall, d.offset, d.width, 0);
    const seg = d.wall % 2 === 0 ? { x: r.x, y: d.wall === 0 ? -T : D, w: d.width, h: T } : { x: d.wall === 3 ? -T : W, y: r.y, w: T, h: d.width };
    g += `<rect x="${seg.x}" y="${seg.y}" width="${seg.w}" height="${seg.h}" fill="${PAPER}"/>`;
    g += doorSwing(room, d);
    const lx = seg.x + seg.w / 2, ly = seg.y + seg.h / 2;
    // Door labels sit outside the wall, except on the design plan, where the wall arrows go;
    // there they sit just inside, beside the door.
    const k = opts.wallHandles ? -0.75 : 0.75;
    const off = [[0, -k], [k, 0], [0, k], [-k, 0]][d.wall];
    g += `<text x="${lx + off[0]}" y="${ly + off[1] + 0.12}" font-size="${opts.wallHandles ? 0.3 : 0.38}" text-anchor="middle" fill="${SOFT}">${d.kind === 'exterior' ? 'OUTSIDE' : 'HOUSE'}</text>`;
    g += `<rect class="opening" data-ref="${d.id}" x="${seg.x - 0.1}" y="${seg.y - 0.1}" width="${seg.w + 0.2}" height="${seg.h + 0.2}" fill="transparent" ${opts.selected === d.id ? `stroke="${ACCENT}" stroke-width=".08"` : opts.wallHandles && d.kind !== 'interior' ? `stroke="${GAME}" stroke-width=".06" stroke-dasharray=".18 .1"` : ''}>${opts.wallHandles ? `<title>${d.kind === 'interior' ? 'Drag to slide the house door along the house wall' : 'Drag to move the outside door'}</title>` : ''}</rect>`;
  }
  for (const w of room.windows) {
    const r = wallRect(room, w.wall, w.offset, w.width, 0);
    const seg = w.wall % 2 === 0 ? { x: r.x, y: w.wall === 0 ? -T : D, w: w.width, h: T } : { x: w.wall === 3 ? -T : W, y: r.y, w: T, h: w.width };
    g += `<rect x="${seg.x}" y="${seg.y}" width="${seg.w}" height="${seg.h}" fill="${PAPER}" stroke="${INK}" stroke-width=".03"/>`;
    g += w.wall % 2 === 0 ? `<line x1="${seg.x}" y1="${seg.y + T / 2}" x2="${seg.x + seg.w}" y2="${seg.y + T / 2}" stroke="${INK}" stroke-width=".03"/>` : `<line x1="${seg.x + T / 2}" y1="${seg.y}" x2="${seg.x + T / 2}" y2="${seg.y + seg.h}" stroke="${INK}" stroke-width=".03"/>`;
    g += `<rect class="opening" data-ref="${w.id}" x="${seg.x - 0.1}" y="${seg.y - 0.1}" width="${seg.w + 0.2}" height="${seg.h + 0.2}" fill="transparent" ${opts.selected === w.id ? `stroke="${ACCENT}" stroke-width=".08"` : opts.wallHandles ? `stroke="${GAME}" stroke-width=".06" stroke-dasharray=".18 .1"` : ''}>${opts.wallHandles ? '<title>Drag to move this window</title>' : ''}</rect>`;
  }
  // fixtures
  // hook rails hang above benches and tables, so draw them last
  const high = (f) => ['rail', 'floatShelf'].includes(content.fixtures[f.id].kind);
  for (const f of [...room.fixtures].sort((a, b) => high(a) - high(b))) {
    const fill = content.fixtures[f.id].kind === 'container' && st.placed ? `${Math.round(freezerUse(st, content, f.uid))}/${Math.round(freezerCapacity(content, f))} ft³` : null;
    g += fixturePlan(content, f, opts.selected === f.uid, opts.hide === f.uid, fill);
  }
  // items
  if (opts.showItems) {
    const order = Object.entries(st.placed).sort(([, a], [, b]) => (a.m === 'wall') - (b.m === 'wall'));
    for (const [uid, spot] of order) {
      if (uid === opts.hide) continue;
      const def = itemDef(st, content, uid);
      const cat = nb.categories[def.category];
      let b = freeBox(room, def.dims, spot);
      if (spot.m === 'slot') { const f = room.fixtures.find((x) => x.uid === spot.f); if (f) b = slotBox(content, f, spot.level, spot.along, spot.rot ?? 0, def.dims); }
      if (!b) continue;
      const above = spot.m !== 'floor';
      g += `<g class="pitem" data-uid="${uid}"><rect x="${b.x + 0.03}" y="${b.y + 0.03}" width="${b.w - 0.06}" height="${b.d - 0.06}" rx=".06" fill="${cat.color}" fill-opacity="${above ? 0.25 : 0.55}" stroke="${opts.selected === uid ? ACCENT : INK}" stroke-width="${opts.selected === uid ? 0.08 : 0.035}" ${above ? 'stroke-dasharray=".14 .1"' : ''}/>
        ${b.w >= 0.9 && b.d >= 0.45 ? `<text x="${b.x + b.w / 2}" y="${b.y + b.d / 2 + 0.11}" font-size="${Math.min(0.32, b.w / 5)}" text-anchor="middle" fill="${INK}">${esc(cat.icon)} ${esc(clip(def.name, Math.floor(b.w * 4)))}</text>` : `<text x="${b.x + b.w / 2}" y="${b.y + b.d / 2 + 0.11}" font-size=".3" text-anchor="middle">${esc(cat.icon)}</text>`}</g>`;
    }
  }
  if (opts.ghost) {
    const r = opts.ghost.rect;
    g += `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.d}" fill="${opts.ghost.ok ? '#7FBF8E' : '#F15C55'}" fill-opacity=".45" stroke="${INK}" stroke-width=".05" stroke-dasharray=".15 .1" pointer-events="none"/>`;
  }
  // dimensions (on the design plan they sit inside the wall arrows instead)
  if (!opts.wallHandles) g += `<text x="${W / 2}" y="${-pad + 0.4}" font-size=".42" text-anchor="middle" fill="${SOFT}">${fmtFt(W)}</text>`;
  if (!opts.wallHandles) g += `<text x="${-pad + 0.4}" y="${D / 2}" font-size=".42" text-anchor="middle" fill="${SOFT}" transform="rotate(-90 ${-pad + 0.4} ${D / 2})">${fmtFt(D)}</text>`;
  const s = opts.scale;
  return `<svg class="plan2" viewBox="${vb}" ${s ? `width="${(W + pad * 2) * s}" height="${(D + pad * 2 + house) * s}"` : ''} data-pad="${pad}" font-family="IBM Plex Sans, sans-serif">${g}</svg>`;
}

// Coral arrows just outside the walls you can drag, pointing the way they move, and a lock on
// the house wall, so it's clear what moves.
function wallGrips(room, T) {
  const { W, D } = room;
  let g = '';
  // keep each arrow clear of door labels: the middle of the wall, else a quarter along
  const spot = (wall, L) => {
    const doors = room.doors.filter((d) => d.wall === wall);
    return [0.5, 0.25, 0.75].map((f) => L * f).find((c) => !doors.some((d) => c > d.offset - 0.9 && c < d.offset + d.width + 0.9)) ?? L / 2;
  };
  // An arrow-shaped tag pointing the way the wall moves, with the wall's length inside it.
  const tag = (cx, cy, dir, w, len) => {
    const [ux, uy] = [[0, -1], [1, 0], null, [-1, 0]][dir];
    const vx = -uy, vy = ux;
    // the body is wide and short, so the length always reads left to right
    const a = dir === 0 ? 0.72 : 1.5, b = dir === 0 ? 1.5 : 0.72, tip = 0.42; // along the point, across it
    const at = (al, ac) => [cx + ux * al + vx * ac, cy + uy * al + vy * ac];
    const pts = [at(-a / 2, b / 2), at(a / 2, b / 2), at(a / 2 + tip, 0), at(a / 2, -b / 2), at(-a / 2, -b / 2)];
    return `<g class="wall-handle grip" data-wall="${w}"><polygon points="${pts.map((p) => p.map((v) => v.toFixed(2)).join(',')).join(' ')}" fill="${ARROW}" stroke="#fff" stroke-width=".04" stroke-linejoin="round"/>
      <text x="${cx.toFixed(2)}" y="${(cy + 0.12).toFixed(2)}" font-size=".34" font-weight="600" text-anchor="middle" fill="#fff">${fmtFt(len)}</text><title>Drag to resize the room (${fmtFt(len)})</title></g>`;
  };
  g += tag(spot(0, W), -T - 0.55, 0, 0, W);
  g += tag(W + T + 0.95, spot(1, D), 1, 1, D);
  g += tag(-T - 0.95, spot(3, D), 3, 3, D);
  const lx = W * 0.18, ly = D + T / 2;
  g += `<g pointer-events="none"><rect x="${lx - 0.25}" y="${ly - 0.12}" width=".5" height=".38" rx=".06" fill="#fff"/><path d="M${lx - 0.14} ${ly - 0.12}v-.13a.14 .14 0 0 1 .28 0v.13" fill="none" stroke="#fff" stroke-width=".07"/></g>`;
  return g;
}

// A zigzag of batt insulation along a wall rect.
function insulation(r) {
  const along = r.w >= r.h, len = along ? r.w : r.h, t = along ? r.h : r.w, step = t * 0.9;
  let d = '';
  for (let k = 0, up = true; k <= len; k += step / 2, up = !up) {
    const a = (along ? r.x : r.y) + k, b = (along ? r.y : r.x) + (up ? t * 0.2 : t * 0.8);
    d += `${k ? 'L' : 'M'}${along ? a : b} ${along ? b : a}`;
  }
  return d;
}

function doorSwing(room, d) {
  const r = wallRect(room, d.wall, d.offset, d.width, 0);
  const w = d.width;
  // Hinge at the low end of the opening; the leaf opens into the room.
  const hinge = [[r.x, 0], [room.W, r.y], [r.x, room.D], [0, r.y]][d.wall];
  const n = [[0, 1], [-1, 0], [0, -1], [1, 0]][d.wall];
  const along = d.wall % 2 === 0 ? [1, 0] : [0, 1];
  const leaf = [hinge[0] + n[0] * w, hinge[1] + n[1] * w];
  const tip = [hinge[0] + along[0] * w, hinge[1] + along[1] * w];
  const sweep = d.wall >= 2 ? 1 : 0;
  return `<line x1="${hinge[0]}" y1="${hinge[1]}" x2="${leaf[0]}" y2="${leaf[1]}" stroke="${INK}" stroke-width=".05"/>
    <path d="M${leaf[0]} ${leaf[1]} A${w} ${w} 0 0 ${sweep} ${tip[0]} ${tip[1]}" fill="none" stroke="${INK}" stroke-width=".03" stroke-dasharray=".12 .1"/>`;
}

function fixturePlan(content, f, selected, hidden, fill = null) {
  if (hidden) return '';
  const def = content.fixtures[f.id];
  const r = fixtureRect(content, f);
  const stroke = selected ? ACCENT : INK, sw = selected ? 0.08 : 0.05;
  let inner = '';
  const vertical = r.w < r.d;
  if (def.kind === 'shelving') {
    for (let k = 1; k < 3; k++) inner += vertical ? `<line x1="${r.x + (r.w * k) / 3}" y1="${r.y}" x2="${r.x + (r.w * k) / 3}" y2="${r.y + r.d}" stroke="${INK}" stroke-width=".02"/>` : `<line x1="${r.x}" y1="${r.y + (r.d * k) / 3}" x2="${r.x + r.w}" y2="${r.y + (r.d * k) / 3}" stroke="${INK}" stroke-width=".02"/>`;
  } else if (def.kind === 'container') {
    inner += `<line x1="${r.x}" y1="${r.y}" x2="${r.x + r.w}" y2="${r.y + r.d}" stroke="${INK}" stroke-width=".02"/><line x1="${r.x + r.w}" y1="${r.y}" x2="${r.x}" y2="${r.y + r.d}" stroke="${INK}" stroke-width=".02"/>`;
  } else if (def.kind === 'rack') {
    for (let k = 1; k < 6; k++) inner += vertical ? `<line x1="${r.x}" y1="${r.y + (r.d * k) / 6}" x2="${r.x + r.w}" y2="${r.y + (r.d * k) / 6}" stroke="${INK}" stroke-width=".02"/>` : `<line x1="${r.x + (r.w * k) / 6}" y1="${r.y}" x2="${r.x + (r.w * k) / 6}" y2="${r.y + r.d}" stroke="${INK}" stroke-width=".02"/>`;
  }
  if (def.kind === 'bootRack') for (let k = 1; k < 4; k++) inner += vertical ? `<line x1="${r.x}" y1="${r.y + (r.d * k) / 4}" x2="${r.x + r.w}" y2="${r.y + (r.d * k) / 4}" stroke="${INK}" stroke-width=".02"/>` : `<line x1="${r.x + (r.w * k) / 4}" y1="${r.y}" x2="${r.x + (r.w * k) / 4}" y2="${r.y + r.d}" stroke="${INK}" stroke-width=".02"/>`;
  // Things mounted overhead (hook rails, floating shelves) are dashed, as plans show what's above.
  const dashed = def.kind === 'rail' || def.kind === 'floatShelf' ? 'stroke-dasharray=".2 .12"' : '';
  const label = { shelving: 'SHELF', rail: 'HOOKS', workSurface: def.id === 'counter' ? 'COUNTER' : 'TABLE', container: 'FREEZER', rack: 'DRYING RACK', seat: 'BENCH', floatShelf: 'FLOATING SHELF', bootRack: 'BOOT RACK' }[def.kind] ?? def.name;
  const cx = r.x + r.w / 2, cy = r.y + r.d / 2;
  const fs = Math.min(0.34, Math.max(r.w, r.d) / 8);
  const fillTxt = fill ? `<text x="${cx}" y="${cy + fs * 1.4}" font-size="${fs * 0.85}" text-anchor="middle" fill="${SOFT}" ${vertical ? `transform="rotate(-90 ${cx} ${cy})"` : ''}>${fill}</text>` : '';
  return `<g class="pfix" data-uid="${f.uid}"><rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.d}" fill="#fff" fill-opacity="${dashed ? 0.35 : 0.8}" stroke="${stroke}" stroke-width="${sw}" ${dashed}/>${inner}
    <text x="${cx}" y="${cy + fs / 3 - (dashed ? fs * 1.15 : 0)}" font-size="${fs}" text-anchor="middle" fill="${SOFT}" ${vertical ? `transform="rotate(-90 ${cx} ${cy})"` : ''} letter-spacing=".02">${label}</text>${fillTxt}</g>`;
}

// ---------- elevations ----------
// How a box shows on a wall's elevation, seen from inside the room. u runs left to right.
export function onWall(room, wall, b) {
  if (wall === 0) return { u: b.x, len: b.w, depth: b.y };
  if (wall === 1) return { u: b.y, len: b.d, depth: room.W - (b.x + b.w) };
  if (wall === 2) return { u: room.W - (b.x + b.w), len: b.w, depth: room.D - (b.y + b.d) };
  return { u: room.D - (b.y + b.d), len: b.d, depth: b.x };
}
// The other way: an elevation position back to a wall offset (the low-end measure).
export const alongFromU = (room, wall, u, len) => (wall < 2 ? u : wallLen(room, wall) - u - len);

export const NEAR_WALL = 3; // things within this many feet of a wall show on its elevation

// opts: { scale, ghost: {u, z, len, h, ok}, selected }
export function elevationSVG(st, content, nb, wall, opts = {}) {
  const room = st.room;
  const L = wallLen(room, wall), H = room.H;
  let g = `<rect x="0" y="0" width="${L}" height="${H}" fill="#fff"/>`;
  for (let z = 1; z < H; z++) g += `<line x1="0" y1="${H - z}" x2="${L}" y2="${H - z}" stroke="#E6E3DC" stroke-width=".02"/><text x="-.12" y="${H - z + 0.1}" font-size=".3" text-anchor="end" fill="${SOFT}">${z}′</text>`;
  for (let u = 1; u < L; u++) g += `<line x1="${u}" y1="0" x2="${u}" y2="${H}" stroke="#F0EDE6" stroke-width=".015"/>`;
  // openings on this wall
  for (const o of openingBoxes(room, { swings: false })) {
    const ow = o.kind === 'door' ? room.doors.find((d) => d.id === o.ref) : room.windows.find((w) => w.id === o.ref);
    if (ow.wall !== wall) continue;
    const u = wall < 2 ? ow.offset : L - ow.offset - ow.width;
    if (o.kind === 'door') g += `<rect x="${u}" y="${H - 7}" width="${ow.width}" height="7" fill="${PAPER}" stroke="${INK}" stroke-width=".05"/><line x1="${u}" y1="${H - 7}" x2="${u + ow.width}" y2="${H - 3.5}" stroke="${INK}" stroke-width=".02" stroke-dasharray=".15 .1"/><line x1="${u}" y1="${H}" x2="${u + ow.width}" y2="${H - 3.5}" stroke="${INK}" stroke-width=".02" stroke-dasharray=".15 .1"/><text x="${u + ow.width / 2}" y="${H - 7.2}" font-size=".3" text-anchor="middle" fill="${SOFT}">${ow.kind === 'exterior' ? 'OUTSIDE DOOR' : 'HOUSE DOOR'}</text>`;
    else g += `<rect x="${u}" y="${H - ow.sill - ow.height}" width="${ow.width}" height="${ow.height}" fill="#E3EEF7" stroke="${INK}" stroke-width=".05"/><line x1="${u + ow.width / 2}" y1="${H - ow.sill - ow.height}" x2="${u + ow.width / 2}" y2="${H - ow.sill}" stroke="${INK}" stroke-width=".02"/>`;
  }
  // fixtures and items near this wall, far ones first and fainter
  const things = [];
  for (const f of room.fixtures) {
    const rect = fixtureRect(content, f);
    const e = onWall(room, wall, { ...rect });
    if (e.depth > NEAR_WALL) continue;
    things.push({ depth: e.depth, svg: fixtureElev(content, f, e, H, e.depth > 0.3, opts.selected === f.uid) });
  }
  for (const [uid, spot] of Object.entries(st.placed)) {
    if (spot.m === 'in' || uid === opts.hide) continue;
    const def = itemDef(st, content, uid);
    let b = freeBox(room, def.dims, spot);
    if (spot.m === 'slot') { const f = room.fixtures.find((x) => x.uid === spot.f); if (f) b = slotBox(content, f, spot.level, spot.along, spot.rot ?? 0, def.dims); }
    if (!b) continue;
    const e = onWall(room, wall, b);
    if (e.depth > NEAR_WALL) continue;
    things.push({ depth: e.depth - 0.01, svg: itemElev(def, nb.categories[def.category], uid, e, b.z, H, e.depth > 1.2, opts.selected === uid) });
  }
  things.sort((a, b) => b.depth - a.depth);
  g += things.map((t) => t.svg).join('');
  if (opts.ghost) {
    const k = opts.ghost;
    g += `<rect x="${k.u}" y="${H - k.z - k.h}" width="${k.len}" height="${k.h}" fill="${k.ok ? '#7FBF8E' : '#F15C55'}" fill-opacity=".45" stroke="${INK}" stroke-width=".05" stroke-dasharray=".15 .1" pointer-events="none"/>`;
  }
  g += `<rect x="0" y="0" width="${L}" height="${H}" fill="none" stroke="${INK}" stroke-width=".08"/><line x1="-.3" y1="${H}" x2="${L + 0.3}" y2="${H}" stroke="${INK}" stroke-width=".12"/>`;
  const s = opts.scale;
  return `<svg class="elev2" viewBox="-.6 -.5 ${L + 1.2} ${H + 0.8}" ${s ? `width="${(L + 1.2) * s}" height="${(H + 0.8) * s}"` : ''} data-wall="${wall}" font-family="IBM Plex Sans, sans-serif">${g}</svg>`;
}

function fixtureElev(content, f, e, H, far, selected) {
  const def = content.fixtures[f.id];
  const { h } = def.dims;
  const op = far ? 0.45 : 1;
  const st = `stroke="${selected ? ACCENT : INK}" stroke-width="${selected ? 0.08 : 0.05}"`;
  const x = e.u, w = e.len;
  let s = '';
  switch (def.kind) {
    case 'shelving':
      s += `<rect x="${x}" y="${H - h}" width="${w}" height="${h}" fill="#fff" fill-opacity=".6" ${st}/>`;
      for (const l of levelsOf(content, f)) if (l.heightFt > 0 && l.heightFt < h) s += `<rect x="${x}" y="${H - l.heightFt - 0.06}" width="${w}" height=".08" fill="${INK}"/>`;
      s += `<rect x="${x}" y="${H - h}" width="${w}" height=".08" fill="${INK}"/>`;
      break;
    case 'rail': {
      const z = def.mountHeightFt;
      s += `<rect x="${x}" y="${H - z - def.dims.h}" width="${w}" height="${def.dims.h * 0.5}" fill="#fff" ${st}/>`;
      for (let k = 0.4; k < w; k += 0.6) s += `<path d="M${x + k} ${H - z - def.dims.h * 0.5}v.3q0 .15 .12 .08" fill="none" stroke="${INK}" stroke-width=".04"/>`;
      break;
    }
    case 'workSurface': case 'seat': {
      const top = def.kind === 'seat' ? 0.2 : 0.15;
      s += `<rect x="${x}" y="${H - h}" width="${w}" height="${top}" fill="#fff" ${st}/><rect x="${x + 0.1}" y="${H - h + top}" width=".12" height="${h - top}" fill="#fff" ${st}/><rect x="${x + w - 0.22}" y="${H - h + top}" width=".12" height="${h - top}" fill="#fff" ${st}/>`;
      break;
    }
    case 'container':
      s += `<rect x="${x}" y="${H - h}" width="${w}" height="${h}" fill="#F3F7FB" ${st}/><line x1="${x}" y1="${H - h + 0.35}" x2="${x + w}" y2="${H - h + 0.35}" stroke="${INK}" stroke-width=".03"/><text x="${x + w / 2}" y="${H - h / 2}" font-size=".32" text-anchor="middle" fill="${SOFT}">❄ FREEZER</text>`;
      break;
    case 'floatShelf': {
      const z = def.mountHeightFt;
      s += `<rect x="${x}" y="${H - z - def.dims.h}" width="${w}" height="${def.dims.h}" fill="#fff" ${st}/>`;
      for (const bx of [x + 0.3, x + w - 0.5]) s += `<path d="M${bx} ${H - z}v.45h.2" fill="none" stroke="${INK}" stroke-width=".04"/>`;
      break;
    }
    case 'bootRack':
      s += `<rect x="${x}" y="${H - h}" width=".08" height="${h}" fill="${INK}"/><rect x="${x + w - 0.08}" y="${H - h}" width=".08" height="${h}" fill="${INK}"/>`;
      s += `<line x1="${x}" y1="${H - 0.15}" x2="${x + w}" y2="${H - 0.15}" stroke="${INK}" stroke-width=".06"/><line x1="${x}" y1="${H - h}" x2="${x + w}" y2="${H - h}" stroke="${INK}" stroke-width=".04"/>`;
      break;
    case 'rack':
      s += `<rect x="${x}" y="${H - h}" width=".1" height="${h}" fill="${INK}"/><rect x="${x + w - 0.1}" y="${H - h}" width=".1" height="${h}" fill="${INK}"/>`;
      for (const l of levelsOf(content, f)) s += `<line x1="${x}" y1="${H - l.heightFt}" x2="${x + w}" y2="${H - l.heightFt}" stroke="${INK}" stroke-width=".05"/>`;
      s += `<line x1="${x}" y1="${H - h}" x2="${x + w}" y2="${H - h}" stroke="${INK}" stroke-width=".05"/>`;
      break;
    default:
      s += `<rect x="${x}" y="${H - h}" width="${w}" height="${h}" fill="#fff" ${st}/>`;
  }
  return `<g class="efix" data-uid="${f.uid}" opacity="${op}">${s}</g>`;
}

function itemElev(def, cat, uid, e, z, H, far, selected) {
  const h = def.dims.h;
  const y = H - z - h;
  const fs = Math.min(0.3, e.len / 4.5, h / 2.2);
  return `<g class="eitem" data-uid="${uid}" opacity="${far ? 0.45 : 1}"><rect x="${e.u + 0.03}" y="${y + 0.03}" width="${e.len - 0.06}" height="${h - 0.06}" rx=".05" fill="${cat.color}" fill-opacity=".55" stroke="${selected ? ACCENT : INK}" stroke-width="${selected ? 0.08 : 0.035}"/>
    <svg x="${e.u + e.len * 0.1}" y="${y + h * 0.08}" width="${e.len * 0.8}" height="${h * 0.84}" viewBox="0 0 100 100" preserveAspectRatio="none" opacity=".75">${silhouette(def, 100, 100)}</svg>
    ${e.len >= 0.7 && h >= 0.45 ? `<text x="${e.u + e.len / 2}" y="${y + h / 2 + fs / 3}" font-size="${fs}" text-anchor="middle" fill="${INK}" paint-order="stroke" stroke="#fff" stroke-width=".06">${esc(clip(def.name, Math.floor(e.len * 4.5)))}</text>` : ''}</g>`;
}

const clip = (t, n) => (t.length > n ? `${t.slice(0, Math.max(1, n - 1))}…` : t);
export const fmtFt = (v) => { const ft = Math.floor(v + 1e-6), inch = Math.round((v - ft) * 12); return inch ? `${ft}′ ${inch}″` : `${ft}′`; };
export { fixtureBoxes };
