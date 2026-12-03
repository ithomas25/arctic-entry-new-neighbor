// Rules text and the short guide that pops up at the start of each phase.
import { G, esc, seatName, wallName, goalSymbol, onDialogDone, isMod } from './ctx.js';
import { describeCheck } from '../rules/checks.js';
import { MOD } from '../core/state.js';

const SKIP_KEY = 'ae-skip-guides';
const readSkip = () => { try { return localStorage.getItem(SKIP_KEY) === '1'; } catch { return false; } };
const writeSkip = (v) => { try { localStorage.setItem(SKIP_KEY, v ? '1' : '0'); } catch { /* per-viewer convenience only */ } };

// ---------- full rules ----------
export function rulesHTML() {
  const s = G.content.settings;
  const costs = Object.entries(s.draft.costs).map(([k, v]) => `${k} ${v}`).join(', ');
  return `
  <h3>At a glance</h3>
  <p>Four players, each on their own computer and each in charge of one wall of a small entry room, plus a moderator (the designer) who runs the game. Households set their goals and design their rooms, everyone drafts supplies onto one shared barge, then the whole table designs each Household's entry together, at the same time. What one porch doesn't use rolls over to the next. Winter can test every porch at the end. You win or lose together.</p>
  <h3>The phases</h3>
  <ol>
    <li><b>Goals and rooms.</b> Each Household picks a board size, its goals, and where its two doors (on different walls) and any windows go. Doors and windows stay put after this.</li>
    <li><b>Draft.</b> Everyone drafts at once, from their own ${s.draft.freight} freight, onto one barge. You can take items back or rejoin after you say you're done.</li>
    <li><b>Summer.</b> One round per Household.
      <ul>
        <li><i>Layout:</i> place fixtures (shelves, hook rails, freezers, tables, benches, racks). When all four seats agree, or the moderator locks it, the layout is set.</li>
        <li><i>Organization:</i> bring in supplies and put them where they're used: on the floor, on shelves, on hooks and walls, overhead, or in a freezer.</li>
        <li><i>End of round:</i> anything not in a final spot goes outside for the next Household. Pool items stay in the pool.</li>
      </ul></li>
    <li><b>Winter.</b> If winter is on, ${s.winter.conditions} hidden conditions test every porch. Helpers ask Consultant questions, and each Household keeps a Porch Brief.</li>
  </ol>
  <h3>Seats and roles (they rotate each round)</h3>
  <table class="score"><tr><td><b>Household</b></td><td>Sits at the wall with the interior door. Their goals are the round's win condition. The only seat that brings in items drafted for their goals. Has the final say.</td></tr>
    <tr><td><b>Doorkeeper</b></td><td>Whoever has the exterior door on their wall. Brings in leftovers from the outside pile and sends floor items outside to make room.</td></tr>
    <tr><td><b>Wall players</b></td><td>The other walls. Only you place shelves and hooks on your wall, and only you stock them.</td></tr>
    <tr><td><b>Everyone</b></td><td>Brings in everyday items and Missing pieces, moves floor items, uses the overhead rail, and (except the Household) plays Consultant cards.</td></tr>
    <tr><td><b>Moderator</b></td><td>Runs the clock and the phases, chooses or randomises the winter conditions, adjusts scoring, and can look at any wall to act as the consultant.</td></tr></table>
  <h3>The five golden rules</h3>
  <ol>
    <li>The Household decides. Only they bring in items for their goals.</li>
    <li>Your wall is yours; the floor is everyone's.</li>
    <li>Kits are suggestions. Draft only what a household uses, and add anything missing with a Missing piece.</li>
    <li>Leftovers are shared. Lend what you don't need yet; what one porch doesn't use goes outside for the next.</li>
    <li>Disagreements are data. Log them as open questions for the Porch Brief.</li>
  </ol>
  <h3>Goals and priority points</h3>
  <p>Each goal needs a number of points to be met. Items earn points once they're in a final spot. <b>Goal points</b> count only for their own goal (a fishing net counts for Fishing). <b>Priority points</b> like Storage or Getting in and out count for any goal. Placing things well together earns <b>bonus points</b>, for example knives within 2 ft of a work surface.</p>
  <h3>Freight</h3>
  <p>Freight is your shipping budget: everything comes in on one barge, and bigger things cost more to ship (${costs}). Each seat has ${s.draft.freight}. Anything still unused at the end counts −1.</p>
  <h3>The room</h3>
  <ul>
    <li>The floor is a ½-ft grid. <b>Cold</b> is the first ${s.zones.coldFt} ft inside the exterior door, <b>Warm-side</b> the last ${s.zones.warmFt} ft before the interior door, <b>Buffer</b> everything else.</li>
    <li>A ${s.path.widthFt} ft <b>clear path</b> joins the doors. Nothing may block a door swing.</li>
    <li>Shelves have a 2′5″ bottom shelf, a 2′ middle shelf, a 1′6″ top shelf, and room on top. Items can't hang over the front of a shelf: turn them to fit. Shelves may cover windows.</li>
    <li>Hooks and hanging items can go above low things like benches and counters, at any height that clears them.</li>
  </ul>
  <h3>Scoring</h3>
  <ul>
    <li><b>Porch Score:</b> +3 per goal met, +1 per priority met, +2 clear path (−1 per blocked square), +1 per clear door swing, +2 per winter condition fully met (−1 per missed check), +2 waste path, +1 per labelled Missing piece (up to 3), minus heat cost (Small −1, Medium −2, Large −4).</li>
    <li><b>Team Score:</b> all Porch Scores, +1 for each leftover used in a later porch, −1 for each item unused at the end, shown out of the most the porches could score.</li>
  </ul>`;
}

