// The New Neighbor: game state and its one pure reducer. Every computer replays the same
// actions through apply(), so this file is the whole rulebook for who may do what.
//   seat 0      the new neighbor (the designer)
//   seats 1-5   community members
// Goals and sorting are shared. From Step 3 on, every player designs and fills a room of
// their own (st.rooms[seat], st.placed[seat]), and each room gets its own score.
import { resizeRoom, validateFixture, validateOpenings, validateItem, autoLayout, autoPlace, fixtureDef, HOUSE_WALL } from './geom.js';
import { HOUSE, ENTRY_SQ, sideLen } from './wind.js';

export const NEIGHBOR = 0;
export const MAX_COMMUNITY = 5;
export const PHASES = ['setup', 'goals', 'sort', 'orient', 'design', 'place', 'score', 'feedback'];
export const STEPS = ['goals', 'sort', 'orient', 'design', 'place']; // the exercises a host can choose from
export const STEP_TITLES = { goals: 'Set goals', sort: 'Sort what comes in', orient: 'Orient your arctic entry', design: 'Design your entry', place: 'Place everything', score: 'Score', feedback: 'Feedback' };
export const STEP_BLURBS = {
  goals: 'Choose and write goals for the entry together.',
  sort: 'Drag what belongs into the arctic entry.',
  orient: 'Set where storms come from, turn the house, and slide the entry along its walls.',
  design: 'Each player sizes and furnishes an entry of their own.',
  place: 'Each player puts everything into the room they designed.',
};
export const WHERE = ['outside', 'entry', 'inside', 'none'];

// The site, for Step "Orient": a house seen from above, turned by `rot` degrees (clockwise,
// north up), with the entry as a small square against one of its sides. Sides in the
// house's own frame: 0 top, 1 right, 2 bottom, 3 left; `t` is the square's centre along that
// side, in feet from the side's start (clockwise). `storm` is the bearing storms come from.
export { HOUSE, ENTRY_SQ, sideLen };
export const defaultSite = () => ({ rot: 0, side: 2, t: HOUSE.w / 2 });
export function clampSite(p) {
  const side = [0, 1, 2, 3].includes(Number(p.side)) ? Number(p.side) : 2;
  const L = sideLen(side), half = ENTRY_SQ / 2;
  const rot = ((Math.round(Number(p.rot) || 0) % 360) + 360) % 360;
  const t = Math.max(half, Math.min(L - half, Math.round((Number(p.t) || L / 2) * 2) / 2));
  return { rot, side, t };
}

// What the players call the room: "arctic entryway", "arctic porch", or their own word.
export function cleanTerm(p) {
  if (p?.key === 'porch') return { key: 'porch' };
  if (p?.key === 'custom' && String(p.word ?? '').trim()) return { key: 'custom', word: String(p.word).trim().slice(0, 30) };
  return { key: 'entryway' };
}

// "Step 2 · Sort what comes in", numbered among the steps this game uses.
export function stepName(st, phase) {
  if (!STEP_TITLES[phase]) return null;
  const list = [...(st.steps ?? STEPS), 'score', ...(st.feedbackOn ? ['feedback'] : [])];
  const n = list.indexOf(phase) + 1;
  return `Step ${n || '·'} · ${STEP_TITLES[phase]}`;
}

export function initialState() {
  return { v: 3, phase: 'setup', players: { 0: { name: 'New neighbor' } }, community: [], steps: [...STEPS], helper: false, feedbackOn: false, feedback: {}, solo: false, term: null, storm: 0, sites: {}, nextId: 1, goals: [], prompts: [], items: {}, suggested: {}, rooms: {}, placed: {}, agree: {}, auto: {}, filled: {} };
}

// Playing alone, the one player is a community member (seat 1) helping a new neighbor who
// isn't at the table: the new neighbor's seat isn't in the game.
export const seatsInGame = (st) => (st.solo ? [...st.community] : [NEIGHBOR, ...st.community]);
export const SOLO_SEAT = 1;
export const allAgree = (st) => seatsInGame(st).every((s) => st.agree[s]);
export const playerName = (st, seat) => st.players[seat]?.name || (seat === 0 ? 'New neighbor' : `Neighbor ${seat}`);
// One player's view of the game: the shared goals and items, with their own room and placements.
// The geometry module reads st.room and st.placed, so it works on a view unchanged.
export const roomView = (st, seat) => ({ ...st, room: st.rooms[seat], placed: st.placed[seat] ?? {}, site: st.sites?.[seat] ?? null });

