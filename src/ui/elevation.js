// Elevation of one wall, seen from inside the room: shelves with their levels, hanging items at
// their heights, doors and windows, the overhead rail band, and low things standing in front.
// x runs in plan cells along the wall (left to right as you face it); y in feet, drawn 2 units per ft.
import { wallLength } from '../rules/grid.js';
import { itemName, itemDef, hostGeom, slotSize, openingsOnWall, ftIn } from '../rules/placement.js';
import { ownerOf } from '../core/permissions.js';

const YS = 2; // drawing units per foot (1 unit = 1 plan cell = 0.5 ft)

export function elevMap(room, wall, content) {
  const len = wallLength(room, wall);
  const H = content.settings.units.wallHeightFt;
  const flip = wall === 2 || wall === 3; // facing S or W from inside, the low end is on your right
  return {
    len, H,
    toX: (a) => (flip ? len - a : a),
    toAlong: (x) => (flip ? len - x : x),
    toY: (ft) => (H - ft) * YS,
    toFt: (y) => H - y / YS,
    span: (a0, a1) => (flip ? [len - a1, len - a0] : [a0, a1]),
  };
}

// The part of a plan rect that runs along a wall, and how far it stands from it (cells).
export function alongWall(room, wall, r) {
  if (wall === 0) return { a0: r.x, a1: r.x + r.w, dist: r.y };
  if (wall === 1) return { a0: r.y, a1: r.y + r.d, dist: room.W - (r.x + r.w) };
  if (wall === 2) return { a0: r.x, a1: r.x + r.w, dist: room.D - (r.y + r.d) };
  return { a0: r.y, a1: r.y + r.d, dist: r.x };
}

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clip = (t, w) => { const n = Math.max(3, Math.floor(w / 0.42)); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };

