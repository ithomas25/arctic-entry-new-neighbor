// The New Neighbor: room geometry, placement rules, the passage check, auto layout and scoring.
// Everything is in feet. Walls: 0 north (y = 0), 1 east (x = W), 2 south (y = D), 3 west (x = 0).
// Openings and wall items measure `offset`/`along` from the wall's low end (x for N/S, y for E/W).
// Every solid thing is a 3D box {x, y, z, w, d, h} (z is height above the floor), so a hook rail
// can sit above a bench and boots can go under a counter.

import { doorExposure } from './wind.js';
const EPS = 1e-6;
export const HOUSE_WALL = 2; // the south wall, against the house: it never moves
export const wallLen = (room, w) => (w % 2 === 0 ? room.W : room.D);
export const vol = (dims) => dims.w * dims.d * dims.h;
const snap = (v, s = 0.5) => Math.round(v / s) * s;

export function boxesOverlap(a, b) {
  return a.x < b.x + b.w - EPS && b.x < a.x + a.w - EPS && a.y < b.y + b.d - EPS && b.y < a.y + a.d - EPS
    && a.z < b.z + b.h - EPS && b.z < a.z + a.h - EPS;
}
const inRoom = (room, b) => b.x >= -EPS && b.y >= -EPS && b.x + b.w <= room.W + EPS && b.y + b.d <= room.D + EPS && b.z + b.h <= room.H + EPS;

// A rect of depth `depth` against wall `wall`, starting `along` from its low end.
export function wallRect(room, wall, along, len, depth) {
  if (wall === 0) return { x: along, y: 0, w: len, d: depth };
  if (wall === 2) return { x: along, y: room.D - depth, w: len, d: depth };
  if (wall === 1) return { x: room.W - depth, y: along, w: depth, d: len };
  return { x: 0, y: along, w: depth, d: len };
}

// ---------- fixtures ----------
// The New Neighbor adds a floating shelf and a boot rack, and hangs wet things over the drying
// rack's bars. Those live in neighbor.json so the shared fixture list (used by version 1) stays as is.
export function v2Fixtures(list, nb) {
  const over = nb.fixtureOverrides ?? {};
  return [...list.map((f) => (over[f.id] ? { ...f, ...over[f.id] } : f)), ...(nb.extraFixtures ?? [])];
}

export function fixtureDef(content, id) {
  const def = content.fixtures[id];
  if (def.kind === 'seat' && !def.levels) return { ...def, levels: [{ heightFt: def.dims.h, clearFt: 2.5, depthFt: def.dims.d, name: 'top' }] };
  return def;
}
// rot = the wall the fixture's back faces. Even rot: w runs along x.
export function fixtureRect(content, f) {
  const { w, d } = content.fixtures[f.id].dims;
  return f.rot % 2 === 0 ? { x: f.x, y: f.y, w, d } : { x: f.x, y: f.y, w: d, d: w };
}
export function fixtureBoxes(content, f) {
  const def = content.fixtures[f.id];
  const r = fixtureRect(content, f);
  const { h } = def.dims;
  if (def.kind === 'rail' || def.kind === 'floatShelf') return [{ ...r, z: def.mountHeightFt, h }];
  if (def.kind === 'workSurface') return [{ ...r, z: h - 0.15, h: 0.15 }];
  if (def.kind === 'seat') return [{ ...r, z: h - 0.2, h: 0.2 }];
  return [{ ...r, z: 0, h }];
}
export const isWallMount = (def) => !def.mount.includes('floor');
// The wall a fixture's back touches, if any.
export function touchingWall(room, rect, rot) {
  const t = [rect.y <= EPS, rect.x + rect.w >= room.W - EPS, rect.y + rect.d >= room.D - EPS, rect.x <= EPS];
  if (rot != null && t[rot]) return rot;
  const i = t.findIndex(Boolean);
  return i < 0 ? null : i;
}

// ---------- openings ----------
export function openingBoxes(room, { swings = true } = {}) {
  const out = [];
  for (const d of room.doors) {
    const r = wallRect(room, d.wall, d.offset, d.width, swings ? d.width : 0.3);
    out.push({ ...r, z: 0, h: 7, kind: 'door', ref: d.id });
  }
  for (const win of room.windows) {
    const r = wallRect(room, win.wall, win.offset, win.width, 0.25);
    out.push({ ...r, z: win.sill, h: win.height, kind: 'window', ref: win.id });
  }
  return out;
}

