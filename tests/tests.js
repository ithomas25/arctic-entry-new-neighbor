// Rules and scoring tests. Open tests/index.html in a browser (served over http).
// No build step: this is a tiny assert runner instead of Vitest (see DECISIONS.md).
import { loadContent } from '../src/content/loader.js';
import { zoneMap, pathCells, doorSwingCells, key, boardDims, rotateDesign, defaultDesign } from '../src/rules/grid.js';
import { validateItem, validateFixture, fixtureTarget, itemTarget, shelfTarget, wallTarget } from '../src/rules/placement.js';
import { computePriorities } from '../src/rules/priorities.js';
import { analyze, runCheck } from '../src/rules/checks.js';
import { scorePorch, teamScore, porchMax } from '../src/rules/scoring.js';
import { apply } from '../src/core/reducer.js';
import { initialState, MOD } from '../src/core/state.js';
import { canPerform } from '../src/core/permissions.js';

const results = [];
const test = (name, fn) => { try { fn(); results.push({ name, ok: true }); } catch (e) { results.push({ name, ok: false, msg: e.message }); } };
const eq = (a, b, m = '') => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m} expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); };
const truthy = (v, m) => { if (!v) throw new Error(m || 'expected truthy'); };

const content = await loadContent('../content/');
const S = content.settings;

// Medium room 16 x 24 cells. Interior door on N, exterior on S, both centred.
function room(opts = {}) {
  const { W, D } = boardDims(S, opts.board ?? 'M');
  const r = { board: opts.board ?? 'M', W, D, windows: [], fixtures: [], placements: {},
    doors: { interior: { wall: 0, offset: 5, width: 6 }, exterior: { wall: 2, offset: 5, width: 6 } } };
  if (opts.adjacent) r.doors.exterior = { wall: 1, offset: 9, width: 6 };
  return r;
}
let uid = 0;
function put(r, items, itemId, mode, rect, extra = {}) {
  const u = `t${uid++}`;
  items[u] = { uid: u, itemId, label: extra.label, tags: extra.tags };
  r.placements[u] = { mode, rect, rot: 0, host: extra.host ?? null, wall: extra.wall ?? -1, level: extra.level ?? 0, along: extra.along ?? 0, y: extra.y };
  return u;
}
function fix(r, fixtureId, rect, mount = 'floor', wall = -1) {
  const f = { uid: `f${uid++}`, fixtureId, rect, mount, wall, rot: 0 };
  r.fixtures.push(f); return f;
}
const check = (r, items, c) => runCheck(analyze({ room: r, items }, content), c, content);

test('content loads and validates', () => { truthy(content.items.boots); truthy(content.winterList.length === 7); });

test('zones: cold near exterior, warm near interior, cold wins', () => {
  const z = zoneMap(room(), S);
  eq(z.get(key(8, 23)), 'Cold'); eq(z.get(key(8, 0)), 'Warm'); eq(z.get(key(8, 12)), 'Buffer');
  const small = { ...room({ board: 'S' }), W: 12, D: 4 };
  small.doors = { interior: { wall: 0, offset: 3, width: 6 }, exterior: { wall: 2, offset: 3, width: 6 } };
  eq(zoneMap(small, S).get(key(6, 1)), 'Cold', 'overlap goes to Cold');
});

test('path strip is 6 cells wide between opposite doors', () => {
  const p = pathCells(room(), S);
  eq([...Array(16).keys()].filter((i) => p.has(key(i, 12))), [5, 6, 7, 8, 9, 10]);
});

test('path strip bends for doors on adjacent walls', () => {
  const p = pathCells(room({ adjacent: true }), S);
  truthy(p.has(key(8, 2)), 'leg from interior door'); truthy(p.has(key(14, 12)), 'leg to exterior door');
  truthy(!p.has(key(2, 20)), 'not in far corner');
});

test('door swing is a quarter circle hinged at the low end', () => {
  const sw = doorSwingCells(room(), { wall: 0, offset: 5, width: 6 });
  truthy(sw.has(key(5, 0))); truthy(sw.has(key(5, 5))); truthy(!sw.has(key(10, 5)), 'far corner outside the arc');
});

