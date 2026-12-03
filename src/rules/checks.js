// Winter check DSL. Each check returns { pass, detail, itemIds } so the 3D view
// can highlight what was involved. A porch is { room, items } where room.placements
// maps item uid -> placement and items maps uid -> item record.
import {
  key, rectCells, zoneMap, pathCells, doorSwingCells, doorFrontCells, bfs, ringCells,
  rectGap, centerCell, ftToCells,
} from './grid.js';
import { itemDef, itemTags, itemName, isRaised } from './placement.js';

export function analyze(porch, content) {
  const { room } = porch;
  const s = content.settings;
  const occupied = new Set();
  for (const f of room.fixtures) if (!isRaised(content, f)) for (const [i, j] of rectCells(f.rect)) occupied.add(key(i, j));
  for (const p of Object.values(room.placements)) {
    if (p.mode === 'floor') for (const [i, j] of rectCells(p.rect)) occupied.add(key(i, j));
  }
  const placed = Object.entries(room.placements).map(([uid, p]) => ({
    uid, p, rec: porch.items[uid], tags: itemTags(content, porch.items[uid]), def: itemDef(content, porch.items[uid]),
  }));
  return {
    room, s, occupied, placed,
    zones: zoneMap(room, s),
    path: pathCells(room, s),
    swings: { interior: doorSwingCells(room, room.doors.interior), exterior: doorSwingCells(room, room.doors.exterior) },
    free: (k) => !occupied.has(k),
  };
}

const withTag = (a, tag) => a.placed.filter((x) => x.tags.includes(tag));
const zoneOf = (a, rect) => a.zones.get(key(...centerCell(rect)));
const hostDef = (a, content, p) => {
  const f = a.room.fixtures.find((x) => x.uid === p.host);
  return f ? content.fixtures[f.fixtureId] : null;
};
const names = (content, list) => list.map((x) => itemName(content, x.rec)).join(', ');
const ok = (detail, itemIds = []) => ({ pass: true, detail, itemIds });
const fail = (detail, itemIds = []) => ({ pass: false, detail, itemIds });
const zoneWord = (z) => ({ Cold: 'Cold', Warm: 'Warm-side', Buffer: 'Buffer' }[z]);

