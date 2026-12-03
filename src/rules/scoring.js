// Scoring as pure functions. Point values come from settings.points, with any moderator
// overrides passed in as `points`.
import { analyze, runCheck, runWinterCard } from './checks.js';
import { itemDef } from './placement.js';
import { computePriorities, DEFAULT_PADDING } from './priorities.js';

const pointsOf = (content, points) => ({ ...content.settings.points, ...(points ?? {}) });

// ctx: { content, household, winterIds, padding, points }
export function scorePorch(porch, ctx) {
  const { content, household } = ctx;
  const P = pointsOf(content, ctx.points);
  const a = analyze(porch, content);
  const pri = computePriorities(porch, household, content, ctx.padding ?? DEFAULT_PADDING);
  const rows = [];

  for (const g of pri.goals) {
    rows.push({ label: `Goal: ${content.goals[g.id].name}`, points: g.met ? P.goalMet : 0, detail: `${g.earned} of ${g.target} priority points` });
  }
  for (const c of pri.generic.filter((x) => x.target > 0)) {
    rows.push({ label: `Priority: ${c.name}`, points: c.met ? P.priorityMet : 0, detail: `${c.earned} of ${c.target} points` });
  }

  const blocked = [...a.path].filter((k) => a.occupied.has(k)).length;
  rows.push({ label: 'Clear path', points: blocked ? Math.max(P.pathPenaltyCap, blocked * P.pathPenaltyPerCell) : P.clearPath,
    detail: blocked ? `${blocked} blocked square${blocked > 1 ? 's' : ''}` : 'Open' });

  for (const d of ['interior', 'exterior']) {
    const clear = ![...a.swings[d]].some((k) => a.occupied.has(k));
    rows.push({ label: `${d === 'interior' ? 'Interior' : 'Exterior'} door swing`, points: clear ? P.doorSwing : 0, detail: clear ? 'Clear' : 'Blocked' });
  }

  const winter = (ctx.winterIds ?? []).map((id) => runWinterCard(a, content.winter[id], content));
  for (const w of winter) {
    const failed = w.results.filter((r) => !r.pass).length;
    rows.push({ label: `Winter: ${w.card.name}`, points: failed ? failed * P.winterFailPerCheck : P.winterPass,
      detail: failed ? `${failed} of ${w.results.length} checks missed` : 'Every check met' });
  }

  const hasWaste = a.placed.some((x) => x.tags.includes('Waste'));
  const waste = runCheck(a, { type: 'routeToDoorAvoiding', tag: 'Waste', door: 'exterior', avoidTag: 'Food' }, content);
  rows.push({ label: 'Waste path', points: hasWaste && waste.pass ? P.wastePath : 0,
    detail: hasWaste ? waste.detail : 'No Waste items in this porch' });

  const missing = a.placed.filter((x) => itemDef(content, x.rec).kit === 'missing' && x.rec.label?.trim()).length;
  rows.push({ label: 'Missing pieces placed and labelled', points: Math.min(P.missingCap, missing) * P.missingPiece, detail: `${missing} placed` });

  const heat = content.settings.boards[porch.board].heatCost;
  rows.push({ label: `Heat cost (${content.settings.boards[porch.board].name})`, points: heat, detail: '' });

  return { rows, total: rows.reduce((t, r) => t + r.points, 0), winter, priorities: pri, analysis: a };
}

// The most this porch could score: every goal and priority met, a clear path and both swings,
// every Winter condition met, the waste path (if any Waste was drafted) and Missing pieces
// (as many as were drafted, up to the cap).
export function porchMax(porch, ctx) {
  const { content, household, allItems } = ctx;
  const P = pointsOf(content, ctx.points);
  const all = Object.values(allItems);
  const pri = computePriorities({ room: { ...porch.room, placements: {} }, items: {} }, household, content, ctx.padding ?? DEFAULT_PADDING);
  const waste = all.some((it) => (it.tags ?? content.items[it.itemId].tags).includes('Waste'));
  const missing = Math.min(P.missingCap, all.filter((it) => content.items[it.itemId].kit === 'missing').length);
  return pri.goals.length * P.goalMet + pri.generic.filter((c) => c.target > 0).length * P.priorityMet
    + P.clearPath + 2 * P.doorSwing + (ctx.winterIds ?? []).length * P.winterPass
    + (waste ? P.wastePath : 0) + missing * P.missingPiece + content.settings.boards[porch.board].heatCost;
}

export function teamScore(porchTotals, sharedCount, unusedCount, content, points) {
  const P = pointsOf(content, points);
  const porches = porchTotals.reduce((a, b) => a + b, 0);
  return { porches, shared: sharedCount * P.sharedItem, unused: unusedCount * P.unusedItem,
    total: porches + sharedCount * P.sharedItem + unusedCount * P.unusedItem };
}