// A room to start from: 8 by 10 ft, the outside door on the north wall (the top of the plan)
// and the house door on the south wall, against the house.
export function defaultRoom(nb) {
  const r = nb.room;
  return {
    W: r.W, D: r.D, H: r.H, insulated: false,
    doors: [
      { id: 'ext', kind: 'exterior', wall: 0, offset: 2.5, width: nb.doors.exterior.width },
      { id: 'int', kind: 'interior', wall: HOUSE_WALL, offset: 3, width: nb.doors.interior.width },
    ],
    windows: [{ id: 'w1', wall: 1, offset: 4, width: nb.window.width, sill: nb.window.sill, height: nb.window.height }],
    fixtures: [],
  };
}

const ROOM_ACTS = ['resize', 'moveOpening', 'addWindow', 'removeWindow', 'putFixture', 'removeFixture', 'setInsulated', 'autoDesign'];
const listGoal = (nb, id) => [...nb.goals.map((g) => ({ ...g, src: 'list' })), ...nb.personal.map((g) => ({ ...g, src: 'personal' }))].find((g) => g.id === id);
// Only the new neighbor chooses a goal's kind; community members' goals are community goals.
const kindOf = (k, seat) => (seat !== NEIGHBOR ? 'community' : k === 'community' ? 'community' : 'neighbor');

// Who may do each thing, and in which step. Returns an error message, or null.
export function canPerform(st, a, content) {
  const { type, seat, payload: p = {} } = a;
  const nb = content.nb;
  const inGame = seatsInGame(st).includes(seat);
  const neighborOnly = seat === NEIGHBOR ? null : 'Only the new neighbor can do that';
  switch (type) {
    case 'setName': return st.phase === 'setup' ? null : 'The game has started';
    case 'start':
      if (st.phase !== 'setup') return 'Already started';
      if (neighborOnly) return neighborOnly;
      if (!p.solo && (p.community ?? []).length < 1) return 'At least one community member has to join first';
      if (p.steps && !p.steps.some((s) => STEPS.includes(s))) return 'Choose at least one step';
      return null;
    case 'playAgain': return st.phase === 'score' ? (st.solo ? null : neighborOnly) : 'Not yet';
  }
  if (!inGame) return "You're not in this game";
  const goal = st.goals.find((g) => g.id === p.id);
  switch (type) {
    case 'pickGoal':
      if (st.phase !== 'goals') return 'Goals are set in step 1';
      if (!listGoal(nb, p.id)) return 'No such goal';
      return goal ? 'That goal is already chosen' : null;
    case 'addGoal':
      if (st.phase !== 'goals') return 'Goals are set in step 1';
      return String(p.name ?? '').trim() ? null : 'Write the goal first';
    case 'removeGoal':
      if (st.phase !== 'goals') return 'Goals are set in step 1';
      if (!goal) return 'That goal is gone';
      return seat === NEIGHBOR || goal.by === seat ? null : 'Only the new neighbor or whoever added it can remove that goal';
    case 'setGoalKind':
      if (st.phase !== 'goals') return 'Goals are set in step 1';
      if (!goal) return 'That goal is gone';
      return neighborOnly;
    case 'editGoal':
      if (st.phase !== 'goals') return 'Goals are set in step 1';
      if (!goal) return 'That goal is gone';
      if (!String(p.name ?? '').trim()) return 'The goal needs a name';
      return neighborOnly;
    case 'addPrompt': return st.phase !== 'goals' ? 'Prompts are for step 1' : neighborOnly ?? (String(p.text ?? '').trim() ? null : 'Write the prompt first');
    case 'removePrompt': return st.phase !== 'goals' ? 'Prompts are for step 1' : neighborOnly;
    case 'move':
      if (st.phase !== 'sort') return 'Items move in step 2';
      if (seat === NEIGHBOR) return 'Your community does the sorting. Suggest items to help them';
      return st.items[p.uid] ? null : 'No such item';
    case 'suggest': return st.phase === 'sort' ? neighborOnly : 'Suggestions are for step 2';
    case 'addItem': return st.phase !== 'sort' ? 'Items are added in step 2' : String(p.name ?? '').trim() ? null : 'Name the item';
    case 'link': return ['sort', 'place'].includes(st.phase) && st.items[p.uid] ? null : 'Not now';
    case 'setStorm': return st.phase === 'orient' ? null : 'Storms are set in the orient step';
    case 'setSite': return st.phase === 'orient' ? null : 'The house and entry are placed in the orient step';
    case 'agree':
      if (!['goals', 'sort', 'orient', 'design', 'place'].includes(st.phase)) return 'Nothing to agree on now';
      if (st.phase === 'goals' && !st.goals.length) return 'Choose at least one goal first';
      if (st.phase === 'sort' && !Object.values(st.items).some((i) => i.where === 'entry')) return 'Put at least one thing in the arctic entry first';
      return null;
    case 'agreeAll': return neighborOnly ?? (['goals', 'sort', 'orient', 'design', 'place'].includes(st.phase) ? canPerform(st, { ...a, type: 'agree' }, content) : 'Nothing to agree on now');
    case 'resize': case 'moveOpening': case 'addWindow': case 'removeWindow': case 'putFixture': case 'removeFixture': case 'setInsulated': case 'autoDesign':
      if (st.phase !== 'design') return 'Rooms are designed in step 3';
      if (!st.rooms[seat]) return 'You have no room';
      if (type === 'addWindow' && st.rooms[seat].windows.length >= nb.window.max) return `Up to ${nb.window.max} windows`;
      if (type === 'resize' && p.wall === HOUSE_WALL) return "The house wall stays where it is";
      return null;
    case 'optOutDesign': return st.phase === 'design' ? neighborOnly : 'Not now';
    case 'place': case 'unplace': case 'autoPlace': return st.phase === 'place' ? (st.rooms[seat] ? null : 'You have no room') : 'Things are placed in step 4';
    case 'optOutPlace': return st.phase === 'place' ? neighborOnly : 'Not now';
    case 'toFeedback': return st.phase === 'score' && st.feedbackOn ? (st.solo ? null : neighborOnly) : 'Not now';
    case 'submitFeedback':
      if (!['score', 'feedback'].includes(st.phase) || !st.feedbackOn) return 'The feedback form comes after the score';
      return JSON.stringify(p.answers ?? {}).length > 12000 ? 'That answer is too long' : null;
  }
  return `Unknown action ${type}`;
}