export const CHECKS = {
  tagInZonesOrContainer(a, c, content) {
    const items = withTag(a, c.tag);
    if (!items.length) return ok(`No ${c.tag} items here.`);
    const bad = items.filter((x) => {
      if (x.p.mode === 'container') return !(hostDef(a, content, x.p)?.flags ?? []).some((f) => c.containerKinds.includes(f));
      return !c.zones.includes(zoneOf(a, x.p.rect));
    });
    const where = `${c.zones.map(zoneWord).join(' or ')} zone${c.containerKinds.length ? ' or a freezer' : ''}`;
    return bad.length ? fail(`Not in the ${where}: ${names(content, bad)}.`, bad.map((x) => x.uid))
      : ok(`Every ${c.tag} item is in the ${where}.`, items.map((x) => x.uid));
  },

  noTagInZone(a, c, content) {
    const items = withTag(a, c.tag);
    const bad = items.filter((x) => (c.zone === 'Cold' && x.p.mode === 'container') || zoneOf(a, x.p.rect) === c.zone);
    return bad.length ? fail(`In the ${zoneWord(c.zone)} zone: ${names(content, bad)}.`, bad.map((x) => x.uid))
      : ok(`No ${c.tag} item is in the ${zoneWord(c.zone)} zone.`, items.map((x) => x.uid));
  },

  openFloorInZones(a, c) {
    let n = 0;
    for (const [k, z] of a.zones) if (c.zones.includes(z) && a.free(k)) n++;
    const sq = n / 4;
    return sq >= c.minSqFt ? ok(`${sq} sq ft open in the ${c.zones.map(zoneWord).join(' and ')} zones.`)
      : fail(`Only ${sq} sq ft open in the ${c.zones.map(zoneWord).join(' and ')} zones (need ${c.minSqFt}).`);
  },

  openFloorForFootprint(a, c) {
    const w = ftToCells(c.w, a.s), d = ftToCells(c.d, a.s);
    for (const [fw, fd] of [[w, d], [d, w]]) {
      for (let y = 0; y + fd <= a.room.D; y++) for (let x = 0; x + fw <= a.room.W; x++) {
        if (rectCells({ x, y, w: fw, d: fd }).every(([i, j]) => a.free(key(i, j)) && c.zones.includes(a.zones.get(key(i, j))))) {
          return ok(`There's room for one more ${c.w} x ${c.d} ft item.`);
        }
      }
    }
    return fail(`No open ${c.w} x ${c.d} ft spot in the ${c.zones.map(zoneWord).join(' or ')} zone.`);
  },

  clearPath(a) {
    const n = [...a.path].filter((k) => a.occupied.has(k)).length;
    const ids = a.placed.filter((x) => x.p.mode === 'floor' && rectCells(x.p.rect).some(([i, j]) => a.path.has(key(i, j)))).map((x) => x.uid);
    return n === 0 ? ok('The clear path between the doors is open.') : fail(`${n} square${n > 1 ? 's' : ''} of the clear path ${n > 1 ? 'are' : 'is'} blocked.`, ids);
  },

  doorSwingsClear(a) {
    const blocked = ['interior', 'exterior'].filter((d) => [...a.swings[d]].some((k) => a.occupied.has(k)));
    const ids = a.placed.filter((x) => x.p.mode === 'floor' && rectCells(x.p.rect).some(([i, j]) => blocked.some((d) => a.swings[d].has(key(i, j))))).map((x) => x.uid);
    return blocked.length ? fail(`The ${blocked.join(' and ')} door swing${blocked.length > 1 ? 's are' : ' is'} blocked.`, ids) : ok('Both doors swing freely.');
  },

  allTagHaveDryingSpot(a, c, content) {
    const items = withTag(a, c.tag);
    if (!items.length) return ok(`No ${c.tag} items here.`);
    const bootSpots = [
      ...a.placed.filter((x) => x.def.bootSpots && x.p.mode === 'floor').map((x) => x.p.rect),
      ...a.room.fixtures.filter((f) => (content.fixtures[f.fixtureId].flags ?? []).includes('bootSpot')).map((f) => f.rect),
    ];
    const racks = a.room.fixtures.filter((f) => (content.fixtures[f.fixtureId].flags ?? []).includes('dryingSpot'));
    const bad = items.filter((x) => {
      if (x.p.mode === 'wall' || x.p.mode === 'overhead') return false;
      if (x.def.bootSpots) return false; // a boot tray catches its own drips
      if (x.p.mode === 'shelf' && racks.some((r) => r.uid === x.p.host)) return false;
      if (x.p.mode === 'floor' && racks.some((r) => rectGap(r.rect, x.p.rect) === 0)) return false;
      if (x.tags.includes('Boots') && x.p.mode === 'floor' && bootSpots.some((r) => rectGap(r, x.p.rect) === 0)) return false;
      return true;
    });
    return bad.length ? fail(`No drying spot: ${names(content, bad)}.`, bad.map((x) => x.uid))
      : ok(`Every ${c.tag} item has a drying spot.`, items.map((x) => x.uid));
  },

  reachableFromDoor(a, c, content) {
    const items = withTag(a, c.tag);
    if (!items.length) return ok(`No ${c.tag} items here.`);
    const reached = bfs(a.room, doorFrontCells(a.room, a.room.doors[c.door]), a.free);
    const bad = items.filter((x) => !touches(a, x.p.rect, reached));
    return bad.length ? fail(`Can't reach from the ${c.door} door: ${names(content, bad)}.`, bad.map((x) => x.uid))
      : ok(`${names(content, items)} can be reached from the ${c.door} door.`, items.map((x) => x.uid));
  },

  noAdjacent(a, c, content) {
    const A = withTag(a, c.tagA), B = withTag(a, c.tagB);
    const pairs = [];
    for (const x of A) for (const y of B) if (x.uid !== y.uid && rectGap(x.p.rect, y.p.rect) === 0) pairs.push([x, y]);
    return pairs.length
      ? fail(`Touching: ${pairs.map(([x, y]) => `${itemName(content, x.rec)} and ${itemName(content, y.rec)}`).join('; ')}.`, [...new Set(pairs.flat().map((x) => x.uid))])
      : ok(`No ${c.tagA} touches a ${c.tagB} item.`);
  },

  routeToDoorAvoiding(a, c, content) {
    const items = withTag(a, c.tag);
    if (!items.length) return ok(`No ${c.tag} items here.`);
    const avoid = new Set();
    for (const x of withTag(a, c.avoidTag)) {
      for (const [i, j] of rectCells(x.p.rect)) avoid.add(key(i, j));
      for (const k of ringCells(a.room, x.p.rect)) avoid.add(k);
    }
    const reached = bfs(a.room, doorFrontCells(a.room, a.room.doors[c.door]), (k) => a.free(k) && !avoid.has(k));
    const bad = items.filter((x) => !touches(a, x.p.rect, reached));
    return bad.length ? fail(`No route out that avoids ${c.avoidTag}: ${names(content, bad)}.`, bad.map((x) => x.uid))
      : ok(`Every ${c.tag} item has a route to the ${c.door} door away from ${c.avoidTag}.`, items.map((x) => x.uid));
  },

  workSurfaceWithTagWithin(a, c, content) {
    const surfaces = [
      ...a.room.fixtures.filter((f) => (content.fixtures[f.fixtureId].flags ?? []).includes('workSurface')).map((f) => f.rect),
      ...a.placed.filter((x) => x.def.workSurface && x.p.mode === 'floor').map((x) => x.p.rect),
    ];
    if (!surfaces.length) return fail('There is no work surface.');
    const tools = withTag(a, c.tag);
    const reach = ftToCells(c.ft, a.s);
    const near = tools.filter((x) => surfaces.some((r) => rectGap(r, x.p.rect) <= reach));
    return near.length ? ok(`${names(content, near)} within ${c.ft} ft of a work surface.`, near.map((x) => x.uid))
      : fail(`No ${c.tag} item within ${c.ft} ft of a work surface.`, tools.map((x) => x.uid));
  },

  containersInZone(a, c, content) {
    const fs = a.room.fixtures.filter((f) => (content.fixtures[f.fixtureId].flags ?? []).includes(c.containerKind));
    if (!fs.length) return ok('No freezer to lose power.');
    const bad = fs.filter((f) => zoneOf(a, f.rect) !== c.zone);
    return bad.length ? fail(`${bad.length} freezer${bad.length > 1 ? 's are' : ' is'} outside the ${zoneWord(c.zone)} zone.`)
      : ok(`Every freezer is in the ${zoneWord(c.zone)} zone.`);
  },

  bootSpots(a, c, content) {
    let n = 0;
    for (const x of a.placed) if (x.def.bootSpots && x.p.mode === 'floor') n += x.def.bootSpots;
    for (const f of a.room.fixtures) n += content.fixtures[f.fixtureId].bootSpots ?? 0;
    return n >= c.min ? ok(`Room for ${n} pairs of boots.`) : fail(`Room for ${n} pairs of boots (need ${c.min}).`);
  },
};

