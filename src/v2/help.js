// The New Neighbor: the "?" help. Each step has a short guide for the neighbor and for the
// community, plus a page on reading the drawings used in that step.
const STEPS = {
  goals: {
    title: 'Set goals',
    neighbor: ['Click a <b>suggested</b> or <b>personal</b> goal to add it to <b>Your goals</b>. It moves there and leaves the list.', 'Write your own goal and choose whose it is: a <b>new neighbor</b> goal or a <b>community</b> goal. Each kind has its own colour and icon, and its own field under Your goals.', 'Click any goal under Your goals to <b>edit its wording</b>, so it reflects what your community says.', 'At the bottom of the page, write <b>prompts</b> for your community. They show beside everyone\'s goal box.', 'When the goals are right, press <b>I agree</b> in the bar at the top. The game moves on once everyone agrees.'],
    community: ['Add suggested and personal goals, or write your own. Mark each as a <b>new neighbor</b> goal or a <b>community</b> goal (hosting, sharing, hunting together).', 'Read the new neighbor\'s prompts beside the goal box for ideas.', 'You can switch or remove goals you added. The new neighbor can edit any goal\'s wording.', 'Press <b>I agree</b> in the bar at the top when the goals are right. Any change clears everyone\'s agreement.'],
    drawings: [],
  },
  sort: {
    title: 'Sort what comes in',
    neighbor: ['Your community decides what goes into the arctic entry. You can\'t move things, but you can help.', 'Press items in <b>Suggestions</b> to suggest them. Suggested items turn gold on everyone\'s screen.', 'Anyone can <b>add an item</b>: give it a name, a size, a category, how it\'s kept and where it starts.', 'Press <b>I agree</b> in the bar at the top when the entry holds what you want.'],
    community: ['Drag items between <b>Outside</b> (yard, shed, truck), the <b>Arctic entry</b> and <b>Inside</b> (the house). On a phone, tap an item and then tap where it goes.', 'Things that don\'t belong anywhere go in <b>Not applicable</b>, at the bottom. <b>Add an item</b> sits beside it.', 'Gold items are the new neighbor\'s suggestions. Coloured bars and icons show each item\'s category.', 'Something missing? Press <b>Add an item</b> and fill in its details. You can drag it like any other.', 'Any change clears everyone\'s agreement. When all players agree, the game moves on.'],
    drawings: ['icons'],
  },
  orient: {
    title: 'Orient your arctic entry',
    neighbor: ['Set where your <b>storms</b> come from: pick a direction, or fine-tune it. Everyone shares this, because it\'s your community\'s weather.', 'Turn the <b>house</b> to match yours: drag the coral handle, or use Turn left and Turn right.', 'Drag the <b>entry</b> along the house walls, even to a corner. Watch the wind: the calm, clear area behind a building is its <b>lee</b>. An entry there keeps snow off its door.', 'Press <b>I agree</b> in the bar at the top when your house and entry are set.'],
    community: ['Help set where storms come from: you know the weather here.', 'Each player turns their own house and places their own entry. Try the lee side, and try facing the storm, and watch how the wind changes.', 'In the next step the plan turns so the house is at the bottom, with the wind and compass turned to match.'],
    drawings: ['plan'],
  },
  design: {
    title: 'Design your entry',
    neighbor: ['Everyone designs <b>their own</b> arctic entry for the same things. You do too.', 'Or press <b>Opt out</b>: the game lays out every room nobody has started and moves everyone on.'],
    community: ['Drag shelves, freezers, hooks, benches and tables from the toolbar onto the plan, or tap one and then tap the plan. Wall pieces snap to the nearest wall.', 'Benches, tables and chest freezers fit under hook rails and the coats hanging from them. A <b>floating shelf</b> hangs high on a wall, over counters, benches and hook rails. A <b>boot rack</b> holds boots.', 'Click a piece to select it: <b>R</b> turns it, <b>Delete</b> removes it. Drag it to move it.', 'Drag a <b>coral arrow</b> beside a wall in or out to resize the room. The <b>house wall</b> at the bottom stays put. Drag the outside door or a window to move it.', 'Choose <b>Insulated</b> to make the entry warm like the house, or leave it cold like outside.', 'Beside the axon, the <b>projected volume score</b> shows how each change moves your score.', 'The <b>wind</b> and the <b>compass</b> from the orient step are shown on the plan. Put the outside door where the wind is calm: a door facing into the storm costs 3 points at the end, and a side-on door costs 1.', 'The green band is the passage from the outside door (top) to the house door (bottom). Keep it open.', 'Press <b>I agree</b> in the bar at the top when your room is ready. The game moves on when everyone is ready.'],
    drawings: ['plan', 'axon'],
  },
  place: {
    title: 'Place everything',
    neighbor: ['Fill your own room, or press <b>Opt out</b>: the game fills every room nobody has started and goes to the score.'],
    community: ['Each player fills <b>the room they designed</b>.', 'Pick a wall (N, E, S or W, or click a wall on the plan). The box turns and that wall unfolds flat above the plan as an <b>elevation</b>.', 'Drag items from the toolbar onto the <b>plan</b> or the <b>elevation</b>, or tap an item and then tap where it goes.', 'Coats, rain gear and waders hang on the <b>hook rail</b>, at its height. They can overlap each other and hang over a bench. Wet things can hang on the <b>drying rack</b>, boots go on the <b>boot rack</b>, and frozen food goes in the <b>freezer</b> until it\'s full.', 'Click a placed item to select it. <b>R</b> turns it, <b>Delete</b> takes it back to the toolbar.', 'Anything left in the toolbar counts against your score. <b>Place everything for me</b> fills your room automatically.'],
    drawings: ['plan', 'elevation', 'unfold', 'axon'],
  },
  score: {
    title: 'Score',
    neighbor: ['Every player\'s room gets its own score. Compare them, and pick a row to see that room.'],
    community: ['The <b>volume score</b> is the empty storage space left in your room, plus the volume of anything that didn\'t fit. Closer to zero is better.', 'Shelves, freezers and other fixtures count as used space, empty or full. Rooms that are too big leave a lot of empty space; rooms that are too small leave things in the toolbar.'],
    drawings: ['axon'],
  },
};

