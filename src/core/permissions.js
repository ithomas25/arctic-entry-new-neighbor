// canPerform(state, action, content) -> { ok, reason }. Enforces every role rule.
// The UI calls the same function to grey out what a seat can't do.
import { MOD, roleOf, isHousehold, draftCost, kitHouseholds, fixtureCount, isGoalItem } from './state.js';
import { validateFixture, validateItem, itemName } from '../rules/placement.js';
import { validateDesign } from '../rules/grid.js';

const yes = { ok: true };
const no = (reason) => ({ ok: false, reason });

export function canPerform(state, action, content) {
  const { type, seat, payload = {} } = action;
  const s = content.settings;
  const r = state.round;
  const role = roleOf(state, seat);
  const isMod = seat === MOD;
  const inPhase = (p) => state.phase === p;
  const layout = () => inPhase('summer') && r.step === 'layout';
  const organize = () => inPhase('summer') && r.step === 'organize';
  const name = (i) => state.seats?.[i]?.name ?? `Seat ${i + 1}`;
  const modOnly = () => (isMod ? yes : no('Only the moderator can do that'));

  switch (type) {
    case 'startGame': {
      if (!inPhase('setup')) return no('The game has already started');
      const n = payload.householdOrder?.length ?? 0;
      if (n < 2 || n > 4) return no('Choose 2 to 4 community players to take Household rounds');
      return yes;
    }

    // ----- moderator controls (any phase after setup)
    case 'addTime': case 'setWinter': case 'setPadding': case 'setPoints':
      if (inPhase('setup')) return no('Start the game first');
      if (type === 'setWinter' && inPhase('winter')) return no('Winter has already come');
      if (type === 'setWinter' && payload.conditions && payload.conditions.length > s.winter.conditions) return no(`Pick up to ${s.winter.conditions} conditions`);
      return modOnly();

    // ----- set goals and room
    case 'chooseBoard': case 'toggleGoal': case 'setDesign': {
      if (!inPhase('goals')) return no('Goals and rooms are set at the start');
      if (!isHousehold(state, seat)) return no('Only Households set goals');
      const hh = state.households[seat];
      const max = s.boards[payload.board ?? hh.board].maxGoals;
      if (type === 'chooseBoard' && hh.goals.length > max) return no(`Remove a goal first: ${s.boards[payload.board].name} holds ${max}`);
      if (type === 'toggleGoal') {
        const g = content.goals[payload.goalId];
        if (!g) return no('Unknown goal');
        if (!hh.goals.includes(g.id) && hh.goals.length >= max) return no(`A ${s.boards[hh.board].name} board holds ${max} goals`);
      }
      if (type === 'setDesign') {
        const d = payload.design;
        const b = s.boards[hh.board];
        if (d.W * s.units.cellFt !== b.wFt || d.D * s.units.cellFt !== b.dFt) return no('That room is for a different board size');
        return validateDesign(d, s);
      }
      return yes;
    }
    case 'openMarket': {
      if (!inPhase('goals')) return no('The market is already open');
      for (const h of state.householdOrder) if (!state.households[h].goals.length) return no(`${name(h)} needs at least one goal`);
      return yes;
    }

    // ----- draft (simultaneous: everyone drafts from their own freight)
    case 'draftItem': {
      if (!inPhase('draft')) return no('The draft is closed');
      if (isMod) return no('The moderator has no freight');
      if (state.draft.done[seat]) return no("You said you're done. Rejoin to draft more");
      if (!(state.draft.market[payload.itemId] > 0)) return no('None left in the market');
      const cost = draftCost(content, payload.itemId);
      if (state.draft.freight[seat] < cost) return no(`Costs ${cost} freight; you have ${state.draft.freight[seat]}`);
      const cands = kitHouseholds(state, content, payload.itemId);
      if (cands.length && !cands.includes(payload.forHousehold)) return no('Choose which Household this is for');
      if (content.items[payload.itemId].kit === 'missing') {
        if (!payload.label?.trim()) return no('Write a label for the Missing piece');
        if (payload.goal && !(payload.forHousehold != null && state.households[payload.forHousehold]?.goals.includes(payload.goal))) return no('That goal belongs to another Household');
      }
      return yes;
    }
    case 'undraftItem': {
      if (!inPhase('draft')) return no('The draft is closed');
      const it = state.items[payload.uid];
      if (!it || it.loc !== 'pool') return no('That item is not in the pool');
      if (it.draftedBy !== seat) return no(`Only ${name(it.draftedBy)}, who drafted it, can take it back`);
      return yes;
    }
    case 'doneDraft':
      if (!inPhase('draft') || isMod) return no('The draft is closed');
      return state.draft.done[seat] ? no("You're already done") : yes;
    case 'rejoinDraft':
      if (!inPhase('draft')) return no('The draft is closed');
      return state.draft.done[seat] ? yes : no("You're still drafting");
    case 'endDraft':
      if (!inPhase('draft')) return no('The draft is closed');
      return modOnly();

    // ----- layout
    case 'placeFixture': {
      if (!layout()) return no('Fixtures are placed during Layout');
      if (isMod) return no('Players place the fixtures');
      if (payload.uid) {
        const old = r.room.fixtures.find((f) => f.uid === payload.uid);
        if (!old) return no('No such fixture');
        if (old.mount === 'wall' && old.wall !== seat) return no(`That's on ${name(old.wall)}'s wall`);
      }
      if (payload.mount === 'wall' && payload.wall !== seat) return no(`Only ${name(payload.wall)} places things on that wall`);
      return validateFixture(r.room, content, payload, payload.uid);
    }
    case 'removeFixture': {
      if (!layout()) return no('Fixtures are placed during Layout');
      const f = r.room.fixtures.find((x) => x.uid === payload.uid);
      if (!f) return no('No such fixture');
      if (f.mount === 'wall' && f.wall !== seat) return no(`That's on ${name(f.wall)}'s wall`);
      return yes;
    }
    case 'toggleAgree': {
      if (!layout()) return no('Agree is for the Layout step');
      if (isMod) return no('Each player agrees for themselves. The moderator can lock the layout instead');
      const min = s.boards[r.room.board].minFixtures;
      if (!r.agree[seat] && fixtureCount(r.room) < min) return no(`Place at least ${min} fixtures first (${fixtureCount(r.room)} so far)`);
      return yes;
    }
    case 'lockLayout':
      if (!layout()) return no('Nothing to lock');
      return modOnly();

    // ----- organization
    case 'placeItem': {
      if (!organize()) return no('Items are placed during Organization');
      if (isMod) return no('Players place the items');
      const it = state.items[payload.uid];
      if (!it) return no('No such item');
      const t = payload.target;
      if (it.loc === 'pool') {
        if (isGoalItem(content, it)) {
          if (it.forHousehold !== r.household) return no(`That's ${name(it.forHousehold)}'s, for their porch. Ask to borrow it`);
          if (role !== 'household') return no(`Only ${name(r.household)} brings in items for their goals`);
        }
      } else if (it.loc === 'outside') {
        if (role !== 'doorkeeper') return no('Only the Doorkeeper brings items in from outside');
      } else if (it.loc === 'room') {
        const owner = ownerOf(r.room, r.room.placements[payload.uid]);
        if (owner >= 0 && owner !== seat) return no(`It's on ${name(owner)}'s wall`);
      } else return no('That item is already in an earlier porch');
      const owner = ownerOf(r.room, t);
      if (owner >= 0 && owner !== seat) return no(`Only ${name(owner)} places things on that wall`);
      return validateItem(r.room, content, state.items, payload.uid, t);
    }
    case 'sendOutside': {
      if (!organize()) return no('Items move during Organization');
      if (role !== 'doorkeeper') return no('Only the Doorkeeper sends items outside');
      const p = r.room.placements[payload.uid];
      if (!p || p.mode !== 'floor') return no('Only floor items can go outside');
      return yes;
    }
    case 'returnToPool': {
      if (!organize()) return no('Items move during Organization');
      const p = r.room.placements[payload.uid];
      if (!p) return no('That item is not in the room');
      const owner = ownerOf(r.room, p);
      if (owner >= 0 && owner !== seat) return no(`It's on ${name(owner)}'s wall`);
      return yes;
    }
    case 'askBorrow': {
      if (!organize()) return no('Borrowing happens during Organization');
      if (role !== 'household') return no(`Only ${name(r.household)} asks to borrow for their porch`);
      const it = state.items[payload.uid];
      if (!it || it.loc !== 'pool' || it.forHousehold == null || it.forHousehold === seat) return no("That item isn't someone else's");
      if ((state.borrows ?? []).some((b) => b.uid === payload.uid && b.status === 'asked')) return no('Already asked');
      return yes;
    }
    case 'lendItem': case 'declineBorrow': {
      if (!organize()) return no('Lending happens during Organization');
      const it = state.items[payload.uid];
      if (!it || it.loc !== 'pool') return no('That item is not in the pool');
      if (it.forHousehold !== seat) return no(`Only ${name(it.forHousehold)} can lend ${itemName(content, it)}`);
      if (type === 'declineBorrow' && !(state.borrows ?? []).some((b) => b.uid === payload.uid && b.status === 'asked')) return no('Nobody asked for it');
      return yes;
    }
    case 'playConsultant': {
      if (!organize()) return no('Consultant cards are played during Organization');
      if (role === 'household') return no("The Household answers Consultant cards; they don't play them");
      if (!r.room.placements[payload.itemUid]) return no('Play it on an item in the room');
      if (r.consultantPlays[`${payload.cardId}:${payload.itemUid}`]) return no('This card was already played on that item this round');
      return yes;
    }
    case 'endStep':
      if (!organize()) return no('Nothing to end yet');
      return role === 'household' || isMod ? yes : no('Only the Household or the moderator ends the step');

    case 'addOpenQuestion':
      if (inPhase('setup')) return no('Start the game first');
      return payload.text?.trim() ? yes : no('Write the question first');
    case 'pauseTimer': case 'resumeTimer':
      return isHousehold(state, seat) || isMod ? yes : no('The moderator or a Household can pause');

    // ----- winter
    case 'addReview': {
      if (!inPhase('winter')) return no('Consultant review happens in Winter');
      if (seat === payload.household) return no('The Household answers; another seat asks');
      const n = state.households[payload.household].consultant.filter((c) => c.review).length;
      if (n >= s.consultantPerPorch) return no(`Up to ${s.consultantPerPorch} review questions per porch`);
      return yes;
    }
    case 'answerConsultant': case 'setBrief':
      if (seat !== payload.household) return no('Only that Household writes this');
      return yes;
    default:
      return no(`Unknown action ${type}`);
  }
}

// Which seat owns the spot a placement sits in, or -1 if it's shared (floor, overhead, floor fixtures).
export function ownerOf(room, p) {
  if (!p) return -1;
  if (p.mode === 'wall') return p.wall;
  if (p.mode === 'shelf' || p.mode === 'container') {
    const host = room.fixtures.find((f) => f.uid === p.host);
    return host && host.mount === 'wall' ? host.wall : -1;
  }
  return -1;
}
