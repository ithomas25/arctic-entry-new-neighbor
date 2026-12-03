// Priority points: each goal card sets how many points it needs, split into points only that
// goal's items earn (a fishing net counts for Fishing) and generic points any item earns
// (storage, work space…). Items earn points once they're in a final spot; placing things well
// together (the "works best when" notes) earns bonus points.
import { rectGap, centerCell, key, zoneMap, wallSpanRect } from './grid.js';
import { itemDef, isFinalSpot, itemName } from './placement.js';

export const DEFAULT_PADDING = { itemBonus: 0, targetPct: 100 };

const scaled = (n, pct) => Math.max(0, Math.round((n * pct) / 100));

// Which goal an item's goal points count toward (null for everyday items).
export function itemGoal(content, rec) {
  const def = itemDef(content, rec);
  if (def.kit === 'missing') return rec.goal ?? null;
  return content.goals[def.kit] ? def.kit : null;
}

export function itemPoints(content, rec, padding = DEFAULT_PADDING) {
  const def = itemDef(content, rec);
  const goal = itemGoal(content, rec);
  const p = def.points ?? {};
  return { goal, goalPts: goal ? (p.goal ?? 0) + (padding.itemBonus ?? 0) : 0, generic: p.generic ?? {} };
}

function bonusHits(b, placed, room, content, zones) {
  const list = placed.filter((x) => b.items.includes(x.rec.itemId));
  const flagged = (flag) => room.fixtures.filter((f) => (content.fixtures[f.fixtureId].flags ?? []).includes(flag));
  return list.filter((x) => {
    const r = x.p.rect;
    switch (b.type) {
      case 'itemInZone':
        if (b.orContainer && x.p.mode === 'container') return true;
        return b.zones.includes(zones.get(key(...centerCell(r))));
      case 'itemNearFixture': return flagged(b.flag).some((f) => x.p.host === f.uid || rectGap(f.rect, r) <= b.ft / content.settings.units.cellFt);
      case 'itemNearItem': return placed.some((y) => y !== x && b.near.includes(y.rec.itemId) && rectGap(y.p.rect, r) <= b.ft / content.settings.units.cellFt);
      case 'itemNearDoor': {
        const d = room.doors[b.door];
        return rectGap(wallSpanRect(room, d.wall, d.offset, d.width, 1), r) <= b.ft / content.settings.units.cellFt;
      }
      default: return false;
    }
  });
}

// porch = { room, items }; household = { goals }.
export function computePriorities(porch, household, content, padding = DEFAULT_PADDING) {
  const cats = content.settings.priorityCategories;
  const pct = padding.targetPct ?? 100;
  const placed = Object.entries(porch.room.placements)
    .filter(([uid, p]) => porch.items[uid] && isFinalSpot(content, porch.items[uid], p))
    .map(([uid, p]) => ({ uid, p, rec: porch.items[uid] }));
  const zones = zoneMap(porch.room, content.settings);

  const goals = household.goals.map((g) => ({ id: g, earned: 0, target: scaled(content.goals[g].target.goal, pct), sources: [] }));
  const generic = Object.fromEntries(cats.map((c) => [c.id, { id: c.id, name: c.name, earned: 0, target: 0, sources: [] }]));
  for (const g of household.goals) for (const [c, n] of Object.entries(content.goals[g].target.generic ?? {})) generic[c].target += scaled(n, pct);

  for (const x of placed) {
    const pts = itemPoints(content, x.rec, padding);
    const goal = goals.find((g) => g.id === pts.goal);
    if (goal && pts.goalPts) { goal.earned += pts.goalPts; goal.sources.push({ label: itemName(content, x.rec), pts: pts.goalPts, uids: [x.uid] }); }
    for (const [c, n] of Object.entries(pts.generic)) if (generic[c]) { generic[c].earned += n; generic[c].sources.push({ label: itemName(content, x.rec), pts: n, uids: [x.uid] }); }
  }
  for (const g of household.goals) {
    for (const b of content.goals[g].bonuses ?? []) {
      const hits = bonusHits(b, placed, porch.room, content, zones);
      if (!hits.length) continue;
      const pts = b.points * hits.length;
      const src = { label: b.label, pts, uids: hits.map((h) => h.uid), bonus: true };
      if (b.cat === 'goal') { const goal = goals.find((x) => x.id === g); goal.earned += pts; goal.sources.push(src); }
      else if (generic[b.cat]) { generic[b.cat].earned += pts; generic[b.cat].sources.push(src); }
    }
  }
  const gen = Object.values(generic).filter((c) => c.target > 0 || c.earned > 0);
  for (const x of [...goals, ...gen]) x.met = x.target > 0 && x.earned >= x.target;
  const capped = (x) => Math.min(x.earned, x.target);
  return {
    goals, generic: gen,
    earned: [...goals, ...gen].reduce((t, x) => t + capped(x), 0),
    target: [...goals, ...gen].reduce((t, x) => t + x.target, 0),
  };
}
