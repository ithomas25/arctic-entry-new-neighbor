// The moderator's console: the clock, phase controls, winter conditions and scoring.
// Players never see this screen; on one computer it sits behind the Moderator tab.
import { G, dispatch, esc, seatName, wallName, toast } from './ctx.js';
import { net } from './net.js';
import { MOD, timerRemaining } from '../core/state.js';

const POINT_LABELS = {
  goalMet: 'Goal met', priorityMet: 'Priority met', clearPath: 'Clear path', pathPenaltyPerCell: 'Per blocked path square',
  pathPenaltyCap: 'Path penalty cap', doorSwing: 'Each door swing clear', winterPass: 'Winter condition fully met',
  winterFailPerCheck: 'Per missed winter check', wastePath: 'Waste path', missingPiece: 'Per labelled Missing piece',
  missingCap: 'Missing pieces counted, at most', sharedItem: 'Per shared leftover', unusedItem: 'Per unused item',
};

export function render(screen) {
  const st = G.state, c = G.content, s = c.settings;
  const started = st.phase !== 'setup';
  const ms = timerRemaining(st.timer, Date.now());
  const step = st.phase === 'summer' ? `${st.round.step === 'layout' ? 'Layout' : 'Organization'} for ${seatName(st.round.household)}'s porch (round ${st.round.index + 1} of ${st.householdOrder.length})` : { goals: 'Goals and rooms', draft: 'Draft', winter: 'Winter', setup: 'Not started' }[st.phase];
  const phaseButtons = {
    goals: '<button data-act="openMarket">Open the market</button>',
    draft: '<button data-act="endDraft">End the draft for everyone</button>',
    winter: '',
  };
  let phaseCtl = phaseButtons[st.phase] ?? '';
  if (st.phase === 'summer') phaseCtl = st.round.step === 'layout' ? '<button data-act="lockLayout">Lock the layout now</button>' : '<button data-act="endStep">End Organization for this porch</button>';
  const chosen = st.winter?.conditions ?? [];
  const pts = { ...s.points, ...(st.points ?? {}) };
  screen.innerHTML = `<div class="console">
    <div class="panel stack">
      <h2>Moderator</h2>
      ${net.mode === 'online' ? `<p>Game code <span class="mono code-big">${esc(net.code)}</span></p>
        <p class="small">${[0, 1, 2, 3].map((i) => `${wallName(i)}: ${net.seats[i] ? `<b>${esc(st.seats?.[i]?.name ?? 'joined')}</b>` : '<span class="muted">empty</span>'}`).join(' · ')}</p>` : '<p class="hint">One-computer game. Use the seat tabs to play each seat.</p>'}
      <p><b>Now:</b> ${esc(step)}</p>
      <p class="hint">Use the seat tabs above to look at any player's wall. From there you can play Consultant cards on items, as the consultant.</p>
    </div>
    ${started ? `<div class="panel stack">
      <h3>Clock</h3>
      <p class="big-score num">${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}</p>
      <div class="row">
        <button class="small" data-act="addTime" data-arg="-1">−1 min</button>
        <button class="small" data-act="addTime" data-arg="1">+1 min</button>
        <button class="small" data-act="addTime" data-arg="5">+5 min</button>
        <button class="small" data-act="${st.timer?.pausedAt != null ? 'resume' : 'pause'}">${st.timer?.pausedAt != null ? '▶ Resume' : '❚❚ Pause'} for everyone</button>
      </div>
      <h3>Move the game on</h3>
      <div class="row">${phaseCtl || '<span class="hint">Nothing to move on.</span>'}</div>
    </div>
    <div class="panel stack">
      <h3>Winter conditions</h3>
      <label class="row toggle"><input type="checkbox" data-change="modWinter" ${st.winter.enabled ? 'checked' : ''} ${st.phase === 'winter' ? 'disabled' : ''} style="width:22px;height:22px"> Play with winter conditions</label>
      ${st.winter.enabled ? `<p class="hint">${st.winter.chosen ? 'You chose these. Players only see them in Winter.' : chosen.length ? 'Drawn at random when the draft ended. Players only see them in Winter.' : `Pick up to ${s.winter.conditions}, or leave them blank and ${s.winter.conditions} are drawn at random when the draft ends.`}</p>
        <div class="stack">${c.winterList.map((w) => `<label class="row small"><input type="checkbox" data-change="modCondition" data-arg="${w.id}" ${chosen.includes(w.id) ? 'checked' : ''} ${st.phase === 'winter' ? 'disabled' : ''} style="width:20px;height:20px"> <b>${esc(w.name)}</b> <span class="muted">${esc(w.scene)}</span></label>`).join('')}</div>
        ${st.winter.chosen && st.phase !== 'winter' ? '<button class="small ghost" data-act="modRandomWinter">Draw at random instead</button>' : ''}` : ''}
    </div>
    <div class="panel stack">
      <h3>Point padding</h3>
      <p class="hint">Make goals easier or harder to meet if the draft left households short.</p>
      <label class="row">Extra goal points per placed item <input type="number" min="0" max="5" value="${st.padding?.itemBonus ?? 0}" data-change="modPadding" data-arg="itemBonus" style="width:6rem"></label>
      <label class="row">Points goals need (% of the card) <input type="number" min="25" max="200" step="5" value="${st.padding?.targetPct ?? 100}" data-change="modPadding" data-arg="targetPct" style="width:6rem"></label>
    </div>
    <details class="panel"><summary><b>Point values</b> <span class="hint">for scoring at the end</span></summary>
      <div class="cols" style="margin-top:.6rem">${Object.keys(POINT_LABELS).map((k) => `<label>${POINT_LABELS[k]}<input type="number" step="1" value="${pts[k]}" data-change="modPoint" data-arg="${k}"></label>`).join('')}</div>
    </details>
    <div class="panel"><h3>Open questions</h3>${(st.openQuestions ?? []).length ? `<ul>${st.openQuestions.map((q) => `<li>${esc(q.text)} <span class="small muted">(${esc(q.seat === MOD ? 'moderator' : seatName(q.seat))}${q.household != null ? `, ${esc(seatName(q.household))}'s porch` : ''})</span></li>`).join('')}</ul>` : '<p class="muted">None yet.</p>'}</div>`
    : '<div class="panel"><p>Start the game from the setup screen to use these controls.</p></div>'}
  </div>`;
}

export const acts = {
  addTime: (a) => dispatch('addTime', { minutes: Number(a) }, MOD),
  modWinter: (a, el) => dispatch('setWinter', { enabled: el.checked }, MOD),
  modCondition: (a, el) => {
    const cur = new Set(G.state.winter.conditions ?? []);
    if (!G.state.winter.chosen) cur.clear();
    if (el.checked) cur.add(a); else cur.delete(a);
    if (cur.size > G.content.settings.winter.conditions) { el.checked = false; return toast(`Pick up to ${G.content.settings.winter.conditions}`); }
    dispatch('setWinter', { conditions: [...cur] }, MOD);
  },
  modRandomWinter: () => dispatch('setWinter', { conditions: [] }, MOD),
  modPadding: (a, el) => dispatch('setPadding', { [a]: Number(el.value) }, MOD),
  modPoint: (a, el) => dispatch('setPoints', { [a]: Number(el.value) }, MOD),
};