// ---------- phase guides ----------
function roleLines(r) {
  const walls = [0, 1, 2, 3].filter((i) => i !== r.household && i !== r.doorkeeper);
  return `<table class="score">
    <tr><td><b>Household</b></td><td>${esc(seatName(r.household))} (${wallName(r.household)} wall, interior door)</td></tr>
    <tr><td><b>Doorkeeper</b></td><td>${esc(seatName(r.doorkeeper))} (${wallName(r.doorkeeper)} wall, exterior door)</td></tr>
    <tr><td><b>Wall players</b></td><td>${walls.map((w) => `${esc(seatName(w))} (${wallName(w)})`).join(' and ')}</td></tr></table>`;
}

function goalsLine(h) {
  const c = G.content, hh = G.state.households[h];
  return hh.goals.map((g) => `${goalSymbol(c.goals[g], 16)} ${esc(c.goals[g].name)}`).join(' &nbsp; ');
}

export function guideFor(key) {
  const st = G.state, c = G.content, s = c.settings;
  const mod = isMod() ? '<p class="notice">You\'re the moderator: use the Moderator tab to run the clock and move the game on.</p>' : '';
  if (key === 'goals') return { title: 'Goals and rooms', body: `${mod}
    <p>Each Household sets up its entry. Helpers: talk with the Households about what they need.</p>
    <ol><li><b>Pick a board size.</b> Bigger holds more goals but costs more heat.</li>
      <li><b>Place your doors and windows.</b> Two doors on different walls, and up to ${s.windows.max} windows. They won't move later.</li>
      <li><b>Choose your goals.</b> Each one shows the points it needs: its own goal points plus priorities like Storage.</li></ol>` };
  if (key === 'draft') return { title: 'The draft', body: `${mod}
    <p>Everyone drafts at once onto <b>one shared barge</b>. Watch it fill up.</p>
    <p><b>Freight</b> is your shipping budget: bigger things cost more to ship. Each seat has ${s.draft.freight}: Small 1, Medium 2, Large 3, Extra-large 5.</p>
    <ul><li>Draft for anyone. Each card shows the points the item earns and whose goals it serves.</li>
      <li>Changed your mind? Take an item back to get its freight back.</li>
      <li>Say you're done when you are. You can rejoin while the draft is open.</li>
      <li>Anything nobody uses by the end counts −1.</li></ul>` };
  if (key.startsWith('layout:')) {
    const r = st.round, b = s.boards[r.room.board];
    return { title: `Round ${r.index + 1} · Layout for ${esc(seatName(r.household))}'s porch`, body: `${mod}
      <p>This round's goals: ${goalsLine(r.household)}</p>
      ${roleLines(r)}
      <ol style="margin-top:.6rem"><li>Drag fixtures from the ribbon at the top onto the plan or your wall's elevation.</li>
        <li>Shelves and hook rails go on your own wall, right into the corners. Floor fixtures go anywhere, but not on the clear path or in a door swing.</li>
        <li>Place at least ${b.minFixtures} fixtures (${b.name} board), then everyone taps <b>I agree</b>. Moving anything un-agrees everyone.</li></ol>
      <p class="hint">The 3D model on the left shows everyone's changes live.</p>` };
  }
  if (key.startsWith('organize:')) {
    const r = st.round;
    return { title: `Round ${r.index + 1} · Organize ${esc(seatName(r.household))}'s porch`, body: `${mod}
      <p>The layout is set. Now put supplies where they're used, all at the same time.</p>
      <ul><li><b>${esc(seatName(r.household))} (Household)</b> brings in the items for their goals from the ribbon.</li>
        <li><b>Anyone</b> brings in everyday items and Missing pieces, and moves floor items.</li>
        <li><b>${esc(seatName(r.doorkeeper))} (Doorkeeper)</b> handles the outside pile.</li>
        <li><b>Wall players</b> drag floor items onto their own wall's shelves and hooks in the elevation.</li>
        <li>Short on something? The Household can ask to borrow another Household's item; they can lend it.</li>
        <li>Helpers can ask Consultant questions about an item. The Household answers.</li></ul>
      <p>Watch the priorities panel: a goal is met when it has all its points. The Household ends the step when ready.</p>` };
  }
  if (key === 'winter') return { title: st.winter.enabled ? 'Winter is here' : 'The end of summer', body: `${mod}
    <ol>${st.winter.enabled ? '<li><b>See how each porch held up</b> to the winter conditions. Click a check to see the items it looked at.</li>' : ''}
      <li><b>Look at each porch's priorities</b> and score.</li>
      <li><b>Consultant review:</b> helpers ask up to ${s.consultantPerPorch} more questions per porch; the Household answers.</li>
      <li><b>Porch Brief:</b> each Household fills in and keeps one page for their next housing project.</li></ol>
    <p class="quote">${esc(s.strings.winterTalk)}</p>` };
  return null;
}

