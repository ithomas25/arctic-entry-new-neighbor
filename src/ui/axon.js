// Axonometric line drawings, drawn as SVG at true scale (px per foot), in the
// paper-model style: items as dashed volume boxes, fixtures as solid line models.
const COS = Math.cos(Math.PI / 6), SIN = 0.5;

// Project a point in feet (x across, z deep, y up) to the drawing plane.
const P = (x, y, z, s) => [(x - z) * COS * s, ((x + z) * SIN - y) * s];
const pts = (list) => list.map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' ');

function boxFaces(x, y, z, w, h, d, s) {
  const c = (dx, dy, dz) => P(x + dx, y + dy, z + dz, s);
  return {
    top: [c(0, h, 0), c(w, h, 0), c(w, h, d), c(0, h, d)],
    left: [c(0, 0, d), c(w, 0, d), c(w, h, d), c(0, h, d)],
    right: [c(w, 0, 0), c(w, 0, d), c(w, h, d), c(w, h, 0)],
    edges: [
      [c(0, h, 0), c(w, h, 0)], [c(w, h, 0), c(w, h, d)], [c(w, h, d), c(0, h, d)], [c(0, h, d), c(0, h, 0)],
      [c(0, 0, d), c(w, 0, d)], [c(w, 0, d), c(w, 0, 0)],
      [c(0, 0, d), c(0, h, d)], [c(w, 0, d), c(w, h, d)], [c(w, 0, 0), c(w, h, 0)],
    ],
  };
}