export function apply(state, action, content) {
  const err = canPerform(state, action, content);
  if (err) return { state, error: err };
  const st = structuredClone(state);
  const { seat, payload: p = {} } = action;
  const nb = content.nb;
  const id = (prefix) => `${prefix}${st.nextId++}`;
  const resetAgree = () => { st.agree = {}; };
  const fail = (msg) => ({ state, error: msg });
  const room = st.rooms[seat];
  // In Steps 3 and 4 a change to your own room takes back only your own agreement.
  const touched = () => { delete st.agree[seat]; };
  switch (action.type) {
    case 'setName': st.players[seat] = { name: String(p.name ?? '').slice(0, 40) }; break;
    case 'start': {
      st.solo = !!p.solo;
      st.community = st.solo ? [SOLO_SEAT] : [...new Set(p.community)].filter((s) => s >= 1 && s <= MAX_COMMUNITY).sort();
      st.term = cleanTerm(p.term);
      for (const [s, n] of Object.entries(p.names ?? {})) if (n) st.players[s] = { name: String(n).slice(0, 40) };
      st.steps = p.steps ? STEPS.filter((s) => p.steps.includes(s)) : [...STEPS];
      st.helper = true; // the helper bear and the step guides are always on
      st.gameId = String(p.gameId ?? '').slice(0, 24);
      st.place = String(p.place ?? '').trim().slice(0, 80);
      st.date = String(p.date ?? '').slice(0, 24);
      st.feedbackOn = !!p.feedback;
      // Everything starts where it lives now: outside (yard, shed, truck) or inside the house.
      for (const it of nb.items) for (let k = 0; k < it.count; k++) { const uid = id('i'); st.items[uid] = { uid, id: it.id, where: it.home }; }
      for (const s of seatsInGame(st)) { st.rooms[s] = defaultRoom(nb); st.placed[s] = {}; st.sites[s] = defaultSite(); }
      st.storm = 0;
      goTo(st, content, st.steps[0] ?? 'score');
      break;
    }
    case 'playAgain': { const fresh = initialState(); fresh.players = st.players; fresh.steps = st.steps; fresh.helper = st.helper; fresh.feedbackOn = st.feedbackOn; fresh.place = st.place; fresh.solo = st.solo; fresh.term = st.term; return { state: fresh }; }

    // ----- step 1: goals -----
    case 'pickGoal': {
      const g = listGoal(nb, p.id);
      st.goals.push({ id: g.id, src: g.src, name: g.name, blurb: g.blurb, items: g.items, category: g.category ?? null, kind: kindOf(p.kind, seat), by: seat });
      resetAgree();
      break;
    }
    case 'addGoal':
      st.goals.push({ id: id('g'), src: 'custom', name: p.name.trim().slice(0, 90), blurb: String(p.blurb ?? '').trim().slice(0, 240), items: [], category: null, kind: kindOf(p.kind, seat), by: seat });
      resetAgree();
      break;
    case 'removeGoal': st.goals = st.goals.filter((g) => g.id !== p.id); resetAgree(); break;
    case 'setGoalKind': st.goals.find((g) => g.id === p.id).kind = kindOf(p.kind, seat); resetAgree(); break;
    case 'editGoal': {
      const g = st.goals.find((x) => x.id === p.id);
      g.name = p.name.trim().slice(0, 90); g.blurb = String(p.blurb ?? '').trim().slice(0, 240); g.edited = true;
      resetAgree();
      break;
    }
    case 'addPrompt': st.prompts.push({ id: id('q'), text: p.text.trim().slice(0, 200) }); break;
    case 'removePrompt': st.prompts = st.prompts.filter((q) => q.id !== p.id); break;

    // ----- step 2: sorting -----
    case 'move': {
      const it = st.items[p.uid];
      if (!WHERE.includes(p.to)) return fail('Nowhere to put it');
      if (it.where === p.to) return { state };
      it.where = p.to;
      resetAgree();
      break;
    }
    case 'suggest': if (st.suggested[p.id]) delete st.suggested[p.id]; else st.suggested[p.id] = true; break;
    case 'addItem': {
      const num = (v, d) => { const n = Number(v); return Number.isFinite(n) ? Math.max(0.25, Math.min(8, Math.round(n * 4) / 4)) : d; };
      const size = nb.sizes[p.size] ?? nb.sizes.M;
      const dims = { w: num(p.w, size.w), d: num(p.d, size.d), h: num(p.h, size.h) };
      const store = ['floor', 'shelf', 'wall', 'freezer'].includes(p.store) ? p.store : p.placement ?? 'floor';
      const placements = store === 'wall' ? ['wall', 'floor'] : store === 'shelf' || store === 'freezer' ? ['shelf', 'floor'] : ['floor'];
      const category = nb.categories[p.category] ? p.category : 'household';
      const tags = [];
      if (store === 'freezer' || p.frozen) tags.push('KeepFrozen');
      if (p.wet) tags.push('Wet');
      if (store === 'wall' && category === 'clothing') tags.push('Hook');
      const uid = id('c');
      st.items[uid] = { uid, custom: true, by: seat, name: p.name.trim().slice(0, 40), dims, placements, tags, category, where: WHERE.includes(p.where) ? p.where : 'entry', goal: p.goal ?? null };
      resetAgree();
      break;
    }
    case 'link': st.items[p.uid].goal = p.goal || null; break;

    // ----- orient: the storm is shared; each player turns their own house and places their entry -----
    case 'setStorm': st.storm = ((Math.round(Number(p.deg) || 0) % 360) + 360) % 360; resetAgree(); break;
    case 'setSite': st.sites[seat] = clampSite(p); touched(); break;

    case 'agree': case 'agreeAll': {
      if (action.type === 'agreeAll') for (const s of seatsInGame(st)) st.agree[s] = true;
      else st.agree[seat] = p.on !== false;
      if (allAgree(st)) advance(st, content);
      break;
    }

    // ----- step 3: each player's own room -----
    case 'resize': {
      const res = resizeRoom(room, content, p.wall, p.delta, nb.room);
      if (res.error) return fail(res.error);
      st.rooms[seat] = res.room; touched();
      break;
    }
    case 'moveOpening': {
      const o = [...room.doors, ...room.windows].find((x) => x.id === p.ref);
      if (!o) return fail('No such opening');
      if (o.kind === 'interior' && p.wall !== HOUSE_WALL) return fail('The house door stays in the house wall');
      if (o.kind !== 'interior' && p.wall === HOUSE_WALL) return fail(o.kind === 'exterior' ? "The outside door can't open into the house" : "A window there would look into the house");
      o.wall = p.wall; o.offset = p.offset;
      const bad = validateOpenings(room, nb);
      if (bad) return fail(bad);
      const blocked = room.fixtures.find((f) => !validateFixture(room, content, f, room.fixtures).ok);
      if (blocked) return fail(`The ${content.fixtures[blocked.id].name.toLowerCase()} is in the way`);
      touched();
      break;
    }
    case 'addWindow': {
      if (p.wall === HOUSE_WALL) return fail('A window there would look into the house');
      room.windows.push({ id: id('w'), wall: p.wall, offset: p.offset, width: nb.window.width, sill: nb.window.sill, height: nb.window.height });
      const bad = validateOpenings(room, nb);
      if (bad) return fail(`No room for a window there. ${bad}`);
      touched();
      break;
    }
    case 'removeWindow': room.windows = room.windows.filter((w) => w.id !== p.ref); touched(); break;
    case 'putFixture': {
      if (!content.fixtures[p.id]) return fail('No such fixture');
      const f = { uid: p.uid ?? id('f'), id: p.id, rot: p.rot ?? 2, x: p.x, y: p.y };
      const v = validateFixture(room, content, f, room.fixtures);
      if (!v.ok) return fail(v.msg);
      room.fixtures = [...room.fixtures.filter((x) => x.uid !== f.uid), f];
      touched();
      break;
    }
    case 'removeFixture': room.fixtures = room.fixtures.filter((f) => f.uid !== p.uid); touched(); break;
    case 'setInsulated': room.insulated = !!p.on; touched(); break;
    case 'autoDesign': layOut(st, content, seat); touched(); break;
    case 'optOutDesign':
      for (const s of seatsInGame(st)) if (!st.rooms[s].fixtures.length) layOut(st, content, s);
      goTo(st, content, nextAfter(st, 'design'));
      break;

    // ----- step 4: each player fills their own room -----
    case 'place': {
      if (!st.items[p.uid] || st.items[p.uid].where !== 'entry') return fail('That item isn\'t in the entry');
      const v = validateItem(roomView(st, seat), content, p.uid, p.spot);
      if (!v.ok) return fail(v.msg);
      st.placed[seat][p.uid] = p.spot; touched();
      break;
    }
    case 'unplace': delete st.placed[seat][p.uid]; touched(); break;
    case 'autoPlace': fillRoom(st, content, seat); touched(); break;
    case 'optOutPlace':
      for (const s of seatsInGame(st)) if (!Object.keys(st.placed[s]).length) fillRoom(st, content, s);
      goTo(st, content, 'score');
      break;
    case 'toFeedback': st.phase = 'feedback'; break;
    case 'submitFeedback': st.feedback[seat] = { answers: p.answers ?? {}, at: action.at ?? Date.now() }; break;
  }
  return { state: st };
}

