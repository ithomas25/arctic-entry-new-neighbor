// Placement geometry and validation. Every validator returns { ok, reason?, warn?, rect? }.
// Permissions (who may do it) live in core/permissions.js; this file only asks "does it fit?".
//
// Placements in room.placements:
//   floor     { mode, rect, rot }
//   overhead  { mode, rect, rot }
//   wall      { mode, wall, along, y, rect, rot }        along in cells from the wall's low end, y = bottom in ft
//   shelf     { mode, host, level, along, rect, rot }    along in cells from the host's low end
//   container { mode, host, rect, rot }
// `rect` is always the floor-plan footprint, so plan checks and adjacency work the same for every mode.
import {
  ftToCells, rectInRoom, rectsOverlap, rectCells, key, wallLength, wallSpanRect, wallOfRect,
  doorSwingCells, pathCells, wallOpenings, spanOnWall, spansOverlap,
} from './grid.js';

export const itemDef = (content, rec) => content.items[rec.itemId];
export const itemTags = (content, rec) => rec.tags ?? itemDef(content, rec).tags;
export const itemName = (content, rec) => rec.label || itemDef(content, rec).name;

// Feet as 2′5″.
export function ftIn(ft) {
  let f = Math.floor(ft + 1e-6), i = Math.round((ft - f) * 12);
  if (i === 12) { f += 1; i = 0; }
  return i ? `${f}′${i}″` : `${f}′`;
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// ---------- heights ----------

// Vertical extent [bottom, top] in feet. Two things may share floor squares when one sits
// fully above the other, such as a hook rail or hanging coats over a bench or counter.
export function fixtureSpan(content, f) {
  const d = content.fixtures[f.fixtureId];
  const b = d.mountHeightFt ?? 0;
  return [b, b + d.dims.h];
}
export const defaultHang = (content, rec) => Math.max(0.5, content.settings.heights.wallHangTopFt - itemDef(content, rec).dims.h);
export function itemSpan(content, rec, p) {
  const s = content.settings, h = itemDef(content, rec).dims.h;
  const mode = typeof p === 'string' ? p : p.mode;
  if (mode === 'wall') { const b = p.y ?? defaultHang(content, rec); return [b, b + h]; }
  if (mode === 'overhead') { const top = s.units.wallHeightFt; return [Math.max(3.5, top - h), top]; }
  return [0, h];
}
export const spansClear = (a, b) => a[1] <= b[0] + 1e-9 || b[1] <= a[0] + 1e-9;
// Raised fixtures (hook rails) hang on the wall and leave the floor under them usable.
export const isRaised = (content, f) => (content.fixtures[f.fixtureId].mountHeightFt ?? 0) > 0;

// ---------- sizes ----------

export function itemCells(content, rec, rot) {
  const s = content.settings, d = itemDef(content, rec).dims;
  const w = ftToCells(d.w, s), dd = ftToCells(d.d, s);
  return rot % 2 ? { w: dd, d: w } : { w, d: dd };
}

export function fixtureCells(content, fixtureId, rot) {
  const s = content.settings, d = content.fixtures[fixtureId].dims;
  const w = ftToCells(d.w, s), dd = ftToCells(d.d, s);
  return rot % 2 ? { w: dd, d: w } : { w, d: dd };
}

export function nearestWall(room, pt) {
  const dists = [pt[1], room.W - pt[0], room.D - pt[1], pt[0]];
  let best = 0;
  for (let i = 1; i < 4; i++) if (dists[i] < dists[best]) best = i;
  return { wall: best, dist: dists[best] };
}
const distToWall = (room, wall, pt) => [pt[1], room.W - pt[0], room.D - pt[1], pt[0]][wall];
export const alongWall = (wall, pt) => (wall % 2 === 0 ? pt[0] : pt[1]);

function snapOffset(room, wall, along, len) {
  return clamp(Math.round(along - len / 2), 0, wallLength(room, wall) - len);
}

function centered(pt, size) {
  return { x: Math.round(pt[0] - size.w / 2), y: Math.round(pt[1] - size.d / 2), w: size.w, d: size.d };
}

// ---------- fixtures ----------

// Wall-mounted fixtures always go on `ownWall` (the seat placing them), so a shelf can run
// right into the corner against a neighbour's wall instead of snapping onto theirs.
export function fixtureTarget(room, content, fixtureId, pt, rot = 0, ownWall = null) {
  const def = content.fixtures[fixtureId];
  const base = fixtureCells(content, fixtureId, 0);
  const wall = ownWall ?? nearestWall(room, pt).wall;
  const wantsWall = def.mount.includes('wall') && (!def.mount.includes('floor') || distToWall(room, wall, pt) <= base.d + 1);
  if (wantsWall) {
    const offset = snapOffset(room, wall, alongWall(wall, pt), base.w);
    return { fixtureId, mount: 'wall', wall, rot: 0, rect: wallSpanRect(room, wall, offset, base.w, base.d) };
  }
  return { fixtureId, mount: 'floor', wall: -1, rot, rect: centered(pt, fixtureCells(content, fixtureId, rot)) };
}

// A wall fixture placed from the elevation: `along` is the wall coordinate of its centre.
export function fixtureTargetOnWall(room, content, fixtureId, wall, along) {
  const base = fixtureCells(content, fixtureId, 0);
  const offset = snapOffset(room, wall, along, base.w);
  return { fixtureId, mount: 'wall', wall, rot: 0, rect: wallSpanRect(room, wall, offset, base.w, base.d) };
}

export function validateFixture(room, content, target, ignoreUid) {
  const def = content.fixtures[target.fixtureId];
  const s = content.settings;
  const r = target.rect;
  if (!rectInRoom(room, r)) return { ok: false, reason: 'Outside the room' };
  const span = fixtureSpan(content, target);
  for (const f of room.fixtures) {
    if (f.uid === ignoreUid || !rectsOverlap(f.rect, r)) continue;
    if (spansClear(fixtureSpan(content, f), span)) continue;
    return { ok: false, reason: `Overlaps the ${content.fixtures[f.fixtureId].name.toLowerCase()}` };
  }
  const raised = (def.mountHeightFt ?? 0) > 0;
  const cells = rectCells(r).map(([i, j]) => key(i, j));
  if (!raised) {
    for (const name of ['interior', 'exterior']) {
      const swing = doorSwingCells(room, room.doors[name]);
      if (cells.some((c) => swing.has(c))) return { ok: false, reason: `Blocks the ${name} door swing` };
    }
    const path = pathCells(room, s);
    if (cells.some((c) => path.has(c))) return { ok: false, reason: 'Blocks the clear path' };
  }
  if (target.mount === 'wall') {
    if (wallOfRect(room, r) !== target.wall) return { ok: false, reason: 'Must sit against a wall' };
    const sp = spanOnWall(r, target.wall);
    // Shelves may cover windows; nothing may cover a door.
    for (const o of wallOpenings(room)[target.wall]) {
      if (o.kind === 'door' && spansOverlap(o, sp)) return { ok: false, reason: 'Covers a door' };
    }
  }
  return { ok: true, rect: r };
}

// ---------- shelf slots ----------

// A host's long axis and extent. Wall-mounted hosts run along their wall; floor hosts
// along their longer side.
export function hostGeom(host) {
  const r = host.rect;
  const axis = host.mount === 'wall' ? (host.wall % 2 === 0 ? 'x' : 'y') : (r.w >= r.d ? 'x' : 'y');
  return axis === 'x' ? { axis, start: r.x, len: r.w, depth: r.d } : { axis, start: r.y, len: r.d, depth: r.w };
}

// Footprint of a slot on a host, flush to the wall side for wall-mounted hosts.
export function slotRect(host, along, alongLen, depthLen) {
  const r = host.rect, g = hostGeom(host);
  const a = g.start + along;
  if (g.axis === 'x') {
    const y = host.mount === 'wall' && host.wall === 2 ? r.y + r.d - depthLen : r.y;
    return { x: a, y, w: alongLen, d: depthLen };
  }
  const x = host.mount === 'wall' && host.wall === 1 ? r.x + r.w - depthLen : r.x;
  return { x, y: a, w: depthLen, d: alongLen };
}

// The item's length along the shelf and its depth into it, in cells, for a rotation.
export function slotSize(content, rec, rot) {
  const s = content.settings, d = itemDef(content, rec).dims;
  const w = ftToCells(d.w, s), dd = ftToCells(d.d, s);
  return rot % 2 ? { along: dd, depth: w } : { along: w, depth: dd };
}

function levelItems(room, hostUid, level, ignoreUid) {
  return Object.entries(room.placements).filter(([u, p]) => u !== ignoreUid && p.mode === 'shelf' && p.host === hostUid && p.level === level);
}

export function shelfTarget(room, content, rec, hostUid, level, alongCenter, rot = 0) {
  const host = room.fixtures.find((f) => f.uid === hostUid);
  if (!host) return { mode: 'shelf', host: null, level, along: 0, rot, rect: null };
  const sz = slotSize(content, rec, rot), g = hostGeom(host);
  const along = clamp(Math.round(alongCenter - sz.along / 2), 0, Math.max(0, g.len - sz.along));
  return { mode: 'shelf', host: hostUid, level, along, rot, rect: slotRect(host, along, sz.along, Math.min(sz.depth, g.depth)) };
}

// Dropped on a host in the plan: find the lowest level with a free slot near the pointer.
export function autoShelfTarget(room, content, items, uid, host, alongCenter, rot = 0) {
  const def = content.fixtures[host.fixtureId];
  let best = null;
  for (const r of [rot, 1 - rot]) {
    for (let lv = 0; lv < (def.levels?.length ?? 0); lv++) {
      const g = hostGeom(host), sz = slotSize(content, items[uid], r);
      const tries = [];
      for (let a = 0; a + sz.along <= g.len; a++) tries.push(a);
      tries.sort((x, y) => Math.abs(x + sz.along / 2 - alongCenter) - Math.abs(y + sz.along / 2 - alongCenter));
      for (const a of tries) {
        const t = { mode: 'shelf', host: host.uid, level: lv, along: a, rot: r, rect: slotRect(host, a, sz.along, Math.min(sz.depth, g.depth)) };
        if (validateItem(room, content, items, uid, t).ok) { best = t; break; }
      }
      if (best) return best;
    }
  }
  return shelfTarget(room, content, items[uid], host.uid, 0, alongCenter, rot);
}

// ---------- items ----------

export function fixtureAt(room, cell) {
  for (let k = room.fixtures.length - 1; k >= 0; k--) {
    const f = room.fixtures[k];
    const r = f.rect;
    if (cell[0] >= r.x && cell[0] < r.x + r.w && cell[1] >= r.y && cell[1] < r.y + r.d) return f;
  }
  return null;
}

// A target from a point on the plan. Wall items go on `ownWall`.
export function itemTarget(room, content, items, uid, mode, pt, rot = 0, ownWall = null) {
  const rec = items[uid];
  const size = itemCells(content, rec, rot);
  if (mode === 'floor' || mode === 'overhead') return { mode, rot, rect: centered(pt, size) };
  if (mode === 'wall') {
    const wall = ownWall ?? nearestWall(room, pt).wall;
    return wallTarget(room, content, rec, wall, alongWall(wall, pt), null, rot);
  }
  const cell = [Math.floor(pt[0]), Math.floor(pt[1])];
  const under = room.fixtures.filter((f) => cell[0] >= f.rect.x && cell[0] < f.rect.x + f.rect.w && cell[1] >= f.rect.y && cell[1] < f.rect.y + f.rect.d);
  if (mode === 'container') {
    const host = under.filter((f) => (content.fixtures[f.fixtureId].flags ?? []).includes('freezer')).pop() ?? under.pop() ?? null;
    return { mode, rot, host: host?.uid ?? null, rect: host ? { ...host.rect } : centered(pt, size) };
  }
  const host = under.filter((f) => content.fixtures[f.fixtureId].levels?.length).pop();
  if (!host) return { mode, rot, host: null, rect: centered(pt, size) };
  const g = hostGeom(host);
  return autoShelfTarget(room, content, items, uid, host, (g.axis === 'x' ? pt[0] : pt[1]) - g.start, rot);
}

// Wall items: `along` is the wall coordinate of the item's centre; y the bottom in feet.
export function wallTarget(room, content, rec, wall, along, y, rot = 0) {
  const s = content.settings;
  const size = itemCells(content, rec, 0);
  const offset = snapOffset(room, wall, along, size.w);
  const h = itemDef(content, rec).dims.h;
  const snap = s.heights.hangSnapFt;
  const bottom = y == null ? defaultHang(content, rec) : clamp(Math.round(y / snap) * snap, 0, s.units.wallHeightFt - h);
  return { mode: 'wall', wall, along: offset, y: bottom, rot, rect: wallSpanRect(room, wall, offset, size.w, size.d) };
}

export function hostLoad(room, content, items, hostUid, ignoreUid) {
  let sqft = 0;
  for (const [uid, p] of Object.entries(room.placements)) {
    if (p.host !== hostUid || uid === ignoreUid) continue;
    const d = itemDef(content, items[uid]).dims;
    sqft += d.w * d.d;
  }
  return { sqft };
}

// Elevation rectangles of a wall's openings: { from, to, y0, y1, kind } in cells and feet.
export function openingsOnWall(room, content, wall) {
  const s = content.settings;
  return wallOpenings(room)[wall].map((o) => (o.kind === 'door'
    ? { ...o, y0: 0, y1: s.doors.heightFt }
    : { ...o, y0: s.windows.sillFt, y1: s.windows.sillFt + s.windows.heightFt }));
}

export function validateItem(room, content, items, uid, target) {
  const rec = items[uid];
  const def = itemDef(content, rec);
  const s = content.settings;
  const allowed = def.placements.includes(target.mode);
  const r = target.rect;
  const others = Object.entries(room.placements).filter(([u]) => u !== uid);

  if (target.mode === 'floor') {
    if (!rectInRoom(room, r)) return { ok: false, reason: 'Outside the room' };
    const span = itemSpan(content, rec, 'floor');
    for (const f of room.fixtures) {
      if (rectsOverlap(f.rect, r) && !spansClear(fixtureSpan(content, f), span)) return { ok: false, reason: `The ${content.fixtures[f.fixtureId].name.toLowerCase()} is there` };
    }
    for (const [u, p] of others) {
      if (p.mode === 'floor' && rectsOverlap(p.rect, r)) return { ok: false, reason: `${itemName(content, items[u])} is there` };
      if (p.mode === 'wall' && rectsOverlap(p.rect, r) && !spansClear(itemSpan(content, items[u], p), span)) return { ok: false, reason: `Too tall to fit under ${itemName(content, items[u])}` };
    }
    const cells = rectCells(r).map(([i, j]) => key(i, j));
    for (const name of ['interior', 'exterior']) {
      const sw = doorSwingCells(room, room.doors[name]);
      if (cells.some((c) => sw.has(c))) return { ok: false, reason: `Blocks the ${name} door swing` };
    }
    const warns = [];
    if (!allowed) warns.push(`Not a final spot for this item: it goes outside at round end unless moved ${def.placements.map(modeWord).join(' or ')}`);
    const path = pathCells(room, s);
    const n = cells.filter((c) => path.has(c)).length;
    if (n) warns.push(`On the clear path (${n} square${n > 1 ? 's' : ''})`);
    return { ok: true, warn: warns.join('. ') || undefined, rect: r };
  }
  if (!allowed) return { ok: false, reason: `This item can't go ${modeWord(target.mode)}` };

  if (target.mode === 'overhead') {
    if (!rectInRoom(room, r)) return { ok: false, reason: 'Outside the room' };
    for (const [u, p] of others) if (p.mode === 'overhead' && rectsOverlap(p.rect, r)) return { ok: false, reason: `${itemName(content, items[u])} already hangs there` };
    return { ok: true, rect: r };
  }

  if (target.mode === 'wall') {
    if (!rectInRoom(room, r)) return { ok: false, reason: 'Too wide for this wall' };
    const hang = itemSpan(content, rec, target);
    if (hang[0] < -1e-9 || hang[1] > s.units.wallHeightFt + 1e-9) return { ok: false, reason: 'Hangs past the floor or ceiling' };
    const span = spanOnWall(r, target.wall);
    for (const o of openingsOnWall(room, content, target.wall)) {
      if (spansOverlap(o, span) && !spansClear([o.y0, o.y1], hang)) return { ok: false, reason: o.kind === 'door' ? 'Covers a door' : 'Covers a window' };
    }
    for (const f of room.fixtures) {
      if (content.fixtures[f.fixtureId].kind === 'rail') continue; // items hang on rails
      if (rectsOverlap(f.rect, r) && !spansClear(fixtureSpan(content, f), hang)) return { ok: false, reason: `The ${content.fixtures[f.fixtureId].name.toLowerCase()} is in the way at that height` };
    }
    for (const [u, p] of others) {
      if (p.mode === 'wall' && p.wall === target.wall && spansOverlap(span, spanOnWall(p.rect, p.wall)) && !spansClear(itemSpan(content, items[u], p), hang)) return { ok: false, reason: `${itemName(content, items[u])} already hangs there` };
      if ((p.mode === 'floor' || p.mode === 'shelf') && rectsOverlap(p.rect, r) && !spansClear(placedSpan(room, content, items, u, p), hang)) return { ok: false, reason: `${itemName(content, items[u])} is in the way at that height` };
    }
    return { ok: true, rect: r };
  }

  const host = room.fixtures.find((f) => f.uid === target.host);
  if (!host) return { ok: false, reason: target.mode === 'shelf' ? 'Drop it on a shelf, rack or work surface' : 'Drop it on a freezer' };
  const hdef = content.fixtures[host.fixtureId];

  if (target.mode === 'shelf') {
    const lvl = hdef.levels?.[target.level];
    if (!lvl) return { ok: false, reason: `The ${hdef.name.toLowerCase()} has no shelf there` };
    const g = hostGeom(host);
    const sz = slotSize(content, rec, target.rot ?? 0);
    const depthFt = sz.depth * s.units.cellFt;
    if (depthFt > lvl.depthFt + 1e-9) {
      const other = slotSize(content, rec, 1 - (target.rot ?? 0));
      const fitsTurned = other.depth * s.units.cellFt <= lvl.depthFt + 1e-9 && other.along <= g.len;
      return { ok: false, reason: fitsTurned ? `Hangs over the front of the ${ftIn(lvl.depthFt)} deep shelf: rotate it to fit` : `Too deep for a ${ftIn(lvl.depthFt)} deep shelf` };
    }
    if (def.dims.h > lvl.clearFt + 1e-9) return { ok: false, reason: `Too tall (${ftIn(def.dims.h)}) for the ${lvl.name} (${ftIn(lvl.clearFt)} clearance)` };
    if (target.along < 0 || target.along + sz.along > g.len) return { ok: false, reason: `Too long for the ${hdef.name.toLowerCase()}` };
    for (const [u, p] of levelItems(room, host.uid, target.level, uid)) {
      const o = slotSize(content, items[u], p.rot ?? 0);
      if (target.along < p.along + o.along && p.along < target.along + sz.along) return { ok: false, reason: `${itemName(content, items[u])} is already there` };
    }
    return { ok: true, rect: target.rect };
  }

  if (!(hdef.flags ?? []).includes('freezer')) return { ok: false, reason: 'Only freezers hold items inside' };
  const load = hostLoad(room, content, items, host.uid, uid);
  if (load.sqft + def.dims.w * def.dims.d > hdef.capacitySqFt) return { ok: false, reason: 'This freezer is full' };
  return { ok: true, rect: { ...host.rect } };
}

// Height range of something already placed, for stacking checks.
export function placedSpan(room, content, items, uid, p) {
  if (p.mode === 'shelf') {
    const host = room.fixtures.find((f) => f.uid === p.host);
    const lvl = content.fixtures[host.fixtureId].levels[p.level];
    return [lvl.heightFt, lvl.heightFt + itemDef(content, items[uid]).dims.h];
  }
  return itemSpan(content, items[uid], p);
}

export const modeWord = (m) => ({ floor: 'on the floor', shelf: 'on a shelf', wall: 'on a wall', overhead: 'on the overhead rail', container: 'in a freezer' }[m]);

// Is this placement a final, valid spot for the item (used at round end)?
export const isFinalSpot = (content, rec, p) => itemDef(content, rec).placements.includes(p.mode);