test('fixtures cannot block the path or a door swing', () => {
  const r = room();
  eq(validateFixture(r, content, fixtureTarget(r, content, 'work_table', [8, 12], 0)).ok, false);
  eq(validateFixture(r, content, fixtureTarget(r, content, 'shelf_d1', [1, 12], 0, 3)).ok, true);
});

test('wall fixtures snap to your own wall, right into the corner', () => {
  const t = fixtureTarget(room(), content, 'shelf_d15', [0.4, 20], 0, 2);
  eq([t.wall, t.rect.x, t.rect.y + t.rect.d], [2, 0, 24]);
});

test('shelves may cover a window, not a door', () => {
  const r = room(); r.windows.push({ wall: 3, offset: 8, width: 6 });
  eq(validateFixture(r, content, fixtureTarget(r, content, 'shelf_d1', [0.5, 11], 0, 3)).ok, true);
});

test('floor items cannot overlap fixtures or block a door swing; staging warns', () => {
  const r = room(); const items = { a: { uid: 'a', itemId: 'ulu_knives' }, b: { uid: 'b', itemId: 'boots' } };
  fix(r, 'work_table', { x: 0, y: 8, w: 6, d: 4 });
  eq(validateItem(r, content, items, 'a', { mode: 'floor', rect: { x: 1, y: 9, w: 2, d: 1 } }).ok, false);
  const v = validateItem(r, content, items, 'a', { mode: 'floor', rect: { x: 1, y: 14, w: 2, d: 1 } });
  truthy(v.ok && /final spot/.test(v.warn));
  eq(validateItem(r, content, items, 'b', { mode: 'floor', rect: { x: 6, y: 1, w: 2, d: 2 } }).ok, false, 'door swing');
});

test('shelf slots: clearance by level, no overlap, no overhang', () => {
  const r = room(); const f = fix(r, 'shelf_d2', { x: 0, y: 8, w: 4, d: 8 }, 'wall', 3);
  const items = { a: { uid: 'a', itemId: 'jars' }, b: { uid: 'b', itemId: 'jars' }, m: { uid: 'm', itemId: 'missing_m', label: 'x' } };
  const ta = shelfTarget(r, content, items.a, f.uid, 0, 2);
  eq(validateItem(r, content, items, 'a', ta).ok, true);
  r.placements.a = ta;
  eq(validateItem(r, content, items, 'b', shelfTarget(r, content, items.b, f.uid, 0, 3)).ok, false, 'overlaps jars');
  eq(validateItem(r, content, items, 'b', shelfTarget(r, content, items.b, f.uid, 0, 7)).ok, true, 'next slot');
  eq(validateItem(r, content, items, 'm', shelfTarget(r, content, items.m, f.uid, 2, 4)).ok, false, '2 ft item on 1.5 ft top shelf');
  eq(validateItem(r, content, items, 'm', shelfTarget(r, content, items.m, f.uid, 1, 4)).ok, true, '2 ft item on 2 ft middle shelf');
  const d1 = fix(r, 'shelf_d1', { x: 14, y: 8, w: 2, d: 6 }, 'wall', 1);
  const g = { g: { uid: 'g', itemId: 'fresh_greens' } };
  const turned = validateItem(r, content, g, 'g', shelfTarget(r, content, g.g, d1.uid, 0, 3, 1));
  truthy(!turned.ok && /rotate/.test(turned.reason), 'overhang says rotate');
  eq(validateItem(r, content, g, 'g', shelfTarget(r, content, g.g, d1.uid, 0, 3, 0)).ok, true);
});

