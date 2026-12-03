// GameState is plain, serializable JSON. Helpers here only read it.
import { itemGoal } from '../rules/priorities.js';

// Seats 0-3 are the four walls; seat 4 is the moderator (designer / host).
export const MOD = 4;

export const initialState = () => ({ phase: 'setup' });

export function roleOf(state, seat) {
  if (seat === MOD) return 'moderator';
  const r = state.round;
  if (!r) return null;
  if (seat === r.household) return 'household';
  if (seat === r.doorkeeper) return 'doorkeeper';
  return 'wall';
}

export const ROLE_NAMES = { household: 'Household', doorkeeper: 'Doorkeeper', wall: 'Wall player', moderator: 'Moderator' };

export const isHousehold = (state, seat) => (state.householdOrder ?? []).includes(seat);

export function startTimer(key, minutes, now) {
  return { key, durationMs: Math.round(minutes * 60000), startedAt: now, pausedAt: null, pausedTotal: 0 };
}

export function timerRemaining(timer, now) {
  if (!timer) return 0;
  const end = timer.pausedAt ?? now;
  return Math.max(0, timer.durationMs - (end - timer.startedAt - timer.pausedTotal));
}

export function draftCost(content, itemId) {
  return content.settings.draft.costs[content.items[itemId].size];
}

// Which households chose the goal an item's kit belongs to (empty for everyday / missing).
export function kitHouseholds(state, content, itemId) {
  const kit = content.items[itemId].kit;
  if (!content.goals[kit]) return [];
  return state.householdOrder.filter((h) => state.households[h].goals.includes(kit));
}

// Goal items belong to one Household; everything else is general and anyone may use it.
export const isGoalItem = (content, rec) => rec.forHousehold != null && itemGoal(content, rec) != null;

export const fixtureCount = (room) => room.fixtures.length;

export const winterIds = (state) => (state.winter?.enabled ? state.winter.conditions ?? [] : []);

// Freight is shipped on one barge: how full it is, out of everyone's freight.
export function bargeFill(state, content) {
  const total = content.settings.draft.freight * 4;
  const left = (state.draft?.freight ?? []).reduce((a, b) => a + b, 0);
  return { used: total - left, total, pct: Math.round(((total - left) / total) * 100) };
}
