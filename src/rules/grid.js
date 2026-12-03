// Spatial model. Everything is in cells (1 cell = 0.5 ft) on a W x D floor grid.
// Walls: 0 = N (y = 0), 1 = E (x = W), 2 = S (y = D), 3 = W (x = 0).
// A wall offset is measured in cells from the wall's low end (x = 0 or y = 0).

export const ftToCells = (ft, settings) => Math.ceil(ft / settings.units.cellFt - 1e-9);
export const cellsToFt = (cells, settings) => cells * settings.units.cellFt;
export const key = (i, j) => `${i},${j}`;
export const unkey = (k) => k.split(',').map(Number);

export function boardDims(settings, board) {
  const b = settings.boards[board];
  return { W: ftToCells(b.wFt, settings), D: ftToCells(b.dFt, settings) };
}

export const wallLength = (room, wall) => (wall % 2 === 0 ? room.W : room.D);
export const oppositeWall = (wall) => (wall + 2) % 4;

export function openingSegment(room, wall, offset, width) {
  switch (wall) {
    case 0: return [[offset, 0], [offset + width, 0]];
    case 1: return [[room.W, offset], [room.W, offset + width]];
    case 2: return [[offset, room.D], [offset + width, room.D]];
    default: return [[0, offset], [0, offset + width]];
  }
}

export const inwardNormal = (wall) => [[0, 1], [-1, 0], [0, -1], [1, 0]][wall];

// Rectangle of floor cells in front of a span of wall.
export function wallSpanRect(room, wall, offset, len, depth) {
  switch (wall) {
    case 0: return { x: offset, y: 0, w: len, d: depth };
    case 1: return { x: room.W - depth, y: offset, w: depth, d: len };
    case 2: return { x: offset, y: room.D - depth, w: len, d: depth };
    default: return { x: 0, y: offset, w: depth, d: len };
  }
}

export function rectCells(r) {
  const out = [];
  for (let j = r.y; j < r.y + r.d; j++) for (let i = r.x; i < r.x + r.w; i++) out.push([i, j]);
  return out;
}

export const rectInRoom = (room, r) => r.x >= 0 && r.y >= 0 && r.x + r.w <= room.W && r.y + r.d <= room.D;
export const rectsOverlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.d && b.y < a.y + a.d;

// Gap between two rects in cells (0 = touching or overlapping, chebyshev).
export function rectGap(a, b) {
  const gx = Math.max(0, b.x - (a.x + a.w), a.x - (b.x + b.w));
  const gy = Math.max(0, b.y - (a.y + a.d), a.y - (b.y + b.d));
  return Math.max(gx, gy);
}

export const rectCenter = (r) => [r.x + r.w / 2, r.y + r.d / 2];
export const centerCell = (r) => [Math.min(r.x + r.w - 1, Math.floor(r.x + r.w / 2)), Math.min(r.y + r.d - 1, Math.floor(r.y + r.d / 2))];

// Which wall a rect is flush against (for wall-mounted things), or -1.
export function wallOfRect(room, r) {
  if (r.y === 0) return 0;
  if (r.x + r.w === room.W) return 1;
  if (r.y + r.d === room.D) return 2;
  if (r.x === 0) return 3;
  return -1;
}

export function distPointSeg(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  let t = len2 ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

const segMid = (s) => [(s[0][0] + s[1][0]) / 2, (s[0][1] + s[1][1]) / 2];

export function doorSegment(room, door) { return openingSegment(room, door.wall, door.offset, door.width); }

// Quarter circle in front of the door, hinged at the opening's low end.
export function doorSwingCells(room, door) {
  const seg = doorSegment(room, door);
  const hinge = seg[0];
  const sq = wallSpanRect(room, door.wall, door.offset, door.width, door.width);
  const out = new Set();
  for (const [i, j] of rectCells(sq)) {
    if (i < 0 || j < 0 || i >= room.W || j >= room.D) continue;
    if (Math.hypot(i + 0.5 - hinge[0], j + 0.5 - hinge[1]) <= door.width) out.add(key(i, j));
  }
  return out;
}

// Path polyline between door centers. Opposite walls: straight; adjacent: one corner.
export function pathPolyline(room) {
  const ext = room.doors.exterior, int = room.doors.interior;
  const a = segMid(doorSegment(room, ext)), b = segMid(doorSegment(room, int));
  if (ext.wall % 2 === int.wall % 2) return [a, b];
  const corner = ext.wall % 2 === 0 ? [a[0], b[1]] : [b[0], a[1]];
  return [a, corner, b];
}

export function pathCells(room, settings) {
  const half = settings.path.widthFt / 2 / settings.units.cellFt;
  const line = pathPolyline(room);
  const out = new Set();
  for (let j = 0; j < room.D; j++) for (let i = 0; i < room.W; i++) {
    const c = [i + 0.5, j + 0.5];
    for (let k = 0; k < line.length - 1; k++) {
      if (distPointSeg(c, line[k], line[k + 1]) <= half + 1e-9) { out.add(key(i, j)); break; }
    }
  }
  return out;
}

// Cold near the exterior door, Warm near the interior door, Buffer elsewhere. Cold wins.
export function zoneMap(room, settings) {
  const cf = settings.units.cellFt;
  const ext = doorSegment(room, room.doors.exterior), int = doorSegment(room, room.doors.interior);
  const zones = new Map();
  for (let j = 0; j < room.D; j++) for (let i = 0; i < room.W; i++) {
    const c = [i + 0.5, j + 0.5];
    let z = 'Buffer';
    if (distPointSeg(c, ext[0], ext[1]) * cf <= settings.zones.coldFt) z = 'Cold';
    else if (distPointSeg(c, int[0], int[1]) * cf <= settings.zones.warmFt) z = 'Warm';
    zones.set(key(i, j), z);
  }
  return zones;
}

// Cells just inside a door, used as BFS start points.
export function doorFrontCells(room, door) {
  return rectCells(wallSpanRect(room, door.wall, door.offset, door.width, 1)).map(([i, j]) => key(i, j));
}

export function bfs(room, starts, passable) {
  const seen = new Set();
  const queue = [];
  for (const s of starts) if (passable(s) && !seen.has(s)) { seen.add(s); queue.push(s); }
  while (queue.length) {
    const [i, j] = unkey(queue.shift());
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ni = i + di, nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= room.W || nj >= room.D) continue;
      const k = key(ni, nj);
      if (!seen.has(k) && passable(k)) { seen.add(k); queue.push(k); }
    }
  }
  return seen;
}

