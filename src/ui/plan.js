// 2D plan of the room, rotated so the viewing seat's wall is at the top.
// Other walls' fixtures and what's on them show faintly, hatched: they're someone else's to change.
import { zoneMap, pathPolyline, unkey } from '../rules/grid.js';
import { itemName, itemTags } from '../rules/placement.js';
import { ownerOf } from '../core/permissions.js';

const M = 3; // margin in cells

export function planFrame(room) {
  const S = Math.max(room.W, room.D) + M * 2;
  return { S, viewBox: `${-S / 2} ${-S / 2} ${S} ${S}` };
}

export const planTransform = (room, seat) => `rotate(${-seat * 90}) translate(${-room.W / 2} ${-room.D / 2})`;

export function renderPlan({ room, items, seat, content, seats, selected, overlay, hideUid, step }) {
  const s = content.settings, pal = s.palette;
  const { S, viewBox } = planFrame(room);
  const fs = Math.max(0.85, S / 28);
  const up = (x, y) => `transform="rotate(${seat * 90} ${x} ${y})"`;
  // Labels for a wall run along it, so side walls get vertical text that clears the doors.
  const along = (w, x, y) => { const rel = (w - seat + 4) % 4; return `transform="rotate(${seat * 90 + (rel === 1 ? 90 : rel === 3 ? -90 : 0)} ${x} ${y})"`; };
  const out = [];
  out.push(`<svg class="plan" viewBox="${viewBox}" role="img" aria-label="Floor plan, your wall at the top">`);
  out.push(`<defs>
    <pattern id="hatchCold" width="1" height="1" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="1" stroke="#9db8cf" stroke-width="0.08"/></pattern>
    <pattern id="dotWarm" width="1" height="1" patternUnits="userSpaceOnUse"><circle cx="0.5" cy="0.5" r="0.07" fill="#c9a46a"/></pattern>
    <pattern id="shadow" width="0.8" height="0.8" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><rect width="0.8" height="0.8" fill="${pal.gridMinor}"/><line x1="0" y1="0" x2="0" y2="0.8" stroke="${pal.inkSoft}" stroke-width="0.12"/></pattern>
  </defs>`);
  out.push(`<g id="plan-root" transform="${planTransform(room, seat)}">`);

  const zones = zoneMap(room, s);
  const zc = { Cold: pal.zoneCold, Buffer: pal.zoneBuffer, Warm: pal.zoneWarm };
  for (const [k, z] of zones) {
    const [i, j] = unkey(k);
    out.push(`<rect x="${i}" y="${j}" width="1.02" height="1.02" fill="${zc[z]}"/>`);
    if (z === 'Cold') out.push(`<rect x="${i}" y="${j}" width="1" height="1" fill="url(#hatchCold)"/>`);
    if (z === 'Warm') out.push(`<rect x="${i}" y="${j}" width="1" height="1" fill="url(#dotWarm)"/>`);
  }
  for (let i = 0; i <= room.W; i++) out.push(`<line x1="${i}" y1="0" x2="${i}" y2="${room.D}" stroke="${i % 2 ? pal.gridMinor : pal.gridMajor}" stroke-width="${i % 2 ? 0.04 : 0.07}"/>`);
  for (let j = 0; j <= room.D; j++) out.push(`<line x1="0" y1="${j}" x2="${room.W}" y2="${j}" stroke="${j % 2 ? pal.gridMinor : pal.gridMajor}" stroke-width="${j % 2 ? 0.04 : 0.07}"/>`);

  const line = pathPolyline(room).map((p) => p.join(',')).join(' ');
  out.push(`<polyline points="${line}" fill="none" stroke="${pal.ink}" stroke-opacity="0.07" stroke-width="${s.path.widthFt / s.units.cellFt}"/>`);
  out.push(`<polyline points="${line}" fill="none" stroke="${pal.ink}" stroke-opacity="0.5" stroke-width="0.08" stroke-dasharray="0.5 0.5"/>`);

  for (const name of ['interior', 'exterior']) out.push(swingPath(room, room.doors[name], pal.ink));

  // Fixtures
  const raised = (f) => (content.fixtures[f.fixtureId].mountHeightFt ?? 0) > 0;
  for (const f of [...room.fixtures].sort((a, b) => raised(a) - raised(b))) {
    if (f.uid === hideUid) continue;
    const def = content.fixtures[f.fixtureId];
    const r = f.rect;
    const shadow = f.mount === 'wall' && f.wall !== seat;
    const sel = selected === f.uid;
    const up_ = raised(f);
    out.push(`<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.d}" fill="${shadow ? 'url(#shadow)' : up_ ? 'none' : pal.paper}" fill-opacity="${up_ && shadow ? 0.5 : 1}" stroke="${sel ? pal.accent : pal.ink}" stroke-width="${sel ? 0.18 : 0.09}" ${up_ ? 'stroke-dasharray="0.35 0.2"' : ''}/>`);
    {
      const [cx, cy] = [r.x + r.w / 2, r.y + r.d / 2];
      if (!up_) out.push(text(clip(def.name, Math.max(r.w, r.d), fs * 0.7), cx, cy, fs * 0.7, pal.inkSoft, up(cx, cy)));
      const inside = Object.entries(room.placements).filter(([, p]) => p.host === f.uid && p.mode === 'container');
      if (inside.length) out.push(badge(`${inside.length}`, r.x + r.w - 0.2, r.y + 0.2, fs * 0.8, pal, up(r.x + r.w - 0.2, r.y + 0.2)));
    }
  }

  // Items: floor, then overhead, then own-wall items
  const order = { floor: 0, shelf: 1, wall: 2, overhead: 3 };
  const placed = Object.entries(room.placements).filter(([u, p]) => u !== hideUid && order[p.mode] !== undefined)
    .sort((a, b) => order[a[1].mode] - order[b[1].mode]);
  for (const [uid, p] of placed) {
    const owner = ownerOf(room, p);
    const faint = owner >= 0 && owner !== seat;
    const r = p.rect, rec = items[uid];
    if (faint) out.push('<g opacity="0.45">');
    const sel = selected === uid;
    const stroke = sel ? pal.accent : pal.ink;
    const [cx, cy] = [r.x + r.w / 2, r.y + r.d / 2];
    if (p.mode === 'floor') out.push(`<rect x="${r.x + 0.05}" y="${r.y + 0.05}" width="${r.w - 0.1}" height="${r.d - 0.1}" fill="#fff" fill-opacity="0.92" stroke="${stroke}" stroke-width="${sel ? 0.2 : 0.09}" stroke-dasharray="0.3 0.18"/>`);
    else out.push(`<rect x="${r.x + 0.1}" y="${r.y + 0.1}" width="${r.w - 0.2}" height="${r.d - 0.2}" fill="none" stroke="${stroke}" stroke-width="${sel ? 0.2 : 0.08}" stroke-dasharray="0.15 0.15"/>`);
    let name = itemName(content, rec);
    if (p.mode === 'overhead') name = `↑ ${name}`;
    if (p.mode === 'shelf') name = `▤ ${name}`;
    out.push(text(clip(name, Math.max(r.w, r.d) + 1, fs * 0.72), cx, cy, fs * 0.72, stroke, up(cx, cy)));
    if (overlay) {
      const tags = itemTags(content, rec).map((t) => s.tags[t].icon).join(' ');
      const def = content.items[rec.itemId];
      out.push(text(`${tags} ${def.dims.w}×${def.dims.d}′`, cx, cy + fs * 0.85, fs * 0.6, pal.inkSoft, up(cx, cy)));
    }
    if (faint) out.push('</g>');
  }

  // Walls with door and window openings
  out.push(wallLines(room, seat, pal));
  for (const name of ['interior', 'exterior']) {
    const d = room.doors[name];
    const [a, b] = seg(room, d.wall, d.offset, d.width);
    const sel = selected === `door:${name}`;
    out.push(`<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${sel ? pal.accent : pal.ink}" stroke-width="0.35" stroke-linecap="butt" stroke-dasharray="${name === 'exterior' ? '0.6 0.25' : 'none'}"/>`);
    const [mx, my] = mid(a, b, d.wall, room, -0.85);
    out.push(text(name === 'interior' ? 'interior door' : 'exterior door', mx, my, fs * 0.7, pal.ink, along(d.wall, mx, my)));
  }
  room.windows.forEach((w, i) => {
    const [a, b] = seg(room, w.wall, w.offset, w.width);
    const sel = selected === `window:${i}`;
    const n = [[0, 1], [-1, 0], [0, -1], [1, 0]][w.wall];
    out.push(`<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${pal.paper}" stroke-width="0.3"/>`);
    for (const o of [-0.12, 0.12]) out.push(`<line x1="${a[0] + n[0] * o}" y1="${a[1] + n[1] * o}" x2="${b[0] + n[0] * o}" y2="${b[1] + n[1] * o}" stroke="${sel ? pal.accent : pal.ink}" stroke-width="0.06"/>`);
  });
  // Wall names outside the room
  for (let w = 0; w < 4; w++) {
    const [a, b] = seg(room, w, 0, w % 2 ? room.D : room.W);
    const [mx, my] = mid(a, b, w, room, -2.1);
    const who = seats?.[w]?.name ?? content.settings.seatNames[w];
    out.push(text(w === seat ? `${who} · your wall` : who, mx, my, fs * 0.8, w === seat ? pal.ink : pal.inkSoft, along(w, mx, my), w === seat ? 600 : 400));
  }
  out.push(`<g id="ghost"></g>`);
  out.push(`</g></svg>`);
  return out.join('');
}