export function validateOpenings(room, settings) {
  const all = [...room.doors.map((d) => ({ ...d, top: 7, bottom: 0 })), ...room.windows.map((w) => ({ ...w, top: w.sill + w.height, bottom: w.sill }))];
  for (const o of all) {
    if (o.offset < -EPS || o.offset + o.width > wallLen(room, o.wall) + EPS) return 'An opening runs past the end of its wall';
  }
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const a = all[i], b = all[j];
    if (a.wall === b.wall && a.offset < b.offset + b.width + 0.5 - EPS && b.offset < a.offset + a.width + 0.5 - EPS) return 'Openings need half a foot of wall between them';
  }
  // Doors near a corner swing into the next wall's door.
  const [d0, d1] = room.doors;
  if (d0 && d1) {
    const s0 = { ...wallRect(room, d0.wall, d0.offset, d0.width, d0.width), z: 0, h: 7 };
    const s1 = { ...wallRect(room, d1.wall, d1.offset, d1.width, d1.width), z: 0, h: 7 };
    if (boxesOverlap(s0, s1)) return 'The two doors would swing into each other';
  }
  return null;
}

// Check a fixture against the room, its openings and the other fixtures.
export function validateFixture(room, content, f, others) {
  const def = content.fixtures[f.id];
  const boxes = fixtureBoxes(content, f);
  const rect = fixtureRect(content, f);
  if (!boxes.every((b) => inRoom(room, b))) return { ok: false, msg: 'It has to fit inside the room' };
  if (isWallMount(def) && touchingWall(room, rect, f.rot) !== f.rot) return { ok: false, msg: `${def.name} mounts on a wall: drag it against one` };
  for (const o of openingBoxes(room)) {
    if (o.kind === 'window' && def.kind !== 'rail') continue; // shelves and furniture may stand in front of windows
    if (boxes.some((b) => boxesOverlap(b, o))) return { ok: false, msg: o.kind === 'door' ? "That's in a door's swing" : "Rails can't cover a window" };
  }
  for (const g of others) {
    if (g.uid === f.uid) continue;
    if (boxes.some((b) => fixtureBoxes(content, g).some((c) => boxesOverlap(b, c)))) return { ok: false, msg: `It bumps into the ${content.fixtures[g.id].name.toLowerCase()}` };
  }
  return { ok: true };
}

// Snap a dragged fixture: wall fixtures (and anything dropped near a wall) back up to the nearest wall.
export function fixtureAt(room, content, id, px, py, rot) {
  const def = content.fixtures[id];
  const { w, d } = def.dims;
  const dist = [py, room.W - px, room.D - py, px];
  const near = dist.indexOf(Math.min(...dist));
  const wallMount = isWallMount(def);
  if (wallMount || dist[near] < Math.min(w, d) * 0.9) {
    const r = rot != null && !wallMount ? rot : near;
    const len = w, depth = d;
    const along = snap((r % 2 === 0 ? px : py) - len / 2);
    const clamped = Math.max(0, Math.min(wallLen(room, r) - len, along));
    const rect = wallRect(room, r, clamped, len, depth);
    return { id, rot: r, x: rect.x, y: rect.y };
  }
  const rr = rot ?? 2;
  const fw = rr % 2 === 0 ? w : d, fd = rr % 2 === 0 ? d : w;
  return { id, rot: rr, x: Math.max(0, Math.min(room.W - fw, snap(px - fw / 2))), y: Math.max(0, Math.min(room.D - fd, snap(py - fd / 2))) };
}

// ---------- resizing ----------
// Drag one wall in or out. Things touching that wall move with it; openings stay where they are
// in the world, so their offsets shift when the low-end walls move.
export function resizeRoom(room, content, wall, delta, settings) {
  const r = structuredClone(room);
  const axis = wall % 2 === 0 ? 'D' : 'W';
  const len = r[axis] + delta;
  if (len < settings.minFt - EPS) return { error: `The room can't be less than ${settings.minFt} ft` };
  if (len > settings.maxFt + EPS) return { error: `The room can't be more than ${settings.maxFt} ft` };
  for (const f of r.fixtures) {
    const rect = fixtureRect(content, f);
    const touches = [rect.y <= EPS, rect.x + rect.w >= room.W - EPS, rect.y + rect.d >= room.D - EPS, rect.x <= EPS][wall];
    if (wall === 0 && !touches) f.y += delta;
    if (wall === 3 && !touches) f.x += delta;
    if (wall === 2 && touches) f.y += delta;
    if (wall === 1 && touches) f.x += delta;
  }
  for (const o of [...r.doors, ...r.windows]) {
    if (wall === 0 && o.wall % 2 === 1) o.offset += delta;
    if (wall === 3 && o.wall % 2 === 0) o.offset += delta;
  }
  r[axis] = len;
  const bad = validateOpenings(r, settings);
  if (bad) return { error: delta < 0 ? 'A door or window is in the way: move it first' : bad };
  for (const f of r.fixtures) {
    const v = validateFixture(r, content, f, r.fixtures);
    if (!v.ok) return { error: `The ${content.fixtures[f.id].name.toLowerCase()} is in the way: move it first` };
  }
  return { room: r };
}