test('wall items: own hang height, above low things, not over doors or windows', () => {
  const r = room(); r.windows.push({ wall: 3, offset: 14, width: 6 });
  const items = { a: { uid: 'a', itemId: 'parka' }, c: { uid: 'c', itemId: 'coat_hooks' } };
  eq(validateItem(r, content, items, 'a', itemTarget(r, content, items, 'a', 'wall', [8, 0.2], 0, 0)).ok, false, 'door');
  fix(r, 'bench', { x: 0, y: 2, w: 3, d: 8 });
  eq(validateItem(r, content, items, 'a', wallTarget(r, content, items.a, 3, 6, null)).ok, true, 'parka over bench');
  eq(validateItem(r, content, items, 'a', wallTarget(r, content, items.a, 3, 6, 0)).ok, false, 'parka down on the bench');
  eq(validateItem(r, content, items, 'c', wallTarget(r, content, items.c, 3, 17, 4)).ok, false, 'over the window');
  eq(validateItem(r, content, items, 'c', wallTarget(r, content, items.c, 3, 17, 6.5)).ok, true, 'above the window');
});

test('room designs turn so the interior door lands on the Household wall', () => {
  const d = defaultDesign(S, 'M');
  d.doors.exterior = { wall: 1, offset: 2, width: 6 };
  const t = rotateDesign(d, 1);
  eq([t.W, t.D, t.doors.interior.wall, t.doors.exterior.wall, t.doors.exterior.offset], [24, 16, 1, 2, 16 - 2 - 6 + 8]);
});