export function ghostMarkup(rect, ok, warn, pal) {
  if (!rect) return '';
  const fill = !ok ? pal.bad : warn ? '#E8C547' : pal.ok;
  return `<rect x="${rect.x}" y="${rect.y}" width="${rect.w}" height="${rect.d}" fill="${fill}" fill-opacity="0.45" stroke="${pal.accent}" stroke-width="0.16" stroke-dasharray="0.4 0.2"/>`;
}

export function ghostLine(a, b, ok, pal) {
  return `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${ok ? pal.accent : pal.bad}" stroke-width="0.5"/>`;
}

export function seg(room, wall, offset, width) {
  switch (wall) {
    case 0: return [[offset, 0], [offset + width, 0]];
    case 1: return [[room.W, offset], [room.W, offset + width]];
    case 2: return [[offset, room.D], [offset + width, room.D]];
    default: return [[0, offset], [0, offset + width]];
  }
}

function mid(a, b, wall, room, inset) {
  const n = [[0, 1], [-1, 0], [0, -1], [1, 0]][wall];
  return [(a[0] + b[0]) / 2 + n[0] * inset, (a[1] + b[1]) / 2 + n[1] * inset];
}

function wallLines(room, seat, pal) {
  const corners = [[0, 0], [room.W, 0], [room.W, room.D], [0, room.D]];
  const out = [];
  for (let w = 0; w < 4; w++) {
    const a = corners[w], b = corners[(w + 1) % 4];
    out.push(`<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${pal.ink}" stroke-width="${w === seat ? 0.32 : 0.14}" stroke-linecap="square"/>`);
  }
  return out.join('');
}