// ---------- items ----------
// def(st, content, uid) gives an item's name, dims, placements, tags and category.
export function itemDef(st, content, uid) {
  const rec = st.items[uid];
  const base = rec.custom ? rec : content.items[rec.id];
  return { ...base, uid, goal: rec.goal ?? null };
}

const footprint = (dims, rot) => (rot % 2 === 0 ? { w: dims.w, d: dims.d } : { w: dims.d, d: dims.w });

// The fixture levels an item can go on (shelves, counter tops, bench top, rack bars).
export function levelsOf(content, f) { return fixtureDef(content, f.id).levels ?? []; }

// A slot: where along the fixture's length the item sits, and how it's turned.
export function slotBox(content, f, level, along, rot, dims) {
  const lv = levelsOf(content, f)[level];
  const rect = fixtureRect(content, f);
  const run = f.rot % 2 === 0 ? 'x' : 'y';
  const len = rot % 2 === 0 ? dims.w : dims.d, depth = rot % 2 === 0 ? dims.d : dims.w;
  const back = f.rot; // items sit against the back of the shelf
  let x, y, w, d;
  if (run === 'x') { x = rect.x + along; w = len; d = depth; y = back === 0 ? rect.y : rect.y + rect.d - depth; }
  else { y = rect.y + along; d = len; w = depth; x = back === 3 ? rect.x : rect.x + rect.w - depth; }
  // On a drying rack, things hang over the top bar instead of sitting on a level.
  const z = lv.hang ? Math.max(lv.heightFt, lv.heightFt + lv.clearFt - dims.h) : lv.heightFt;
  return { x, y, z, w, d, h: dims.h, len, depth };
}

// A freezer holds things until their volume reaches its own.
export function freezerCapacity(content, f) {
  const { w, d, h } = content.fixtures[f.id].dims;
  return w * d * h;
}
export function freezerUse(st, content, fUid) {
  return Object.entries(st.placed).filter(([, s]) => s.m === 'in' && s.f === fUid).reduce((a, [u]) => a + vol(itemDef(st, content, u).dims), 0);
}

// The box an item fills, for the modes where it stands free in the room.
export function freeBox(room, dims, spot) {
  if (spot.m === 'floor') { const fp = footprint(dims, spot.rot ?? 0); return { x: spot.x, y: spot.y, z: 0, ...fp, h: dims.h }; }
  if (spot.m === 'wall') { const r = wallRect(room, spot.wall, spot.along, dims.w, dims.d); return { ...r, z: spot.z, h: dims.h }; }
  return null;
}

// Coats, rain gear and other things that hang from a hook rail. They hang at the rail's height,
// may overlap each other, and may hang over low furniture (benches, tables, chest freezers).
export const isHookItem = (def) => def.placements.includes('wall') && (def.tags.includes('Hook') || (def.custom && def.category === 'clothing'));
export const LOW_FIXTURE_FT = 3;
export function railsOn(st, content, wall) {
  return st.room.fixtures.filter((f) => content.fixtures[f.id].kind === 'rail' && f.rot === wall).map((f) => {
    const fd = content.fixtures[f.id], r = fixtureRect(content, f);
    const start = wall % 2 === 0 ? r.x : r.y;
    return { f, start, end: start + fd.dims.w, top: fd.mountHeightFt + fd.dims.h };
  });
}
// The rail an item hung at `along` on `wall` would hang from: its centre has to be on the rail.
export function railFor(st, content, wall, along, len) {
  const c = along + len / 2;
  return railsOn(st, content, wall).find((r) => c >= r.start - EPS && c <= r.end + EPS) ?? null;
}
export const hookZ = (rail, dims) => Math.max(0, rail.top - dims.h);