// ---------- every check type ----------
test('check tagInZonesOrContainer', () => {
  const r = room(), items = {};
  eq(check(r, items, { type: 'tagInZonesOrContainer', tag: 'KeepFrozen', zones: ['Cold'], containerKinds: ['freezer'] }).pass, true, 'empty porch passes');
  put(r, items, 'meat_quarters', 'floor', { x: 0, y: 12, w: 4, d: 3 });
  eq(check(r, items, { type: 'tagInZonesOrContainer', tag: 'KeepFrozen', zones: ['Cold'], containerKinds: ['freezer'] }).pass, false);
  const fz = fix(r, 'freezer_chest', { x: 0, y: 2, w: 8, d: 5 });
  r.placements[Object.keys(items)[0]] = { mode: 'container', rect: fz.rect, host: fz.uid, rot: 0, wall: -1 };
  eq(check(r, items, { type: 'tagInZonesOrContainer', tag: 'KeepFrozen', zones: ['Cold'], containerKinds: ['freezer'] }).pass, true);
});
test('check noTagInZone', () => {
  const r = room(), items = {};
  put(r, items, 'jars', 'floor', { x: 0, y: 22, w: 4, d: 2 });
  eq(check(r, items, { type: 'noTagInZone', tag: 'NoFreeze', zone: 'Cold' }).pass, false);
});
test('check openFloorInZones and openFloorForFootprint', () => {
  const r = room(), items = {};
  eq(check(r, items, { type: 'openFloorInZones', zones: ['Buffer', 'Cold'], minSqFt: 8 }).pass, true);
  eq(check(r, items, { type: 'openFloorForFootprint', zones: ['Cold'], w: 2, d: 4 }).pass, true);
  fix(r, 'counter', { x: 0, y: 16, w: 16, d: 8 });
  eq(check(r, items, { type: 'openFloorForFootprint', zones: ['Cold'], w: 2, d: 4 }).pass, false, 'full porch');
});
test('check clearPath and doorSwingsClear', () => {
  const r = room(), items = {};
  eq(check(r, items, { type: 'clearPath' }).pass, true);
  put(r, items, 'cooler', 'floor', { x: 6, y: 12, w: 5, d: 3 });
  eq(check(r, items, { type: 'clearPath' }).pass, false);
  eq(check(r, items, { type: 'doorSwingsClear' }).pass, true);
  put(r, items, 'boots', 'floor', { x: 6, y: 1, w: 2, d: 2 });
  eq(check(r, items, { type: 'doorSwingsClear' }).pass, false);
});
test('check allTagHaveDryingSpot', () => {
  const r = room(), items = {};
  put(r, items, 'parka', 'wall', { x: 0, y: 8, w: 2, d: 4 }, { wall: 3 });
  eq(check(r, items, { type: 'allTagHaveDryingSpot', tag: 'Wet' }).pass, true);
  put(r, items, 'boots', 'floor', { x: 12, y: 10, w: 2, d: 2 });
  eq(check(r, items, { type: 'allTagHaveDryingSpot', tag: 'Wet' }).pass, false);
  put(r, items, 'boot_tray', 'floor', { x: 12, y: 12, w: 5 - 1, d: 3 });
  eq(check(r, items, { type: 'allTagHaveDryingSpot', tag: 'Wet' }).pass, true, 'boots next to tray');
});
test('check reachableFromDoor', () => {
  const r = room(), items = {};
  put(r, items, 'water_jug', 'floor', { x: 0, y: 4, w: 2, d: 2 });
  eq(check(r, items, { type: 'reachableFromDoor', tag: 'Water', door: 'interior' }).pass, true);
  fix(r, 'counter', { x: 0, y: 6, w: 16, d: 2 });
  fix(r, 'counter', { x: 2, y: 0, w: 2, d: 6 });
  eq(check(r, items, { type: 'reachableFromDoor', tag: 'Water', door: 'exterior' }).pass, false);
});
test('check noAdjacent', () => {
  const r = room(), items = {};
  put(r, items, 'cooler', 'floor', { x: 0, y: 10, w: 5, d: 3 });
  put(r, items, 'garbage', 'floor', { x: 5, y: 13, w: 3, d: 3 });
  eq(check(r, items, { type: 'noAdjacent', tagA: 'Food', tagB: 'Waste' }).pass, false, 'diagonal touch');
  r.placements[Object.keys(items)[1]].rect = { x: 12, y: 10, w: 3, d: 3 };
  eq(check(r, items, { type: 'noAdjacent', tagA: 'Food', tagB: 'Waste' }).pass, true);
});
test('check routeToDoorAvoiding', () => {
  const r = room(), items = {};
  put(r, items, 'garbage', 'floor', { x: 0, y: 18, w: 3, d: 3 });
  eq(check(r, items, { type: 'routeToDoorAvoiding', tag: 'Waste', door: 'exterior', avoidTag: 'Food' }).pass, true);
  put(r, items, 'cooler', 'floor', { x: 2, y: 21, w: 14, d: 2 });
  eq(check(r, items, { type: 'routeToDoorAvoiding', tag: 'Waste', door: 'exterior', avoidTag: 'Food' }).pass, false);
});
test('check workSurfaceWithTagWithin', () => {
  const r = room(), items = {};
  eq(check(r, items, { type: 'workSurfaceWithTagWithin', tag: 'Tool', ft: 2 }).pass, false, 'no surface');
  const t = fix(r, 'work_table', { x: 0, y: 8, w: 6, d: 4 });
  put(r, items, 'chainsaw', 'shelf', t.rect, { host: t.uid });
  eq(check(r, items, { type: 'workSurfaceWithTagWithin', tag: 'Tool', ft: 2 }).pass, true);
});
test('check containersInZone', () => {
  const r = room(), items = {};
  eq(check(r, items, { type: 'containersInZone', containerKind: 'freezer', zone: 'Cold' }).pass, true, 'no freezer');
  fix(r, 'freezer_upright', { x: 0, y: 8, w: 5, d: 5 });
  eq(check(r, items, { type: 'containersInZone', containerKind: 'freezer', zone: 'Cold' }).pass, false);
});
test('check bootSpots', () => {
  const r = room(), items = {};
  fix(r, 'bench', { x: 0, y: 8, w: 8, d: 3 });
  eq(check(r, items, { type: 'bootSpots', min: 4 }).pass, false);
  put(r, items, 'boot_tray', 'floor', { x: 12, y: 10, w: 5 - 1, d: 3 });
  eq(check(r, items, { type: 'bootSpots', min: 4 }).pass, true);
});