function layOut(st, content, seat) {
  const r = autoLayout(roomView(st, seat), content, content.nb);
  r.fixtures.forEach((f) => { f.uid = `f${st.nextId++}`; });
  st.rooms[seat] = r;
  st.auto[seat] = { ...st.auto[seat], design: true };
}
function fillRoom(st, content, seat) {
  st.placed[seat] = autoPlace(roomView(st, seat), content, content.nb);
  st.auto[seat] = { ...st.auto[seat], place: true };
}

const nextAfter = (st, phase) => { const order = [...st.steps, 'score']; return order[order.indexOf(phase) + 1] ?? 'score'; };

function advance(st, content) { goTo(st, content, nextAfter(st, st.phase)); }

// Move to a phase. Any step the host left out on the way is filled in by the game, so the
// later steps have something to work with.
function goTo(st, content, phase) {
  const nb = content.nb;
  const before = STEPS.slice(0, STEPS.indexOf(phase) < 0 ? STEPS.length : STEPS.indexOf(phase));
  for (const s of before) {
    if (st.steps.includes(s) || st.filled[s]) continue;
    st.filled[s] = true;
    if (s === 'goals' && !st.goals.length) {
      for (const gid of nb.defaultGoals) { const g = listGoal(nb, gid); if (g) st.goals.push({ id: g.id, src: g.src, name: g.name, blurb: g.blurb, items: g.items, category: g.category ?? null, kind: 'neighbor', by: NEIGHBOR }); }
    }
    if (s === 'sort' && !Object.values(st.items).some((i) => i.where === 'entry')) {
      const want = new Set(st.goals.flatMap((g) => g.items));
      for (const it of Object.values(st.items)) if (want.has(it.id)) it.where = 'entry';
    }
    if (s === 'design') for (const seat of seatsInGame(st)) if (!st.rooms[seat].fixtures.length) layOut(st, content, seat);
    if (s === 'place') for (const seat of seatsInGame(st)) if (!Object.keys(st.placed[seat]).length) fillRoom(st, content, seat);
  }
  st.phase = phase;
  st.agree = {};
}

// The levels of a fixture, re-exported for the screens.
export { fixtureDef };