const DRAWINGS = {
  plan: {
    title: 'Plan',
    art: `<svg viewBox="0 0 160 110" fill="none" stroke="currentColor" stroke-width="1.2"><rect x="20" y="10" width="120" height="90" stroke-width="4"/><rect x="24" y="14" width="40" height="14" fill="currentColor" fill-opacity=".08"/><path d="M90 100v-26a26 26 0 0 1 26 26" stroke-dasharray="3 2"/><path d="M140 40v30" stroke="var(--paper)" stroke-width="6"/><path d="M137 40v30M143 40v30" stroke-width="1"/><text x="30" y="24" font-size="8" fill="currentColor" stroke="none">SHELF</text></svg>`,
    text: 'A plan is the room seen from straight above, as if the roof were lifted off and the walls cut at about 4 feet. Thick lines are walls. Gaps with an arc are doors (the arc shows where the door swings). Thin double lines are windows. Everything is drawn at true scale: each light grid square is 6 inches, each darker line 1 foot. Here the light blue around the plan is the cold outside and the pink strip below is the warm house. An insulated entry is drawn pink like the house; an uninsulated one stays blue.',
    use: 'Use it to arrange things on the floor and keep the path between the doors clear.',
  },
  elevation: {
    title: 'Elevation',
    art: `<svg viewBox="0 0 160 110" fill="none" stroke="currentColor" stroke-width="1.2"><rect x="10" y="10" width="140" height="90"/><path d="M4 100h152" stroke-width="3"/><rect x="20" y="40" width="40" height="60"/><path d="M20 60h40M20 80h40"/><rect x="100" y="30" width="30" height="70" fill="currentColor" fill-opacity=".06"/><rect x="74" y="34" width="16" height="16"/><text x="152" y="70" font-size="7" fill="currentColor" stroke="none" text-anchor="end">4′</text></svg>`,
    text: 'An elevation is one wall seen straight on, from inside the room. It shows heights: how tall a shelf is, where each shelf level sits, how high a coat hangs, and where doors and windows are. The heavy bottom line is the floor; marks at the left give the height in feet.',
    use: 'Use it to put things on shelves at the right level and to hang things on the wall.',
  },
  unfold: {
    title: 'Unfolded box',
    art: `<svg viewBox="0 0 160 110" fill="none" stroke="currentColor" stroke-width="1.2"><rect x="50" y="50" width="60" height="50" stroke-width="3"/><path d="M50 50 64 14h32l14 36" stroke-dasharray="3 2"/><rect x="50" y="8" width="60" height="42" fill="currentColor" fill-opacity=".06"/><path d="M118 40c8 4 10 10 8 18" /><path d="m123 56 3 3 3-4"/></svg>`,
    text: 'Architects often draw a room as a box folded flat: the plan in the middle, with each wall\'s elevation laid out flat along the edge it stands on. Here, picking a wall turns the box so that wall is at the top, then folds it down flat so you see it straight on, right above the plan.',
    use: 'Something drawn on the plan near that wall lines up with the same thing in the elevation above it.',
  },
  axon: {
    title: 'Axonometric',
    art: `<svg viewBox="0 0 160 110" fill="none" stroke="currentColor" stroke-width="1.2"><path d="M30 60 80 35l50 25-50 25z"/><path d="M30 60V30l50-25v30M130 60V30L80 5"/><path d="M92 42l16 8v-22l-16-8z" fill="currentColor" fill-opacity=".08"/><path d="M50 62l14 7 14-7-14-7z" stroke-dasharray="3 2"/></svg>`,
    text: 'An axonometric (axon) shows the room in 3D at once: plan and height together, with parallel lines kept parallel, so sizes stay true in every direction. Ours turns slowly so you can see every wall. In Step 4 it swings to face the wall you\'re working on.',
    use: 'Use it to check how the whole room fits together and whether it feels crowded.',
  },
  icons: {
    title: 'Item drawings',
    art: `<svg viewBox="0 0 160 110" fill="none" stroke="currentColor" stroke-width="1.2"><rect x="20" y="20" width="40" height="70" stroke-dasharray="3 2"/><path d="M28 28q12 6 24 0l8 6-3 20-4-1v30H27V53l-4 1-3-20z"/><rect x="20" y="86" width="40" height="4" fill="#8DB4E2" stroke="none"/><rect x="90" y="54" width="44" height="36" stroke-dasharray="3 2"/><path d="M95 62h34l-3 26H98z"/><rect x="90" y="86" width="44" height="4" fill="#F0B87A" stroke="none"/></svg>`,
    text: 'Each item is drawn from the front at its true proportions inside a dashed box: the space it takes up. The coloured bar along the bottom and the small icon give its category. The numbers are its width × depth × height in feet.',
    use: 'Use the sizes to judge how much room something will need.',
  },
};

