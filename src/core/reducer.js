// apply(state, action, content) -> { state, error }. Pure: the input state is never
// mutated, and all time and randomness come from the action and the stored seed.
// Every computer in a multiplayer game runs this same function over the same action log.
import { canPerform } from './permissions.js';
import { MOD, startTimer, kitHouseholds } from './state.js';
import { shuffle, seedFromString } from './rng.js';
import { defaultDesign, rotateDesign } from '../rules/grid.js';
import { isFinalSpot } from '../rules/placement.js';
import { DEFAULT_PADDING } from '../rules/priorities.js';

export function apply(state, action, content) {
  const check = canPerform(state, action, content);
  if (!check.ok) return { state, error: check.reason };
  const next = structuredClone(state);
  reduce(next, action, content);
  return { state: next };
}

const now = (a) => a.at ?? 0;

function reduce(st, a, content) {
  const s = content.settings;
  const p = a.payload ?? {};
  const r = st.round;
  const unagree = () => { if (r) r.agree = [false, false, false, false]; };

  switch (a.type) {
    case 'startGame': {
      st.phase = 'goals';
      st.seats = p.seats;
      st.householdOrder = p.householdOrder;
      st.timers = { ...s.timers, ...(p.timers ?? {}) };
      st.seed = p.seed ?? 'arctic';
      st.rng = seedFromString(st.seed);
      st.nextUid = 1;
      st.winter = { enabled: p.winter ?? s.winter.enabledByDefault, conditions: [], chosen: false };
      st.padding = { ...DEFAULT_PADDING };
      st.points = {};
      st.households = {};
      for (const h of p.householdOrder) {
        st.households[h] = { board: 'M', goals: [], design: defaultDesign(s, 'M'), brief: {}, consultant: [] };
      }
      st.items = {}; st.pool = []; st.outside = []; st.porches = []; st.openQuestions = []; st.borrows = [];
      st.timer = startTimer('draft', st.timers.draft, now(a));
      return;
    }

    // ----- moderator
    case 'addTime':
      if (st.timer) st.timer.durationMs = Math.max(0, st.timer.durationMs + p.minutes * 60000);
      return;
    case 'setWinter':
      if (p.enabled != null) st.winter.enabled = p.enabled;
      if (p.conditions) { st.winter.conditions = p.conditions; st.winter.chosen = p.conditions.length > 0; }
      return;
    case 'setPadding': st.padding = { ...st.padding, ...p }; return;
    case 'setPoints': st.points = { ...st.points, ...p }; return;

    // ----- goals and room
    case 'chooseBoard': {
      const hh = st.households[a.seat];
      if (hh.board !== p.board) { hh.board = p.board; hh.design = defaultDesign(s, p.board); }
      return;
    }
    case 'toggleGoal': {
      const g = st.households[a.seat].goals;
      const i = g.indexOf(p.goalId);
      if (i >= 0) g.splice(i, 1); else g.push(p.goalId);
      return;
    }
    case 'setDesign': st.households[a.seat].design = p.design; return;
    case 'openMarket': {
      const market = {};
      const n = st.householdOrder.length;
      for (const it of content.itemList) {
        let c = 0;
        if (it.kit === 'everyday') c = it.count * n;
        else if (it.kit === 'missing') c = s.draft.missingPerSize;
        else c = it.count * kitHouseholds(st, content, it.id).length;
        if (c > 0) market[it.id] = c;
      }
      st.phase = 'draft';
      st.draft = { freight: [0, 1, 2, 3].map(() => s.draft.freight), done: [false, false, false, false], market, order: [] };
      return;
    }

    // ----- draft
    case 'draftItem': {
      const def = content.items[p.itemId];
      st.draft.market[p.itemId]--;
      st.draft.freight[a.seat] -= s.draft.costs[def.size];
      const uid = `i${st.nextUid++}`;
      const missing = def.kit === 'missing';
      st.items[uid] = {
        uid, itemId: p.itemId, label: missing ? p.label.trim() : undefined, tags: missing ? (p.tags ?? []) : undefined,
        goal: missing ? p.goal ?? null : undefined,
        forHousehold: p.forHousehold ?? null, sourceGoal: def.kit, draftedBy: a.seat, loc: 'pool',
      };
      st.pool.push(uid);
      st.draft.order.push(uid);
      return;
    }
    case 'undraftItem': {
      const it = st.items[p.uid];
      st.pool = st.pool.filter((u) => u !== p.uid);
      st.draft.order = st.draft.order.filter((u) => u !== p.uid);
      st.draft.market[it.itemId] = (st.draft.market[it.itemId] ?? 0) + 1;
      st.draft.freight[a.seat] += s.draft.costs[content.items[it.itemId].size];
      delete st.items[p.uid];
      return;
    }
    case 'doneDraft':
      st.draft.done[a.seat] = true;
      if (st.draft.done.every(Boolean)) finishDraft(st, content, a);
      return;
    case 'rejoinDraft': st.draft.done[a.seat] = false; return;
    case 'endDraft': finishDraft(st, content, a); return;

    // ----- layout
    case 'placeFixture': {
      const rec = { fixtureId: p.fixtureId, rect: p.rect, mount: p.mount, wall: p.mount === 'wall' ? p.wall : -1, rot: p.rot ?? 0 };
      if (p.uid) Object.assign(r.room.fixtures.find((f) => f.uid === p.uid), rec);
      else r.room.fixtures.push({ uid: `f${st.nextUid++}`, ...rec });
      unagree();
      return;
    }
    case 'removeFixture': r.room.fixtures = r.room.fixtures.filter((f) => f.uid !== p.uid); unagree(); return;
    case 'toggleAgree':
      r.agree[a.seat] = !r.agree[a.seat];
      if (r.agree.every(Boolean)) startOrganize(st, a);
      return;
    case 'lockLayout': startOrganize(st, a); return;

    // ----- organization
    case 'placeItem': {
      const it = st.items[p.uid];
      if (it.loc === 'pool') st.pool = st.pool.filter((u) => u !== p.uid);
      if (it.loc === 'outside') st.outside = st.outside.filter((u) => u !== p.uid);
      it.loc = 'room';
      const t = p.target;
      const rec = { mode: t.mode, rect: t.rect, rot: t.rot ?? 0 };
      if (t.mode === 'wall') Object.assign(rec, { wall: t.wall, along: t.along, y: t.y });
      if (t.mode === 'shelf') Object.assign(rec, { host: t.host, level: t.level, along: t.along });
      if (t.mode === 'container') rec.host = t.host;
      r.room.placements[p.uid] = rec;
      return;
    }
    case 'sendOutside': toOutside(st, p.uid); delete r.room.placements[p.uid]; return;
    case 'returnToPool':
      delete r.room.placements[p.uid];
      st.items[p.uid].loc = 'pool';
      st.pool.push(p.uid);
      return;
    case 'askBorrow': {
      const it = st.items[p.uid];
      st.borrows.push({ uid: p.uid, owner: it.forHousehold, to: a.seat, round: r.index, status: 'asked' });
      return;
    }
    case 'lendItem': {
      const it = st.items[p.uid];
      const b = st.borrows.find((x) => x.uid === p.uid && x.status === 'asked');
      if (b) b.status = 'lent';
      else st.borrows.push({ uid: p.uid, owner: a.seat, to: r.household, round: r.index, status: 'lent' });
      it.lentFrom = it.forHousehold;
      it.forHousehold = r.household;
      return;
    }
    case 'declineBorrow': {
      const b = st.borrows.find((x) => x.uid === p.uid && x.status === 'asked');
      b.status = 'kept';
      return;
    }
    case 'playConsultant':
      r.consultantPlays[`${p.cardId}:${p.itemUid}`] = true;
      st.households[r.household].consultant.push({ cardId: p.cardId, itemUid: p.itemUid, round: r.index, seat: a.seat, answer: '', review: false });
      return;
    case 'endStep': endRound(st, content, a); return;

    case 'addOpenQuestion':
      st.openQuestions.push({ seat: a.seat, household: p.household ?? r?.household ?? null, round: r?.index ?? null, text: p.text.trim() });
      return;
    case 'pauseTimer': if (st.timer && st.timer.pausedAt == null) st.timer.pausedAt = now(a); return;
    case 'resumeTimer':
      if (st.timer?.pausedAt != null) { st.timer.pausedTotal += now(a) - st.timer.pausedAt; st.timer.pausedAt = null; }
      return;

    // ----- winter
    case 'addReview':
      st.households[p.household].consultant.push({ cardId: p.cardId, itemUid: null, round: null, seat: a.seat, answer: '', review: true });
      return;
    case 'answerConsultant': st.households[p.household].consultant[p.index].answer = p.answer; return;
    case 'setBrief': st.households[p.household].brief[p.field] = p.text; return;
  }
}