// All the solid boxes in the room, optionally leaving one item out (the one being moved).
export function solids(st, content, { skip = null, withSwings = true } = {}) {
  const room = st.room;
  const out = [];
  for (const f of room.fixtures) for (const b of fixtureBoxes(content, f)) out.push({ ...b, kind: 'fixture', ref: f.uid });
  for (const b of openingBoxes(room, { swings: withSwings })) out.push(b);
  for (const [uid, spot] of Object.entries(st.placed)) {
    if (uid === skip) continue;
    const d = itemDef(st, content, uid);
    const b = freeBox(room, d.dims, spot);
    if (b) out.push({ ...b, kind: 'item', ref: uid, hook: spot.m === 'wall' && isHookItem(d) });
  }
  return out;
}

// Can this item go here? Returns {ok, msg, warn}.
export function validateItem(st, content, uid, spot) {
  const room = st.room;
  const def = itemDef(st, content, uid);
  const name = def.name;
  if (spot.m === 'in') {
    const f = room.fixtures.find((x) => x.uid === spot.f);
    if (!f || content.fixtures[f.id].kind !== 'container') return { ok: false, msg: 'Only freezers hold things inside' };
    if (def.tags.includes('NoFreeze')) return { ok: false, msg: `${name} mustn't freeze` };
    const used = Object.entries(st.placed).filter(([u, s]) => u !== uid && s.m === 'in' && s.f === f.uid).reduce((a, [u]) => a + vol(itemDef(st, content, u).dims), 0);
    const cap = freezerCapacity(content, f);
    if (used + vol(def.dims) > cap + EPS) return { ok: false, msg: `The freezer is full: ${Math.round(used)} of ${Math.round(cap)} ft³ used, and this needs ${Math.round(vol(def.dims) * 10) / 10}` };
    return { ok: true, warn: def.tags.includes('KeepFrozen') ? null : `${name} doesn't need freezing, but it fits` };
  }
  if (spot.m === 'slot') {
    const f = room.fixtures.find((x) => x.uid === spot.f);
    if (!f) return { ok: false, msg: 'That shelf is gone' };
    const lv = levelsOf(content, f)[spot.level];
    if (!lv) return { ok: false, msg: 'There is no shelf there' };
    const b = slotBox(content, f, spot.level, spot.along, spot.rot ?? 0, def.dims);
    const fdef = content.fixtures[f.id];
    const fl = fdef.dims.w; // shelves always run along their width
    if (spot.along < -EPS || spot.along + b.len > fl + EPS) return { ok: false, msg: `It hangs off the end of the ${fdef.name.toLowerCase()}` };
    if (b.depth > lv.depthFt + EPS) return { ok: false, msg: `Too deep for the ${lv.name}${def.dims.w <= lv.depthFt ? ': turn it' : ''}` };
    if (def.dims.h > lv.clearFt + EPS) return { ok: false, msg: `Too tall for the ${lv.name}` };
    if (b.z + def.dims.h > room.H + EPS) return { ok: false, msg: 'It would hit the ceiling' };
    for (const [u, s] of Object.entries(st.placed)) {
      if (u === uid || s.m !== 'slot' || s.f !== spot.f || s.level !== spot.level) continue;
      const o = slotBox(content, f, s.level, s.along, s.rot ?? 0, itemDef(st, content, u).dims);
      if (spot.along < s.along + o.len - EPS && s.along < spot.along + b.len - EPS) return { ok: false, msg: `${itemDef(st, content, u).name} is already there` };
    }
    const warn = fdef.kind === 'shelving' && !def.placements.includes('shelf') ? `${name} usually isn't kept on a shelf`
      : fdef.kind === 'rack' && !def.tags.includes('Wet') ? `${name} doesn't need drying, but it fits`
      : fdef.kind === 'bootRack' && !def.tags.includes('Boots') ? `The boot rack is meant for boots, but it fits` : null;
    return { ok: true, warn };
  }
  if (spot.m === 'wall' && !def.placements.includes('wall')) return { ok: false, msg: `${name} can't hang on a wall` };
  const hook = spot.m === 'wall' && isHookItem(def);
  if (hook) {
    const rail = railFor(st, content, spot.wall, spot.along, def.dims.w);
    if (!rail) return { ok: false, msg: `${name} hangs on a hook rail. Put a hook rail on this wall in Step 3, or hang it on one` };
    if (Math.abs(spot.z - hookZ(rail, def.dims)) > EPS) return { ok: false, msg: `${name} hangs from the hooks, at ${hookZ(rail, def.dims)} ft` };
    const onRail = Object.entries(st.placed).filter(([u, s]) => u !== uid && s.m === 'wall' && railFor(st, content, s.wall, s.along, itemDef(st, content, u).dims.w)?.f.uid === rail.f.uid).length;
    if (onRail >= (content.nb?.hook?.perRail ?? 8)) return { ok: false, msg: 'Those hooks are full' };
  }
  const box = freeBox(room, def.dims, spot);
  if (!inRoom(room, box)) return { ok: false, msg: spot.m === 'wall' ? 'It runs past the wall' : 'It has to fit inside the room' };
  for (const o of solids(st, content, { skip: uid })) {
    if (!boxesOverlap(box, o)) continue;
    const of = o.kind === 'fixture' ? content.fixtures[room.fixtures.find((f) => f.uid === o.ref).id] : null;
    if (spot.m === 'wall' && of?.kind === 'rail') continue; // hung things hang from the rail
    if (hook && o.hook) continue; // coats on hooks overlap each other
    if (hook && of && of.kind !== 'rail' && o.z + o.h <= LOW_FIXTURE_FT + EPS) continue; // and hang over low furniture
    if (o.hook && !hook && box.z + box.h <= LOW_FIXTURE_FT + EPS) continue; // low things go under the coats
    if (o.kind === 'door') return { ok: false, msg: "That's in a door's swing" };
    if (o.kind === 'window') return { ok: false, msg: "That covers a window" };
    if (o.kind === 'fixture') return { ok: false, msg: `It bumps into the ${content.fixtures[room.fixtures.find((f) => f.uid === o.ref).id].name.toLowerCase()}` };
    return { ok: false, msg: `It bumps into ${itemDef(st, content, o.ref).name}` };
  }
  return { ok: true };
}