function swingPath(room, d, ink) {
  const [a] = seg(room, d.wall, d.offset, d.width);
  const r = d.width;
  const start = [0, Math.PI / 2, -Math.PI / 2, 0][d.wall];
  const p0 = [a[0] + r * Math.cos(start), a[1] + r * Math.sin(start)];
  const p1 = [a[0] + r * Math.cos(start + Math.PI / 2), a[1] + r * Math.sin(start + Math.PI / 2)];
  return `<path d="M${a[0]} ${a[1]} L${p0[0]} ${p0[1]} A${r} ${r} 0 0 1 ${p1[0]} ${p1[1]} Z" fill="${ink}" fill-opacity="0.04" stroke="${ink}" stroke-width="0.06" stroke-dasharray="0.25 0.2"/>`;
}

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function text(t, x, y, size, color, transform, weight = 400) {
  return `<text x="${x}" y="${y}" font-size="${size}" fill="${color}" font-weight="${weight}" text-anchor="middle" dominant-baseline="central" ${transform}>${esc(t)}</text>`;
}
function badge(t, x, y, size, pal, transform) {
  return `<g ${transform}><circle cx="${x}" cy="${y}" r="${size * 0.7}" fill="${pal.ink}"/><text x="${x}" y="${y}" font-size="${size * 0.8}" fill="${pal.paper}" text-anchor="middle" dominant-baseline="central">${esc(t)}</text></g>`;
}
function clip(t, widthCells, size) {
  const max = Math.max(3, Math.floor(widthCells / (size * 0.52)));
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}