// Cells that touch a rect (8-neighbourhood ring), clipped to the room.
export function ringCells(room, r) {
  const out = [];
  for (let j = r.y - 1; j <= r.y + r.d; j++) for (let i = r.x - 1; i <= r.x + r.w; i++) {
    if (i < 0 || j < 0 || i >= room.W || j >= room.D) continue;
    if (i >= r.x && i < r.x + r.w && j >= r.y && j < r.y + r.d) continue;
    out.push(key(i, j));
  }
  return out;
}

// Spans along a wall that are blocked by doors and windows: [{from, to, kind}].
export function wallOpenings(room) {
  const out = { 0: [], 1: [], 2: [], 3: [] };
  for (const name of ['interior', 'exterior']) {
    const d = room.doors[name];
    out[d.wall].push({ from: d.offset, to: d.offset + d.width, kind: 'door' });
  }
  for (const w of room.windows) out[w.wall].push({ from: w.offset, to: w.offset + w.width, kind: 'window' });
  return out;
}

// The along-wall span a wall-flush rect covers.
export function spanOnWall(r, wall) {
  return wall % 2 === 0 ? { from: r.x, to: r.x + r.w } : { from: r.y, to: r.y + r.d };
}
export const spansOverlap = (a, b) => a.from < b.to && b.from < a.to;

// ---------- room designs ----------
// A Household designs its room before the draft: which walls the doors go on and any windows,
// in the board's own frame. At its round the design is turned so the interior door lands on
// the Household's wall.

// Turn a design a quarter-turn clockwise k times.
export function rotateDesign(design, k) {
  let { W, D } = design;
  let doors = structuredClone(design.doors);
  let windows = structuredClone(design.windows);
  for (let i = 0; i < ((k % 4) + 4) % 4; i++) {
    const turn = (o) => {
      const len = o.wall % 2 === 0 ? W : D;
      const flip = o.wall === 1 || o.wall === 3;
      return { ...o, wall: (o.wall + 1) % 4, offset: flip ? len - o.offset - o.width : o.offset };
    };
    doors = { interior: turn(doors.interior), exterior: turn(doors.exterior) };
    windows = windows.map(turn);
    [W, D] = [D, W];
  }
  return { W, D, doors, windows };
}

export function defaultDesign(settings, board) {
  const { W, D } = boardDims(settings, board);
  const width = ftToCells(settings.doors.widthFt, settings);
  return {
    W, D, windows: [],
    doors: { interior: { wall: 0, width, offset: Math.floor((W - width) / 2) }, exterior: { wall: 2, width, offset: Math.floor((W - width) / 2) } },
  };
}

export function validateDesign(design, settings) {
  const { doors, windows } = design;
  if (doors.interior.wall === doors.exterior.wall) return { ok: false, reason: 'The two doors need different walls' };
  const all = [{ ...doors.interior, kind: 'interior door' }, { ...doors.exterior, kind: 'exterior door' }, ...windows.map((w) => ({ ...w, kind: 'window' }))];
  if (windows.length > settings.windows.max) return { ok: false, reason: `Up to ${settings.windows.max} windows` };
  for (const o of all) {
    if (o.offset < 0 || o.offset + o.width > wallLength(design, o.wall)) return { ok: false, reason: `The ${o.kind} runs off the end of the wall` };
  }
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const a = all[i], b = all[j];
    if (a.wall === b.wall && a.offset < b.offset + b.width && b.offset < a.offset + a.width) return { ok: false, reason: `The ${a.kind} and ${b.kind} overlap` };
  }
  return { ok: true };
}