function touches(a, rect, reached) {
  if (rectCells(rect).some(([i, j]) => reached.has(key(i, j)))) return true;
  return ringCells(a.room, rect).some((k) => reached.has(k));
}

export function runCheck(analysis, check, content) {
  const fn = CHECKS[check.type];
  if (!fn) return fail(`Unknown check "${check.type}".`);
  return fn(analysis, check, content);
}

export function runWinterCard(analysis, card, content) {
  const results = card.checks.map((c) => runCheck(analysis, c, content));
  return { card, results, passed: results.every((r) => r.pass) };
}

// Plain-language version of a check, for the cards players read.
export function describeCheck(c, content) {
  const t = (tag) => content.settings.tags[tag]?.label ?? tag;
  const zs = (z) => z.map(zoneWord).join(' or ');
  switch (c.type) {
    case 'tagInZonesOrContainer': return `Every ${t(c.tag)} item is in the ${zs(c.zones)} zone${c.containerKinds.length ? ' or a freezer' : ''}.`;
    case 'noTagInZone': return `No ${t(c.tag)} item is in the ${zoneWord(c.zone)} zone.`;
    case 'openFloorInZones': return `At least ${c.minSqFt} sq ft of open floor in the ${c.zones.map(zoneWord).join(' and ')} zones.`;
    case 'openFloorForFootprint': return `Open floor in the ${zs(c.zones)} zone for one more ${c.w} x ${c.d} ft item.`;
    case 'clearPath': return 'The 3 ft clear path between the doors is open.';
    case 'doorSwingsClear': return 'Both door swings are clear.';
    case 'allTagHaveDryingSpot': return `Every ${t(c.tag)} item has a drying spot: a hook, the overhead rail, a drying rack, or a boot tray or bench for boots.`;
    case 'reachableFromDoor': return `${t(c.tag)} can be reached from the ${c.door} door over open floor.`;
    case 'noAdjacent': return `No ${t(c.tagA)} item touches a ${t(c.tagB)} item.`;
    case 'routeToDoorAvoiding': return `Every ${t(c.tag)} item has a route to the ${c.door} door that doesn't pass next to ${t(c.avoidTag)}.`;
    case 'workSurfaceWithTagWithin': return `A work surface has a ${t(c.tag)} item within ${c.ft} ft.`;
    case 'containersInZone': return `Every freezer is in the ${zoneWord(c.zone)} zone, so food stays frozen without power.`;
    case 'bootSpots': return `Somewhere for ${c.min} pairs of boots (boot trays and benches).`;
    default: return c.type;
  }
}