// ---------- the passage ----------
// Someone carrying groceries needs a route `pathWidthFt` wide from the outside door to the
// house door. Anything below head height blocks it; door swings don't.
export function passage(st, content, settings) {
  const room = st.room, c = 0.5;
  const nx = Math.round(room.W / c), ny = Math.round(room.D / c);
  const blocked = new Uint8Array(nx * ny);
  for (const b of solids(st, content, { withSwings: false })) {
    if (b.kind === 'door' || b.kind === 'window' || b.z >= settings.headFt - EPS) continue;
    for (let i = Math.max(0, Math.floor(b.x / c + EPS)); i < Math.min(nx, Math.ceil((b.x + b.w) / c - EPS)); i++)
      for (let j = Math.max(0, Math.floor(b.y / c + EPS)); j < Math.min(ny, Math.ceil((b.y + b.d) / c - EPS)); j++) blocked[j * nx + i] = 1;
  }
  const n = Math.round(settings.pathWidthFt / c);
  const fits = (i, j) => {
    if (i < 0 || j < 0 || i + n > nx || j + n > ny) return false;
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) if (blocked[(j + b) * nx + i + a]) return false;
    return true;
  };
  const anchorsAt = (door) => {
    const out = [];
    const o = Math.round(door.offset / c), wcells = Math.round(door.width / c);
    for (let k = o; k + n <= o + wcells; k++) {
      if (door.wall === 0) out.push([k, 0]);
      if (door.wall === 2) out.push([k, ny - n]);
      if (door.wall === 1) out.push([nx - n, k]);
      if (door.wall === 3) out.push([0, k]);
    }
    return out;
  };
  const ext = room.doors.find((d) => d.kind === 'exterior'), int = room.doors.find((d) => d.kind === 'interior');
  const goal = new Set(anchorsAt(int).map(([i, j]) => j * nx + i));
  const dist = new Int32Array(nx * ny).fill(-1), prev = new Int32Array(nx * ny).fill(-1);
  const q = [];
  for (const [i, j] of anchorsAt(ext)) if (fits(i, j)) { dist[j * nx + i] = 0; q.push(j * nx + i); }
  let found = -1;
  for (let h = 0; h < q.length; h++) {
    const k = q[h], i = k % nx, j = Math.floor(k / nx);
    if (goal.has(k)) { found = k; break; }
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = i + di, b = j + dj, kk = b * nx + a;
      if (a < 0 || b < 0 || a >= nx || b >= ny || dist[kk] >= 0 || !fits(a, b)) continue;
      dist[kk] = dist[k] + 1; prev[kk] = k; q.push(kk);
    }
  }
  // The route's centre line, so the plan can draw it.
  const route = [];
  for (let k = found; k >= 0; k = prev[k]) route.unshift([(k % nx) * c + settings.pathWidthFt / 2, Math.floor(k / nx) * c + settings.pathWidthFt / 2]);
  const doorPt = (d) => { const r = wallRect(room, d.wall, d.offset, d.width, 0); return [r.x + r.w / 2, r.y + r.d / 2]; };
  const [ex, ey] = doorPt(ext), [ix, iy] = doorPt(int);
  const lengthFt = found >= 0 ? dist[found] * c + settings.pathWidthFt : Math.abs(ex - ix) + Math.abs(ey - iy);
  return { open: found >= 0, lengthFt, route };
}