// Show the step guide (and, with `drawings`, the drawings page) in the intro dialog.
export function showHelp(step, role, { tab = 'step' } = {}) {
  const s = STEPS[step];
  if (!s) return;
  const dlg = document.getElementById('intro');
  const title = s.title;
  const draws = [...new Set([...(s.drawings ?? []), ...(tab === 'drawings' ? Object.keys(DRAWINGS) : [])])];
  const stepHTML = `<h2>${title}</h2>
    <h3>${role === 'neighbor' ? 'You are the new neighbor' : 'You are in the community'}</h3>
    <ul>${(role === 'neighbor' ? s.neighbor : s.community).map((t) => `<li>${t}</li>`).join('')}</ul>
    <details><summary class="small">What the ${role === 'neighbor' ? 'community does' : 'neighbor does'}</summary><ul class="small">${(role === 'neighbor' ? s.community : s.neighbor).map((t) => `<li>${t}</li>`).join('')}</ul></details>`;
  const drawHTML = (tab === 'drawings' ? Object.keys(DRAWINGS) : draws).map((k) => drawing(k)).join('');
  dlg.innerHTML = `<form method="dialog" class="stack guide nb-help">
    <div class="seg" role="tablist"><button type="button" class="${tab === 'step' ? 'on' : ''}" data-help-tab="step">This step</button><button type="button" class="${tab === 'drawings' ? 'on' : ''}" data-help-tab="drawings">Reading the drawings</button></div>
    ${tab === 'step' ? stepHTML + (draws.length ? `<h3 style="margin-top:1rem">Drawings in this step</h3>${draws.map((k) => drawing(k)).join('')}` : '') : `<h2>Reading the drawings</h2><p class="hint">Architects use a few kinds of drawing, each showing the room a different way. This game uses all of them.</p>${drawHTML}`}
    <div class="row"><button class="primary" value="ok">Got it</button></div>
  </form>`;
  dlg.querySelectorAll('[data-help-tab]').forEach((b) => b.addEventListener('click', () => showHelp(step, role, { tab: b.dataset.helpTab })));
  if (!dlg.open) dlg.showModal();
}

function drawing(k) {
  const d = DRAWINGS[k];
  return `<div class="drawing-help"><div class="art">${d.art}</div><div><b>${d.title}</b><p class="small">${d.text}</p><p class="small"><i>${d.use}</i></p></div></div>`;
}

// Show each step's guide once per game, when that step begins (a new group on the same
// device sees them again).
export function maybeHelp(step, role, game = '') {
  const k = `nb-seen-${game}-${step}-${role}`;
  try { if (sessionStorage.getItem(k)) return; sessionStorage.setItem(k, '1'); } catch { /* show it anyway */ }
  setTimeout(() => showHelp(step, role), 50);
}