// ---------- priorities and scoring ----------
const hh = (goals = []) => ({ goals });
test('priority points: goal items, generic points and bonuses', () => {
  const r = room(), items = {};
  const fz = fix(r, 'freezer_chest', { x: 11, y: 16, w: 5, d: 8 });
  const t = fix(r, 'work_table', { x: 0, y: 8, w: 6, d: 4 });
  put(r, items, 'meat_quarters', 'container', fz.rect, { host: fz.uid });
  put(r, items, 'ulu_knives', 'shelf', { x: 0, y: 8, w: 2, d: 1 }, { host: t.uid });
  put(r, items, 'boots', 'floor', { x: 12, y: 10, w: 2, d: 2 });
  const pri = computePriorities({ room: r, items }, hh(['hunting']), content);
  const g = pri.goals[0];
  eq([g.id, g.earned], ['hunting', 3 + 1 + 2], 'quarters 3 + ulu 1 + frozen bonus 2');
  const close = pri.generic.find((c) => c.id === 'close');
  eq(close.earned, 1, 'ulu near the work table');
  const padded = computePriorities({ room: r, items }, hh(['hunting']), content, { itemBonus: 1, targetPct: 50 });
  eq([padded.goals[0].earned, padded.goals[0].target], [8, 5]);
});
test('empty porch scores path, swings and heat', () => {
  const porch = { household: 0, board: 'M', room: room(), items: {} };
  eq(scorePorch(porch, { content, household: hh(), winterIds: [] }).total, 2 + 1 + 1 - 2);
});
test('goal rows, path penalty cap, winter condition, missing pieces', () => {
  const r = room(), items = {};
  put(r, items, 'sled', 'floor', { x: 5, y: 9, w: 5, d: 12 });
  put(r, items, 'missing_s', 'floor', { x: 12, y: 10, w: 2, d: 2 }, { label: 'Dog food', tags: [] });
  const sc = scorePorch({ household: 0, board: 'M', room: r, items }, { content, household: hh(['hunting']), winterIds: ['gear_repair'] });
  const row = (l) => sc.rows.find((x) => x.label.startsWith(l)).points;
  eq(row('Goal'), 0); eq(row('Clear path'), -6); eq(row('Winter: Gear Repair'), -1); eq(row('Missing'), 1); eq(row('Waste path'), 0);
});
test('porchMax and team score', () => {
  const porch = { household: 0, board: 'M', room: room(), items: {} };
  eq(porchMax(porch, { content, allItems: {}, household: hh(['hunting']), winterIds: ['freeze_up', 'gear_repair', 'snowed_in'] }), 3 + 2 + 2 + 2 + 6 - 2);
  eq(teamScore([5, 3], 2, 4, content).total, 6);
});