// ---------- scoring ----------
// Volume score = |space you can store in − volume of what's stored| + volume of what didn't fit.
// The space you can store in is the room minus the passage and the door swings, kept clear.
export function score(st, content, nb) {
  const s = nb.room;
  const room = st.room;
  const roomVol = room.W * room.D * room.H;
  const p = passage(st, content, s);
  const swingArea = room.doors.reduce((a, d) => a + (Math.PI * d.width * d.width) / 4, 0);
  const clearArea = p.lengthFt * s.pathWidthFt + swingArea;
  const clearVol = Math.min(roomVol * 0.75, clearArea * room.H);
  const usable = roomVol - clearVol;
  const entry = Object.keys(st.items).filter((u) => st.items[u].where === 'entry');
  // Fixtures count as used space whether or not they're full. An item adds its own volume only
  // where it sits outside every fixture: on the floor, on a hook, or on top of a counter or bench.
  const fixtureVol = room.fixtures.reduce((a, f) => a + vol(content.fixtures[f.id].dims), 0);
  let itemVol = 0, missing = 0;
  const unplaced = [];
  for (const u of entry) {
    const dims = itemDef(st, content, u).dims;
    const v = vol(dims), spot = st.placed[u];
    if (!spot) { missing += v; unplaced.push(u); continue; }
    if (spot.m === 'in') continue;
    if (spot.m === 'slot') {
      const f = room.fixtures.find((x) => x.uid === spot.f);
      const b = slotBox(content, f, spot.level, spot.along, spot.rot ?? 0, dims);
      const above = Math.max(0, Math.min(b.h, b.z + b.h - content.fixtures[f.id].dims.h));
      itemVol += v * (above / b.h);
    } else itemVol += v;
  }
  const stored = fixtureVol + itemVol;
  const gap = Math.abs(usable - stored);
  const blockedPenalty = p.open ? 0 : clearVol;
  const volumeScore = Math.round(gap + missing + blockedPenalty);
  const goals = st.goals.map((g) => {
    const its = entry.filter((u) => servesGoal(st, g, u));
    const placed = its.filter((u) => st.placed[u]);
    const need = Math.min(2, its.length);
    return { goal: g, items: its.length, placed: placed.length, met: its.length > 0 && placed.length >= need && placed.length === its.length };
  });
  const pts = nb.points;
  const efficiency = Math.max(0, Math.min(pts.efficiencyMax, Math.round(pts.efficiencyMax * (1 - volumeScore / roomVol))));
  // The outside door and the storm: facing into it, snow drifts against the door and blows in.
  const ext = room.doors.find((d) => d.kind === 'exterior');
  const doorWind = st.site && ext ? doorExposure(st.site, st.storm ?? 0, ext.wall) : null;
  const doorPenalty = doorWind === 'storm' ? pts.stormDoor ?? 3 : doorWind === 'side' ? pts.sideDoor ?? 1 : 0;
  const goalPts = goals.filter((g) => g.met).length * pts.goalMet;
  return {
    roomVol, clearVol, usable, stored, fixtureVol, itemVol, missing, gap, blockedPenalty, volumeScore, passage: p, unplaced,
    goals, efficiency, goalPts, doorWind, doorPenalty, total: Math.max(0, goalPts + efficiency - doorPenalty), max: st.goals.length * pts.goalMet + pts.efficiencyMax,
    fill: usable > 0 ? stored / usable : 0,
  };
}

