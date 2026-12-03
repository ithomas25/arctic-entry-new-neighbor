// Quick demo: fills in goals, rooms and a draft with real actions, so the game starts at Layout.
import { G, dispatch } from './ctx.js';
import { MOD } from '../core/state.js';

const PICKS = [
  'chainsaw', 'boots', 'meat_quarters', 'boot_tray', 'ulu_knives', 'parka', 'tool_rack', 'water_jug',
  'game_bags', 'garbage', 'guest_bench', 'skis', 'parts_bins', 'fuel_can', 'gloves_bin', 'coat_hooks',
  'boots', 'snow_shovel', 'sharing_box', 'meat_saw', 'skates', 'sports_bag',
];

export function runDemo() {
  const st = () => G.state;
  const [a, b] = st().householdOrder;
  const quiet = G.render; G.render = () => {};
  const plan = { [a]: ['hunting', 'community'], [b]: ['work', 'sport'] };
  for (const h of st().householdOrder) for (const g of plan[h] ?? plan[a]) dispatch('toggleGoal', { goalId: g }, h);
  // The second Household puts its exterior door on a side wall.
  const d = structuredClone(st().households[b].design);
  d.doors.exterior = { wall: 1, offset: 12, width: d.doors.exterior.width };
  d.windows = [{ wall: 3, offset: 4, width: 6 }];
  dispatch('setDesign', { design: d }, b);
  dispatch('openMarket', {}, MOD);
  PICKS.forEach((itemId, i) => {
    const kit = G.content.items[itemId].kit;
    const forHousehold = st().householdOrder.find((h) => st().households[h].goals.includes(kit)) ?? null;
    if (st().draft.market[itemId]) dispatch('draftItem', { itemId, forHousehold }, i % 4);
  });
  dispatch('endDraft', {}, MOD);
  G.render = quiet;
  G.ui.seat = st().round?.household ?? 0;
  G.ui.view = G.ui.seat;
}
