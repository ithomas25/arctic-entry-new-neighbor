// Loads every content file at runtime and validates it. Editing a JSON file
// and reloading the page is all it takes to change the game.

const FILES = ['settings', 'items', 'fixtures', 'goals', 'winter', 'consultant'];
const SIZES = ['S', 'M', 'L', 'XL'];
const PLACEMENTS = ['floor', 'shelf', 'wall', 'overhead', 'container'];
const CHECK_TYPES = [
  'tagInZonesOrContainer', 'noTagInZone', 'openFloorInZones', 'openFloorForFootprint',
  'clearPath', 'doorSwingsClear', 'allTagHaveDryingSpot', 'reachableFromDoor',
  'noAdjacent', 'routeToDoorAvoiding', 'workSurfaceWithTagWithin', 'containersInZone', 'bootSpots',
];

export async function loadContent(base = 'content/') {
  const raw = {};
  await Promise.all(FILES.map(async (f) => {
    const res = await fetch(`${base}${f}.json`, { cache: 'no-cache' });
    if (!res.ok) throw new ContentError([`${f}.json: could not load (${res.status})`]);
    try { raw[f] = await res.json(); } catch (e) { throw new ContentError([`${f}.json: not valid JSON (${e.message})`]); }
  }));
  return buildContent(raw);
}

export class ContentError extends Error {
  constructor(problems) { super(problems.join('\n')); this.problems = problems; }
}

export function buildContent(raw) {
  const problems = validate(raw);
  if (problems.length) throw new ContentError(problems);
  const byId = (list) => Object.fromEntries(list.map((r) => [r.id, r]));
  return {
    settings: raw.settings,
    items: byId(raw.items), itemList: raw.items,
    fixtures: byId(raw.fixtures), fixtureList: raw.fixtures,
    goals: byId(raw.goals), goalList: raw.goals,
    winter: byId(raw.winter), winterList: raw.winter,
    consultant: byId(raw.consultant), consultantList: raw.consultant,
  };
}

function validate(raw) {
  const p = [];
  const need = (file, rec, field, ok) => { if (!ok) p.push(`${file}.json → ${rec?.id ?? '(no id)'} → ${field}`); };
  const tags = Object.keys(raw.settings?.tags ?? {});
  need('settings', { id: 'settings' }, 'boards', raw.settings?.boards);
  need('settings', { id: 'settings' }, 'tags', tags.length);
  for (const it of raw.items ?? []) {
    need('items', it, 'id', typeof it.id === 'string');
    need('items', it, 'name', typeof it.name === 'string');
    need('items', it, 'size (S, M, L or XL)', SIZES.includes(it.size));
    need('items', it, 'dims {w,d,h} in feet', it.dims && it.dims.w > 0 && it.dims.d > 0 && it.dims.h > 0);
    need('items', it, 'placements', Array.isArray(it.placements) && it.placements.length && it.placements.every((x) => PLACEMENTS.includes(x)));
    need('items', it, 'tags (unknown tag)', Array.isArray(it.tags) && it.tags.every((t) => tags.includes(t)));
    need('items', it, 'count', Number.isInteger(it.count) && it.count > 0);
  }
  const itemIds = new Set((raw.items ?? []).map((i) => i.id));
  for (const f of raw.fixtures ?? []) {
    need('fixtures', f, 'name', typeof f.name === 'string');
    need('fixtures', f, 'dims', f.dims && f.dims.w > 0 && f.dims.d > 0);
    need('fixtures', f, 'mount', Array.isArray(f.mount) && f.mount.length);
  }
  for (const g of raw.goals ?? []) {
    need('goals', g, 'kind', g.kind === 'goal' || g.kind === 'practice');
    for (const k of g.kit ?? []) need('goals', g, `kit item "${k}" does not exist`, itemIds.has(k));
  }
  for (const w of raw.winter ?? []) {
    need('winter', w, 'checks', Array.isArray(w.checks) && w.checks.length);
    for (const c of w.checks ?? []) need('winter', w, `check type "${c.type}"`, CHECK_TYPES.includes(c.type));
  }
  for (const c of raw.consultant ?? []) need('consultant', c, 'ask', typeof c.ask === 'string');
  return p;
}