// While designing, nothing is placed yet. Estimate the score as if everything fits: fixtures
// count in full, and things that can only stand on the floor or hang count on their own.
export function projectedScore(st, content, nb) {
  const s = nb.room, room = st.room;
  const roomVol = room.W * room.D * room.H;
  const p = passage(st, content, s);
  const swingArea = room.doors.reduce((a, d) => a + (Math.PI * d.width * d.width) / 4, 0);
  const clearVol = Math.min(roomVol * 0.75, (p.lengthFt * s.pathWidthFt + swingArea) * room.H);
  const usable = roomVol - clearVol;
  const kinds = new Set(room.fixtures.map((f) => content.fixtures[f.id].kind));
  const fixtureVol = room.fixtures.reduce((a, f) => a + vol(content.fixtures[f.id].dims), 0);
  let outside = 0;
  for (const u of Object.keys(st.items).filter((x) => st.items[x].where === 'entry')) {
    const d = itemDef(st, content, u);
    const inside = (d.tags.includes('KeepFrozen') && kinds.has('container')) || (d.placements.includes('shelf') && (kinds.has('shelving') || kinds.has('rack')));
    if (!inside) outside += vol(d.dims);
  }
  const used = fixtureVol + outside;
  return { roomVol, usable, used, volumeScore: Math.round(Math.abs(usable - used) + (p.open ? 0 : clearVol)), open: p.open };
}

export function servesGoal(st, g, uid) {
  const rec = st.items[uid];
  return rec.goal === g.id || (!rec.custom && g.items.includes(rec.id));
}

// ---------- auto layout (the neighbor opts out of designing) ----------
// Choose fixtures for what came into the entry, then stand them along the walls, keeping the
// passage open. If they don't fit, the room grows a little and it tries again.
export function planFixtures(st, content) {
  const entry = Object.keys(st.items).filter((u) => st.items[u].where === 'entry').map((u) => itemDef(st, content, u));
  const want = [];
  const frozen = entry.filter((d) => d.tags.includes('KeepFrozen')).reduce((a, d) => a + vol(d.dims), 0);
  for (let v = frozen; v > 0; v -= freezerCapacity(content, { id: 'freezer_chest' })) want.push('freezer_chest');
  const shelfRun = entry.filter((d) => d.placements.includes('shelf') && !d.placements.includes('wall') && !d.tags.includes('KeepFrozen')).reduce((a, d) => a + Math.min(d.dims.w, d.dims.d), 0);
  for (let v = shelfRun; v > 0; v -= 9) want.push('shelf_d15');
  const wallRun = entry.filter((d) => d.placements.includes('wall')).reduce((a, d) => a + d.dims.w, 0);
  for (let v = wallRun; v > 0; v -= 4) want.push('hook_rail');
  if (entry.some((d) => d.tags.includes('Boots') || d.category === 'community')) want.push('bench');
  if (content.fixtures.boot_rack && entry.filter((d) => d.tags.includes('Boots')).length >= 2) want.push('boot_rack');
  if (entry.filter((d) => d.tags.includes('Tool')).length >= 3 || entry.some((d) => d.category === 'craft')) want.push('counter');
  if (entry.filter((d) => d.tags.includes('Wet')).length >= 5) want.push('drying_rack');
  const order = { freezer_chest: 0, counter: 1, shelf_d15: 2, drying_rack: 3, bench: 4, boot_rack: 5, hook_rail: 6 };
  return want.sort((a, b) => order[a] - order[b]);
}

export function autoLayout(st, content, nb) {
  const want = planFixtures(st, content);
  let room = structuredClone(st.room);
  for (let tries = 0; tries < 8; tries++) {
    const res = tryLayout(st, content, nb, room, want);
    if (res) return res;
    const grow = tries % 2 === 0 ? 0 : 1;
    const r = resizeRoom({ ...room, fixtures: [] }, content, grow, 2, nb.room);
    if (r.error) break;
    room = r.room;
  }
  return tryLayout(st, content, nb, room, want, { partial: true });
}

function tryLayout(st, content, nb, room0, want, { partial = false } = {}) {
  const room = { ...structuredClone(room0), fixtures: [] };
  let n = 0;
  const doorWalls = new Set(room.doors.map((d) => d.wall));
  const wallOrder = [0, 1, 2, 3].sort((a, b) => (doorWalls.has(a) - doorWalls.has(b)) || wallLen(room, b) - wallLen(room, a));
  for (const id of want) {
    const def = content.fixtures[id];
    let placed = false;
    for (const wall of wallOrder) {
      const len = wallLen(room, wall);
      for (let along = 0; along + def.dims.w <= len + EPS && !placed; along += 0.5) {
        const rect = wallRect(room, wall, along, def.dims.w, def.dims.d);
        const f = { uid: `f${n}`, id, rot: wall, x: rect.x, y: rect.y };
        if (!validateFixture(room, content, f, room.fixtures).ok) continue;
        room.fixtures.push(f);
        if (def.kind !== 'rail' && !passage({ ...st, room, placed: {} }, content, nb.room).open) { room.fixtures.pop(); continue; }
        placed = true; n++;
      }
      if (placed) break;
    }
    if (!placed && !partial) return null;
  }
  return room;
}