// ---------- reducer + permissions ----------
test('a full 2-round game: design, simultaneous draft, roles, borrowing', () => {
  let st = initialState();
  const go = (type, seat, payload) => {
    const res = apply(st, { type, seat, payload, at: 1 }, content);
    if (res.error) throw new Error(`${type} by ${seat}: ${res.error}`);
    st = res.state;
  };
  const refuse = (type, seat, payload) => truthy(!canPerform(st, { type, seat, payload }, content).ok, `${type} by ${seat} should be refused`);
  go('startGame', MOD, { seats: [0, 1, 2, 3].map((i) => ({ name: `P${i}` })), householdOrder: [0, 1], seed: 'x', winter: true });
  go('toggleGoal', 0, { goalId: 'work' });
  go('toggleGoal', 1, { goalId: 'work' });
  refuse('toggleGoal', 2, { goalId: 'craft' });
  const d = structuredClone(st.households[1].design);
  d.doors.exterior = { wall: 3, offset: 4, width: 6 };
  refuse('setDesign', 1, { design: { ...d, doors: { ...d.doors, exterior: { ...d.doors.interior } } } });
  go('setDesign', 1, { design: d });
  go('openMarket', MOD, {});
  go('draftItem', 2, { itemId: 'chainsaw', forHousehold: 0 });
  go('draftItem', 0, { itemId: 'chainsaw', forHousehold: 1 });
  go('draftItem', 3, { itemId: 'boots' });
  go('draftItem', 1, { itemId: 'fuel_can', forHousehold: 1 });
  refuse('draftItem', MOD, { itemId: 'boots' });
  for (const s of [0, 1, 2, 3]) go('doneDraft', s, {});
  eq(st.phase, 'summer'); eq(st.winter.conditions.length, 3);
  eq(st.round.doorkeeper, 2);
  const t = fixtureTarget(st.round.room, content, 'shelf_d1', [0.5, 12], 0, 3);
  refuse('placeFixture', 1, t);
  go('placeFixture', 3, t);
  go('placeFixture', 1, fixtureTarget(st.round.room, content, 'shelf_d1', [15.5, 12], 0, 1));
  go('placeFixture', 1, fixtureTarget(st.round.room, content, 'work_table', [13, 4], 1));
  go('placeFixture', 0, fixtureTarget(st.round.room, content, 'bench', [1.5, 4], 1));
  go('lockLayout', MOD, {});
  eq(st.round.step, 'organize');
  const [sawA, sawB] = st.pool.filter((u) => st.items[u].itemId === 'chainsaw');
  const boots = st.pool.find((u) => st.items[u].itemId === 'boots');
  const fuel = st.pool.find((u) => st.items[u].itemId === 'fuel_can');
  const floor = { mode: 'floor', rect: { x: 6, y: 12, w: 5, d: 2 } };
  refuse('placeItem', 1, { uid: sawA, target: floor });
  go('placeItem', 0, { uid: sawA, target: floor });
  go('placeItem', 3, { uid: boots, target: { mode: 'floor', rect: { x: 12, y: 16, w: 2, d: 2 } } });
  refuse('placeItem', 0, { uid: fuel, target: { mode: 'floor', rect: { x: 2, y: 16, w: 2, d: 2 } } });
  go('askBorrow', 0, { uid: fuel });
  refuse('lendItem', 2, { uid: fuel });
  go('lendItem', 1, { uid: fuel });
  go('placeItem', 0, { uid: fuel, target: { mode: 'floor', rect: { x: 2, y: 16, w: 2, d: 2 } } });
  const shelf = st.round.room.fixtures.find((f) => f.wall === 3);
  const onShelf = shelfTarget(st.round.room, content, st.items[sawA], shelf.uid, 0, 3);
  refuse('placeItem', 1, { uid: sawA, target: onShelf });
  go('placeItem', 3, { uid: sawA, target: onShelf });
  refuse('returnToPool', 1, { uid: sawA });
  go('endStep', MOD, {});
  eq(st.porches.length, 1); eq(st.round.household, 1); eq(st.round.doorkeeper, 0, 'adjacent exterior door');
  eq(st.items[fuel].lentFrom, 1);
  void sawB;
});

test('draft: take back refunds freight; done seats can rejoin', () => {
  let st = initialState();
  const go = (type, seat, payload) => { const res = apply(st, { type, seat, payload, at: 1 }, content); if (res.error) throw new Error(`${type}: ${res.error}`); st = res.state; };
  go('startGame', MOD, { seats: [0, 1, 2, 3].map((i) => ({ name: `P${i}` })), householdOrder: [0, 1] });
  for (const h of [0, 1]) go('toggleGoal', h, { goalId: 'work' });
  go('openMarket', 0, {});
  const before = st.draft.market.chainsaw;
  go('draftItem', 0, { itemId: 'chainsaw', forHousehold: 0 });
  const uid = st.pool[0];
  truthy(!canPerform(st, { type: 'undraftItem', seat: 1, payload: { uid } }, content).ok, 'only the drafter takes back');
  go('undraftItem', 0, { uid });
  eq([st.pool.length, st.draft.freight[0], st.draft.market.chainsaw], [0, 12, before]);
  go('doneDraft', 1, {});
  go('rejoinDraft', 1, {});
  eq(st.draft.done[1], false);
  go('setWinter', MOD, { enabled: true, conditions: ['gear_repair'] });
  go('endDraft', MOD, {});
  eq(st.winter.conditions, ['gear_repair']);
});

render();
function render() {
  const fails = results.filter((r) => !r.ok);
  document.body.innerHTML = `<h1>${fails.length ? `${fails.length} failing` : 'All passing'} · ${results.length} tests</h1>
    <ul>${results.map((r) => `<li class="${r.ok ? 'ok' : 'bad'}">${r.ok ? '✓' : '✗'} ${r.name}${r.ok ? '' : ` — ${r.msg}`}</li>`).join('')}</ul>`;
  window.testResults = results;
}