export function rulesHTML() {
  return `<ol class="nb-rules">
    <li><b>Set goals.</b> Everyone adds goals from a suggested list and a list of personal goals, or writes their own, marking each as a new neighbor goal or a community goal. The new neighbor edits the wording and writes prompts to get the community thinking. Everyone agrees to move on.</li>
    <li><b>Sort.</b> Everything the neighbor owns starts outside (yard, shed, truck) or inside the house. The community drags what belongs into the arctic entry, and what doesn't apply into Not applicable. The neighbor suggests items, and anyone can add one. Everyone agrees to move on.</li>
    <li><b>Orient your arctic entry.</b> Set where storms come from, turn the house, and slide the entry along its walls. Moving wind shows the calm lee behind buildings, the best place for a door.</li>
    <li><b>Design your entry.</b> Every player designs their own entry: resize it by dragging its walls (the house wall stays put), move the outside door and windows, insulate it or not, and add shelves, freezers, hooks, benches and tables.</li>
    <li><b>Place everything.</b> Each player picks a wall to unfold it beside the plan, then drags items onto the floor, the shelves and the hooks of their own room.</li>
    <li><b>Score.</b> Each room is scored. Volume score = | storage space − space used | + volume of what didn't fit. Space used is every fixture (full or empty) plus anything standing or hanging outside a fixture. Storage space is the room less the passage between the doors and the door swings. Closer to zero is better. Each goal fully placed earns 3 points; efficiency earns up to 10. An outside door facing into the storm costs 3 points, and a side-on one costs 1.</li>
  </ol>
  <p class="hint">Before the game starts, you choose which steps to play. The game fills in any step that's left out.</p>`;
}

// The small "?" on the drawing: what this view is and how to use it.
export function viewHelp(kind) {
  const dlg = document.getElementById('intro');
  const plan = DRAWINGS.plan, elev = DRAWINGS.elevation, unfold = DRAWINGS.unfold;
  const body = kind === 'plan'
    ? `<h2>This is a plan</h2>
      <div class="drawing-help"><div class="art">${plan.art}</div><div><p>You're looking straight down into your arctic entry, as if the roof were lifted off. The <b>top</b> is the outside door, the <b>bottom</b> is the house door, and the pink strip is the warm house.</p></div></div>
      <h3>What you can do here</h3>
      <ul><li><b>Resize the room:</b> drag a coral arrow beside a wall in or out. The house wall at the bottom stays put.</li><li><b>Wind and compass:</b> the moving blue lines show the storm wind from the orient step, and the compass shows north. Put the outside door where the air is calm.</li>
        <li><b>Move doors and windows:</b> drag one (they have a dashed teal outline). Add a window with <b>+ Window</b>.</li>
        <li><b>Add furniture:</b> drag shelves, hooks, freezers, benches and racks from the toolbar onto the plan, or tap one and then tap the plan.</li>
        <li><b>Change a piece:</b> click it, then <b>R</b> turns it and <b>Delete</b> removes it.</li>
        <li><b>Keep the green path clear:</b> it's the way from one door to the other.</li></ul>`
    : `<h2>A plan with a wall folded out</h2>
      <div class="drawing-help"><div class="art">${unfold.art}</div><div><p>The <b>bottom</b> drawing is the <b>plan</b>: your room seen from above. The <b>top</b> drawing is an <b>elevation</b>: the wall you picked, seen straight on from inside the room, as if it were folded down flat.</p></div></div>
      <div class="drawing-help"><div class="art">${elev.art}</div><div><p>Things near that wall on the plan line up with the same things on the elevation above. The elevation shows heights: shelves, hooks and how high things hang.</p></div></div>
      <h3>What you can do here</h3>
      <ul><li><b>Pick a wall</b> with the N, E, S, W buttons (or click a wall on the plan) to fold it out.</li>
        <li><b>Drag things from the toolbar</b> onto the plan (the floor, a freezer, a rack) or onto the elevation (a shelf, the hooks). Or tap a thing, then tap where it goes.</li>
        <li>Coats hang on hooks, wet gear on the drying rack, boots on the boot rack, frozen food in the freezer until it's full.</li>
        <li><b>Move</b> something by dragging it again; drag it back to the toolbar to take it out.</li></ul>`;
  dlg.innerHTML = `<form method="dialog" class="stack guide nb-help">${body}<div class="row"><button class="primary" value="ok">Got it</button></div></form>`;
  if (!dlg.open) dlg.showModal();
}

// The "?" on the site drawing in the orient step.
export function siteHelp() {
  const dlg = document.getElementById('intro');
  dlg.innerHTML = `<form method="dialog" class="stack guide nb-help"><h2>This is a site plan</h2>
    <p>You're looking down on the house and its arctic entry from high above, with north at the top. The pink rectangle is the house; the white square is the entry.</p>
    <ul><li>The moving <b>blue lines</b> are the storm wind, like on a weather map, blowing from the direction you chose. The <b>compass</b> in the corner shows it too.</li>
      <li>Wind piles up against the side it hits and slides around the corners. Behind the house there's a <b>calm, clear area</b>: the lee. Snow doesn't drift against a door there.</li>
      <li><b>Turn the house</b> by dragging the coral handle at its corner. <b>Move the entry</b> by dragging it along the house walls, even to a corner.</li></ul>
    <div class="row"><button class="primary" value="ok">Got it</button></div></form>`;
  if (!dlg.open) dlg.showModal();
}