export function renderElevation({ room, items, wall, content, selected, seatName }) {
  const s = content.settings, pal = s.palette;
  const m = elevMap(room, wall, content);
  const near = 6; // things within 3 ft of the wall show in front of it
  const out = [];
  const rect = (x0, x1, y0ft, y1ft, attrs) => `<rect x="${x0}" y="${m.toY(y1ft)}" width="${x1 - x0}" height="${(y1ft - y0ft) * YS}" ${attrs}/>`;
  const label = (x, yft, t, size = 0.75, color = pal.ink, weight = 400) => `<text x="${x}" y="${m.toY(yft)}" font-size="${size}" fill="${color}" font-weight="${weight}" text-anchor="middle" dominant-baseline="central">${esc(t)}</text>`;
  const pad = 1.6;
  out.push(`<svg class="elev" viewBox="${-pad} ${-pad} ${m.len + pad * 2} ${m.H * YS + pad * 2 + 1.2}" role="img" aria-label="Elevation of ${esc(seatName)}'s wall">`);
  out.push(`<defs><pattern id="ohead" width="1" height="1" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="1" stroke="${pal.gridMajor}" stroke-width="0.06"/></pattern></defs>`);
  out.push('<g id="elev-root">');
  out.push(rect(0, m.len, 0, m.H, `fill="${pal.paper}" stroke="${pal.ink}" stroke-width="0.12"`));
  for (let x = 1; x < m.len; x++) out.push(`<line x1="${x}" y1="0" x2="${x}" y2="${m.H * YS}" stroke="${x % 2 ? pal.gridMinor : pal.gridMajor}" stroke-width="${x % 2 ? 0.03 : 0.05}"/>`);
  for (let f = 0.5; f < m.H; f += 0.5) out.push(`<line x1="0" y1="${m.toY(f)}" x2="${m.len}" y2="${m.toY(f)}" stroke="${f % 1 ? pal.gridMinor : pal.gridMajor}" stroke-width="${f % 1 ? 0.03 : 0.05}"/>`);
  // Height marks on the left edge.
  for (let f = 1; f < m.H; f++) out.push(`<text x="-0.35" y="${m.toY(f)}" font-size="0.6" fill="${pal.inkSoft}" text-anchor="end" dominant-baseline="central">${f}′</text>`);
  const ob = s.heights.overheadBottomFt;
  out.push(rect(0, m.len, ob, m.H, `fill="url(#ohead)" stroke="${pal.gridMajor}" stroke-width="0.05" stroke-dasharray="0.3 0.2"`));
  out.push(label(m.len / 2, (ob + m.H) / 2, 'overhead rail', 0.6, pal.inkSoft));

  for (const o of openingsOnWall(room, content, wall)) {
    const [x0, x1] = m.span(o.from, o.to);
    out.push(rect(x0, x1, o.y0, o.y1, `fill="#FFFFFF" stroke="${pal.ink}" stroke-width="0.12"`));
    const nm = o.kind === 'door' ? (room.doors.interior.wall === wall && room.doors.interior.offset === o.from ? 'interior door' : 'exterior door') : 'window';
    out.push(label((x0 + x1) / 2, (o.y0 + o.y1) / 2, nm, 0.65, pal.inkSoft));
  }

  // Low things standing in front of this wall, as faint silhouettes.
  const ghostly = [];
  for (const f of room.fixtures) {
    if (f.mount === 'wall' && f.wall === wall) continue;
    const a = alongWall(room, wall, f.rect);
    if (a.dist > near || a.a1 <= 0 || a.a0 >= m.len) continue;
    const def = content.fixtures[f.fixtureId];
    const [x0, x1] = m.span(a.a0, a.a1);
    const b = def.mountHeightFt ?? 0;
    ghostly.push(rect(x0, x1, b, b + def.dims.h, `fill="${pal.gridMinor}" fill-opacity=".35" stroke="${pal.inkSoft}" stroke-width="0.05" stroke-dasharray="0.25 0.15" data-uid="${f.uid}" data-kind="fixture"`));
  }
  for (const [uid, p] of Object.entries(room.placements)) {
    if (p.mode !== 'floor') continue;
    const a = alongWall(room, wall, p.rect);
    if (a.dist > near) continue;
    const [x0, x1] = m.span(a.a0, a.a1);
    const h = itemDef(content, items[uid]).dims.h;
    ghostly.push(rect(x0 + 0.05, x1 - 0.05, 0, h, `fill="#FFFFFF" fill-opacity=".5" stroke="${selected === uid ? pal.accent : pal.inkSoft}" stroke-width="0.05" stroke-dasharray="0.2 0.12" data-uid="${uid}" data-kind="item"`));
  }
  out.push(`<g class="near">${ghostly.join('')}</g>`);

  // Fixtures on this wall.
  for (const f of room.fixtures.filter((x) => x.mount === 'wall' && x.wall === wall)) {
    const def = content.fixtures[f.fixtureId];
    const g = hostGeom(f);
    const [x0, x1] = m.span(g.start, g.start + g.len);
    const sel = selected === f.uid;
    const stroke = sel ? pal.accent : pal.ink;
    const b = def.mountHeightFt ?? 0;
    out.push(`<g data-uid="${f.uid}" data-kind="fixture">`);
    if (def.kind === 'shelving') {
      out.push(rect(x0, x0 + 0.18, 0, def.dims.h, `fill="${pal.ink}" fill-opacity=".85"`));
      out.push(rect(x1 - 0.18, x1, 0, def.dims.h, `fill="${pal.ink}" fill-opacity=".85"`));
      out.push(rect(x0, x1, 0, def.dims.h, `fill="${sel ? pal.accent : pal.paper}" fill-opacity="${sel ? 0.08 : 0.4}" stroke="${stroke}" stroke-width="${sel ? 0.16 : 0.08}"`));
      for (const l of def.levels) {
        if (l.heightFt > 0) out.push(rect(x0, x1, l.heightFt - 0.08, l.heightFt, `fill="${pal.ink}" fill-opacity=".8"`));
        out.push(`<text x="${x1 - 0.25}" y="${m.toY(l.heightFt + Math.min(l.clearFt, 1.6) - 0.22)}" font-size="0.45" fill="${pal.inkSoft}" text-anchor="end">${ftIn(l.clearFt)}</text>`);
      }
      out.push(label((x0 + x1) / 2, def.dims.h + 0.28, `${def.name} · ${ftIn(def.dims.d)} deep`, 0.5, pal.inkSoft));
    } else if (def.kind === 'rail') {
      out.push(rect(x0, x1, b, b + def.dims.h, `fill="${pal.paper}" stroke="${stroke}" stroke-width="0.1"`));
      for (let x = x0 + 0.6; x < x1; x += 1.2) out.push(`<path d="M${x} ${m.toY(b)} v0.5 q0 0.35 0.3 0.35" fill="none" stroke="${stroke}" stroke-width="0.08"/>`);
      out.push(label((x0 + x1) / 2, b + def.dims.h + 0.25, def.name, 0.5, pal.inkSoft));
    } else {
      out.push(rect(x0, x1, b, b + def.dims.h, `fill="${pal.paper}" stroke="${stroke}" stroke-width="0.1"`));
      out.push(label((x0 + x1) / 2, b + def.dims.h / 2, def.name, 0.55, pal.inkSoft));
    }
    out.push('</g>');
  }

  // Items on this wall: on its shelves, hanging on it, and overhead near it.
  for (const [uid, p] of Object.entries(room.placements)) {
    const rec = items[uid];
    const def = itemDef(content, rec);
    let x0, x1, y0, dashed = false;
    if (p.mode === 'shelf') {
      const host = room.fixtures.find((f) => f.uid === p.host);
      if (!host || host.mount !== 'wall' || host.wall !== wall) continue;
      const g = hostGeom(host), sz = slotSize(content, rec, p.rot ?? 0);
      [x0, x1] = m.span(g.start + p.along, g.start + p.along + sz.along);
      y0 = content.fixtures[host.fixtureId].levels[p.level].heightFt;
    } else if (p.mode === 'wall' && p.wall === wall) {
      [x0, x1] = m.span(p.along, p.along + (p.wall % 2 === 0 ? p.rect.w : p.rect.d));
      y0 = p.y;
    } else if (p.mode === 'overhead') {
      const a = alongWall(room, wall, p.rect);
      if (a.dist > near) continue;
      [x0, x1] = m.span(a.a0, a.a1);
      y0 = Math.max(3.5, m.H - def.dims.h);
      dashed = true;
    } else continue;
    const sel = selected === uid;
    const stroke = sel ? pal.accent : pal.ink;
    out.push(`<g data-uid="${uid}" data-kind="item" ${ownerOf(room, p) >= 0 && ownerOf(room, p) !== wall ? 'opacity=".5"' : ''}>`);
    out.push(rect(x0 + 0.04, x1 - 0.04, y0, y0 + def.dims.h, `fill="#FFFFFF" fill-opacity="${dashed ? 0.4 : 0.92}" stroke="${stroke}" stroke-width="${sel ? 0.16 : 0.07}" stroke-dasharray="${dashed ? '0.3 0.2' : '0.22 0.12'}"`));
    out.push(label((x0 + x1) / 2, y0 + def.dims.h / 2, clip(itemName(content, rec), x1 - x0), 0.5, stroke));
    out.push('</g>');
  }
  out.push(`<line x1="${-pad}" y1="${m.toY(0)}" x2="${m.len + pad}" y2="${m.toY(0)}" stroke="${pal.ink}" stroke-width="0.14"/>`);
  out.push(`<text x="${m.len / 2}" y="${m.toY(0) + 1}" font-size="0.65" fill="${pal.ink}" font-weight="600" text-anchor="middle" dominant-baseline="central">${esc(seatName)}'s wall · ${ftIn(m.len * s.units.cellFt)} long · ${ftIn(m.H)} high</text>`);
  out.push('<g id="elev-ghost"></g></g></svg>');
  return out.join('');
}

export function elevGhost(m, box, ok, warn, pal) {
  if (!box) return '';
  const fill = !ok ? pal.bad : warn ? '#E8C547' : pal.ok;
  const [x0, x1] = m.span(box.a0, box.a1);
  return `<rect x="${x0}" y="${m.toY(box.y1)}" width="${x1 - x0}" height="${(box.y1 - box.y0) * YS}" fill="${fill}" fill-opacity="0.45" stroke="${pal.accent}" stroke-width="0.14" stroke-dasharray="0.3 0.18"/>`;
}