export function currentGuideKey() {
  const st = G.state;
  if (st.phase === 'goals' || st.phase === 'draft' || st.phase === 'winter') return st.phase;
  if (st.phase === 'summer') return `${st.round.step === 'layout' ? 'layout' : 'organize'}:${st.round.index}`;
  return null;
}

// Called after each render: shows a phase's guide the first time that phase starts.
export function maybeGuide() {
  const key = currentGuideKey();
  if (!key) return;
  G.ui.seenGuides ??= new Set();
  if (key === 'layout:0' && G.state.winter?.enabled && !G.ui.seenGuides.has('winterComing')) {
    G.ui.seenGuides.add('winterComing');
    return showWinterComing(() => maybeGuide());
  }
  if (G.ui.seenGuides.has(key)) return;
  G.ui.seenGuides.add(key);
  if (!readSkip()) showGuide(key);
}

export function showGuide(key = currentGuideKey()) {
  const g = key && guideFor(key);
  if (!g) return;
  open(`<h2>${g.title}</h2>${g.body}`);
}

export function showRules() {
  open(`<h2>How to play Arctic Entry</h2><div class="rules">${rulesHTML()}</div>`, false);
}

function open(inner, withSkip = true, onClose) {
  const dlg = document.getElementById('intro');
  dlg.innerHTML = `<form method="dialog" class="stack guide">${inner}
    <div class="row" style="justify-content:space-between">
      ${withSkip ? `<label class="row small muted"><input type="checkbox" id="skip-guides" ${readSkip() ? 'checked' : ''} style="width:20px;height:20px"> Don't show these at each new phase</label>` : '<span></span>'}
      <button class="primary" value="ok" autofocus>Got it</button></div></form>`;
  const box = dlg.querySelector('#skip-guides');
  onDialogDone(dlg, () => {
    if (box) writeSkip(box.checked);
    // Wait until this dialog has finished closing before opening the next one.
    if (onClose) setTimeout(onClose, 0);
  });
  if (!dlg.open) dlg.showModal();
}

// Between the draft and the first Layout: winter is on its way.
function showWinterComing(after) {
  const c = G.content;
  open(`<div class="winter-coming"><div class="snow" aria-hidden="true">${'❄'.repeat(9).split('').map((f, i) => `<span style="--i:${i}">${f}</span>`).join('')}</div>
    <h2>${esc(c.settings.strings.winterComing)}</h2>
    <p>Somewhere ahead, winter will test every porch with ${c.settings.winter.conditions} conditions. Nobody knows which yet${G.ui.seat === MOD ? ' (except you, if you chose them)' : ''}. Build each porch so it can hold up to any of these:</p></div>
    <div class="winter-list">${c.winterList.map((w) => `<div><b>${esc(w.name)}</b> <span class="small muted">${esc(w.scene)}</span>
      <ul class="small">${w.checks.map((ch) => `<li>${esc(describeCheck(ch, c))}</li>`).join('')}</ul></div>`).join('')}</div>
    <p class="hint">This list stays in the "Winter is coming" panel below each porch.</p>`, false, after);
}