function toOutside(st, uid) {
  const it = st.items[uid];
  it.loc = 'outside';
  const round = st.round?.index ?? 0;
  it.outsideSince = it.outsideSince == null ? round : Math.min(it.outsideSince, round);
  st.outside.push(uid);
}

function finishDraft(st, content, a) {
  if (st.winter.enabled && !st.winter.chosen) {
    const sh = shuffle(content.winterList.map((w) => w.id), st.rng);
    st.rng = sh.state;
    st.winter.conditions = sh.list.slice(0, content.settings.winter.conditions);
  }
  st.phase = 'summer';
  startRound(st, content, 0, a);
}

function startRound(st, content, index, a) {
  const household = st.householdOrder[index];
  const hh = st.households[household];
  // Turn the Household's design so its interior door lands on the Household's own wall.
  const room = rotateDesign(hh.design, household - hh.design.doors.interior.wall);
  st.round = {
    index, household, doorkeeper: room.doors.exterior.wall, step: 'layout',
    agree: [false, false, false, false], consultantPlays: {},
    room: { board: hh.board, W: room.W, D: room.D, doors: room.doors, windows: room.windows, fixtures: [], placements: {} },
  };
  st.timer = startTimer('layout', st.timers.layout, now(a));
}

function startOrganize(st, a) {
  st.round.step = 'organize';
  st.timer = startTimer('organize', st.timers.organize, now(a));
}

function endRound(st, content, a) {
  const r = st.round;
  const kept = {};
  for (const [uid, p] of Object.entries(r.room.placements)) {
    if (isFinalSpot(content, st.items[uid], p)) kept[uid] = p;
    else toOutside(st, uid);
  }
  const items = {};
  const sharedUids = [];
  for (const uid of Object.keys(kept)) {
    const it = st.items[uid];
    if (it.outsideSince != null && it.outsideSince < r.index) sharedUids.push(uid);
    it.loc = 'porch';
    it.porchRound = r.index;
    items[uid] = { uid, itemId: it.itemId, label: it.label, tags: it.tags, goal: it.goal, lentFrom: it.lentFrom };
  }
  for (const b of st.borrows) if (b.status === 'asked') b.status = 'kept';
  st.porches.push({
    round: r.index, household: r.household, board: r.room.board,
    room: { ...structuredClone(r.room), placements: kept }, items, sharedUids,
  });
  if (r.index + 1 < st.householdOrder.length) startRound(st, content, r.index + 1, a);
  else {
    st.phase = 'winter';
    st.round = null;
    st.timer = startTimer('winter', st.timers.winter, now(a));
  }
}

export { MOD };