// ---------- auto placement (the neighbor opts out of placing) ----------
export function autoPlace(st, content, nb) {
  const s = { ...st, placed: {} };
  const entry = Object.keys(st.items).filter((u) => st.items[u].where === 'entry');
  const goalFirst = (u) => (st.goals.some((g) => servesGoal(st, g, u)) ? 0 : 1);
  entry.sort((a, b) => goalFirst(a) - goalFirst(b) || vol(itemDef(st, content, b).dims) - vol(itemDef(st, content, a).dims));
  for (const u of entry) {
    const spot = bestSpot(s, content, nb, u);
    if (spot) s.placed[u] = spot;
  }
  return s.placed;
}

function bestSpot(s, content, nb, uid) {
  const def = itemDef(s, content, uid);
  const room = s.room;
  const tryAll = (cands) => cands.find((spot) => {
    if (!validateItem(s, content, uid, spot).ok) return false;
    if (spot.m === 'floor' || spot.m === 'wall') {
      s.placed[uid] = spot;
      const open = passage(s, content, nb.room).open;
      delete s.placed[uid];
      return open;
    }
    return true;
  });
  const fx = room.fixtures.map((f) => ({ f, def: content.fixtures[f.id] }));
  const slots = (kinds, lowFirst) => {
    const out = [];
    for (const { f, def: fd } of fx) {
      if (!kinds.includes(fd.kind)) continue;
      const lvls = levelsOf(content, f).map((l, i) => i);
      if (!lowFirst) lvls.sort((a, b) => Math.abs(levelsOf(content, f)[a].heightFt - 3) - Math.abs(levelsOf(content, f)[b].heightFt - 3));
      for (const level of lvls) for (const rot of [0, 1]) for (let a = 0; a + 0.5 <= fd.dims.w + EPS; a += 0.5) out.push({ m: 'slot', f: f.uid, level, along: a, rot });
    }
    return out;
  };
  const heavy = vol(def.dims) >= 3;
  const lists = [];
  if (def.tags.includes('Boots')) lists.push(slots(['bootRack'], true));
  if (def.tags.includes('KeepFrozen')) lists.push(fx.filter(({ def: fd }) => fd.kind === 'container').map(({ f }) => ({ m: 'in', f: f.uid })));
  if (def.placements.includes('wall')) {
    const rails = [];
    for (const { f, def: fd } of fx) {
      if (fd.kind !== 'rail') continue;
      const wall = f.rot;
      const r = fixtureRect(content, f);
      const start = wall % 2 === 0 ? r.x : r.y;
      for (let a = start; a + def.dims.w <= start + fd.dims.w + EPS; a += 0.5) rails.push({ m: 'wall', wall, along: a, z: Math.max(0, fd.mountHeightFt + fd.dims.h - def.dims.h) });
    }
    lists.push(rails);
    const walls = [];
    if (!isHookItem(def)) for (const wall of [0, 1, 2, 3]) for (const z of [5, 4, 3, 2, 1].map((t) => Math.max(0, t + 0.5 - def.dims.h / 2)).filter((z) => z + def.dims.h <= room.H)) for (let a = 0; a + def.dims.w <= wallLen(room, wall) + EPS; a += 0.5) walls.push({ m: 'wall', wall, along: a, z: snap(z) });
    lists.push(walls);
  }
  if (def.placements.includes('shelf') || def.placements.includes('container')) lists.push(slots(['shelving', 'workSurface', 'floatShelf'], heavy));
  if (def.tags.includes('Wet')) lists.push(slots(['rack'], false));
  const floor = [];
  for (const rot of [0, 1]) {
    const fp = footprint(def.dims, rot);
    for (let x = 0; x + fp.w <= room.W + EPS; x += 0.5) for (let y = 0; y + fp.d <= room.D + EPS; y += 0.5) {
      const edge = Math.min(x, y, room.W - x - fp.w, room.D - y - fp.d);
      floor.push({ spot: { m: 'floor', x, y, rot }, edge });
    }
  }
  floor.sort((a, b) => a.edge - b.edge);
  lists.push(floor.map((f) => f.spot));
  lists.push(slots(['shelving', 'workSurface', 'rack', 'seat'], heavy));
  for (const l of lists) { const s2 = tryAll(l); if (s2) return s2; }
  return null;
}