function box(x, y, z, w, h, d, s, { dashed = false, fill = '#FAF8F3', stroke = '#1E1E1E', sw = 1, opacity = 1 } = {}) {
  const f = boxFaces(x, y, z, w, h, d, s);
  const dash = dashed ? ' stroke-dasharray="3 2"' : '';
  return `<g opacity="${opacity}">
    <polygon points="${pts(f.top)}" fill="${fill}"/><polygon points="${pts(f.left)}" fill="${fill}" fill-opacity=".85"/><polygon points="${pts(f.right)}" fill="${fill}" fill-opacity=".7"/>
    ${f.edges.map(([a, b]) => `<line x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}" stroke="${stroke}" stroke-width="${sw}"${dash}/>`).join('')}
  </g>`;
}

const line = (a, b, s, attrs = '') => {
  const p = P(...a, s), q = P(...b, s);
  return `<line x1="${p[0].toFixed(1)}" y1="${p[1].toFixed(1)}" x2="${q[0].toFixed(1)}" y2="${q[1].toFixed(1)}" stroke="#1E1E1E" stroke-width="1" ${attrs}/>`;
};

function frame(w, h, d, s, pad = 4) {
  const xs = [P(0, 0, d, s)[0], P(w, 0, 0, s)[0]];
  const ys = [P(0, h, 0, s)[1], P(w, 0, d, s)[1]];
  const x0 = Math.min(...xs) - pad, y0 = Math.min(...ys) - pad;
  return { x0, y0, W: Math.max(...xs) - x0 + pad, H: Math.max(...ys) - y0 + pad };
}

// An item: its dashed volume box at true size, with its line drawing inside when it has one.
// `accent` colours the goal stripe on the box's base.
export function itemAxon(def, { scale = 12, accent = null, art = null, maxH = null } = {}) {
  const { w, d, h } = def.dims;
  let s = scale;
  let fr = frame(w, h, d, s);
  if (maxH && fr.H > maxH) { s = (s * maxH) / fr.H; fr = frame(w, h, d, s); }
  const lid = Math.min(h * 0.82, h - 0.15);
  let inner = line([0, lid, d], [w, lid, d], s, 'stroke-opacity=".35"') + line([w, lid, d], [w, lid, 0], s, 'stroke-opacity=".35"');
  const base = accent ? `<polygon points="${pts(boxFaces(0, 0, 0, w, 0.0001, d, s).top)}" fill="${accent}" fill-opacity=".55"/>` : '';
  let img = '';
  if (art) {
    const c = P(w / 2, h / 2, d / 2, s);
    const size = Math.min(fr.W, fr.H) * 0.62;
    img = `<image href="${art}" x="${(c[0] - size / 2).toFixed(1)}" y="${(c[1] - size / 2).toFixed(1)}" width="${size.toFixed(1)}" height="${size.toFixed(1)}"/>`;
    inner = '';
  }
  return `<svg class="axon" viewBox="${fr.x0.toFixed(1)} ${fr.y0.toFixed(1)} ${fr.W.toFixed(1)} ${fr.H.toFixed(1)}" width="${fr.W.toFixed(0)}" height="${fr.H.toFixed(0)}" aria-hidden="true">
    ${base}${box(0, 0, 0, w, h, d, s, { dashed: true, fill: '#FFFFFF' })}${inner}${img}</svg>`;
}

// A fixture: a solid line model whose details follow its kind.
export function fixtureAxon(def, { scale = 9, maxH = null } = {}) {
  const { w, d, h } = def.dims;
  const lift = def.mountHeightFt ? Math.min(def.mountHeightFt, 1.2) : 0;
  let s = scale;
  let fr = frame(w, h + lift, d, s);
  if (maxH && fr.H > maxH) { s = (s * maxH) / fr.H; fr = frame(w, h + lift, d, s); }
  let body = '';
  switch (def.kind) {
    case 'shelving': {
      body += box(0, 0, 0, 0.1, h, d, s) + box(w - 0.1, 0, 0, 0.1, h, d, s) + box(0, 0, 0, w, h, 0.08, s, { fill: '#F1F0EC' });
      for (const l of def.levels ?? []) body += box(0, Math.min(l.heightFt, h - 0.08), 0, w, 0.08, d, s);
      break;
    }
    case 'workSurface': case 'seat': {
      const top = def.kind === 'seat' ? 0.2 : 0.15;
      body += box(0, h - top, 0, w, top, d, s);
      for (const [x, z] of [[0, 0], [w - 0.15, 0], [0, d - 0.15], [w - 0.15, d - 0.15]]) body += box(x, 0, z, 0.15, h - top, 0.15, s);
      break;
    }
    case 'container':
      body += box(0, 0, 0, w, h, d, s) + line([0, h * 0.86, d], [w, h * 0.86, d], s) + line([w, h * 0.86, d], [w, h * 0.86, 0], s);
      body += line([w * 0.35, h * 0.93, d], [w * 0.65, h * 0.93, d], s, 'stroke-width="2"');
      break;
    case 'rack':
      body += box(0, 0, 0, 0.1, h, d, s) + box(w - 0.1, 0, 0, 0.1, h, d, s);
      for (const l of def.levels ?? []) for (const z of [0.2, d / 2, d - 0.2]) body += line([0, l.heightFt, z], [w, l.heightFt, z], s);
      body += line([0, h, d / 2], [w, h, d / 2], s);
      break;
    case 'floatShelf':
      body += box(0, lift, 0, w, h, d, s);
      for (const x of [0.3, w - 0.4]) body += line([x, lift, 0.05], [x, lift - 0.4, 0.05], s) + line([x, lift - 0.4, 0.05], [x, lift, d * 0.7], s);
      break;
    case 'bootRack':
      body += box(0, 0, 0, 0.08, h, d, s) + box(w - 0.08, 0, 0, 0.08, h, d, s) + box(0, 0.1, 0, w, 0.06, d, s) + line([0, h, d / 2], [w, h, d / 2], s);
      break;
    case 'rail':
      body += box(0, lift, 0, w, h, d * 0.4, s);
      for (let x = 0.4; x < w; x += 0.8) body += line([x, lift + h * 0.4, d * 0.4], [x, lift - 0.35, d * 0.9], s);
      break;
    default:
      body += box(0, 0, 0, w, h, d, s);
  }
  return `<svg class="axon" viewBox="${fr.x0.toFixed(1)} ${fr.y0.toFixed(1)} ${fr.W.toFixed(1)} ${fr.H.toFixed(1)}" width="${fr.W.toFixed(0)}" height="${fr.H.toFixed(0)}" aria-hidden="true">${body}</svg>`;
}

// The barge: everything drafted rides on one deck, packed in rows; it fills as freight is spent.
export function bargeAxon(cargo, { pct = 0, deckW = 22, deckD = 9 } = {}) {
  const s = 8;
  const hull = 1.6;
  const c = (x, y, z) => P(x, y, z, s);
  // Hull: a tray with sloped bow, in line drawing.
  const hullPoly = [c(0, 0, deckD), c(deckW, 0, deckD), c(deckW + 1.2, hull, deckD), c(-1.2, hull, deckD)];
  const sidePoly = [c(deckW, 0, deckD), c(deckW, 0, 0), c(deckW + 1.2, hull, 0), c(deckW + 1.2, hull, deckD)];
  const deck = [c(-1.2, hull, 0), c(deckW + 1.2, hull, 0), c(deckW + 1.2, hull, deckD), c(-1.2, hull, deckD)];
  let out = `<polygon points="${pts(deck)}" fill="#F1F0EC" stroke="#1E1E1E"/><polygon points="${pts(hullPoly)}" fill="#E3EEF7" stroke="#1E1E1E"/><polygon points="${pts(sidePoly)}" fill="#D5E3EF" stroke="#1E1E1E"/>`;
  out += `<path d="M${c(-4, 0.2, deckD + 1.5).join(' ')} Q${c(deckW / 2, -0.4, deckD + 2.5).join(' ')} ${c(deckW + 4, 0.2, deckD + 1.5).join(' ')}" fill="none" stroke="#9db8cf" stroke-dasharray="4 4"/>`;
  // Pack cargo in rows from the stern, stacking a second layer when the deck is full.
  const placed = [];
  let x = 0.3, z = 0.3, rowD = 0, layer = 0, layerH = 0, y0 = hull;
  for (const it of cargo) {
    const { w, d, h } = it.dims;
    if (x + w > deckW - 0.3) { x = 0.3; z += rowD + 0.2; rowD = 0; }
    if (z + d > deckD - 0.3) { layer++; x = 0.3; z = 0.3; rowD = 0; y0 += layerH + 0.05; layerH = 0; }
    placed.push({ x, y: y0, z, w, h, d, color: it.color });
    x += w + 0.2; rowD = Math.max(rowD, d); layerH = Math.max(layerH, h);
  }
  placed.sort((a, b) => a.y - b.y || (a.x + a.z) - (b.x + b.z));
  for (const p of placed) out += box(p.x, p.y, p.z, p.w, p.h, p.d, s, { dashed: true, fill: p.color ?? '#FFFFFF', sw: 0.8 });
  const f2 = frame(deckW + 1.2, Math.max(6, y0 + layerH), deckD + 2.5, s, 10);
  return `<svg class="barge" viewBox="${f2.x0.toFixed(1)} ${f2.y0.toFixed(1)} ${f2.W.toFixed(1)} ${f2.H.toFixed(1)}" role="img" aria-label="Barge ${pct}% full">${out}</svg>`;
}
