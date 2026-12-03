// Phase 3: Winter. Test every porch (when winter is on), review, score, write Briefs.
import { G, dispatch, can, toast, esc, seatName, goalSymbol, framed } from './ctx.js';
import { RoomView } from '../render/scene.js';
import { scorePorch, teamScore, porchMax } from '../rules/scoring.js';
import { describeCheck } from '../rules/checks.js';
import { itemName } from '../rules/placement.js';
import { winterIds, MOD } from '../core/state.js';

let view = null, viewEl = null;

export function teardown() { if (view) { view.dispose(); view = null; viewEl = null; } }

function porchScores() {
  const st = G.state, c = G.content;
  return st.porches.map((p) => {
    const ctx = { content: c, allItems: st.items, household: st.households[p.household], winterIds: winterIds(st), padding: st.padding, points: st.points };
    return { ...scorePorch(p, ctx), max: porchMax(p, ctx) };
  });
}

export function render(screen) {
  const st = G.state, c = G.content, ui = G.ui;
  const scores = porchScores();
  const shared = st.porches.reduce((t, p) => t + p.sharedUids.length, 0);
  const unused = st.pool.length + st.outside.length;
  const team = teamScore(scores.map((s) => s.total), shared, unused, c, st.points);
  const k = Math.min(ui.winterPorch, st.porches.length - 1);
  const porch = st.porches[k], sc = scores[k], hh = st.households[porch.household];
  const seat = ui.seat;
  const winterOn = st.winter.enabled && winterIds(st).length > 0;

  const highlights = {};
  const focus = ui.highlightCheck;
  if (focus?.startsWith('pri:')) {
    const id = focus.slice(4);
    const x = [...sc.priorities.goals, ...sc.priorities.generic].find((y) => y.id === id);
    for (const s of x?.sources ?? []) for (const u of s.uids) highlights[u] = 'pass';
  } else {
    sc.winter.forEach((w, wi) => w.results.forEach((r, ri) => {
      if (focus && focus !== `${wi}:${ri}`) return;
      for (const id of r.itemIds) if (highlights[id] !== 'fail') highlights[id] = r.pass ? 'pass' : 'fail';
    }));
  }

  const teamMax = scores.reduce((t, s) => t + s.max, 0);
  const pct = Math.max(0, Math.min(100, Math.round((team.total / Math.max(1, teamMax)) * 100)));
  const pri = sc.priorities;
  const priRow = (x, label, color) => `<li data-act="focusCheck" data-arg="pri:${x.id}" class="${focus === `pri:${x.id}` ? 'on' : ''}"><span class="mark ${x.met ? 'pass' : 'fail'}">${x.met ? '✓' : '·'}</span>
    <span><span class="pri-row tight"><span>${label}</span><span class="num">${x.earned}/${x.target}</span><span class="meter"><span style="width:${Math.min(100, (x.earned / Math.max(1, x.target)) * 100)}%;${color ? `background:${color}` : ''}"></span></span></span>
    <span class="small muted">${x.sources.map((s) => `${esc(s.label)} +${s.pts}`).join(' · ') || 'Nothing placed for this yet'}</span></span></li>`;

  screen.innerHTML = `
    <div class="panel stack" style="margin-bottom:1rem">
      <div class="row" style="align-items:flex-end;gap:1.2rem">
        <div><span class="muted small">Team Score</span><div><span class="big-score num">${team.total}</span> <span class="muted">of ${teamMax} possible</span></div></div>
        <div style="flex:1;min-width:220px" class="stack">
          <div class="meter" role="img" aria-label="${team.total} of ${teamMax} possible"><span style="width:${pct}%"></span></div>
          <div class="small muted">Porches <span class="num">${team.porches}</span> of ${teamMax} · Shared <span class="num">+${shared}</span> (leftovers used in a later porch, a bonus) · Unused <span class="num">${team.unused}</span> (${unused} item${unused === 1 ? '' : 's'} still in the pool or outside)</div>
        </div>
      </div>
      <p class="small" style="margin:0">"Possible" is what the porches could score: every goal and priority met, clear paths and doors${winterOn ? ', every winter condition met' : ''}. <i>${esc(c.settings.strings.winterTalk)}</i></p>
      <div class="row"><button data-act="playAgain" data-arg="same">Play again with the same players</button><button class="ghost" data-act="playAgain" data-arg="new">Start a new game</button></div>
    </div>
    ${winterOn ? `<h2>Winter is here</h2>
    <p class="hint" style="max-width:70ch">These conditions stayed hidden all summer. The same ${winterIds(st).length} test every porch, so nobody could design for a known winter.</p>
    <div class="cols" style="margin-bottom:1rem">${winterIds(st).map((id) => { const w = c.winter[id]; return `<div class="winter-card"><h3>${esc(w.name)}</h3><p class="scene">${esc(w.scene)}</p><ul class="small" style="padding-left:1rem;margin:.3rem 0">${w.checks.map((ch) => `<li>${esc(describeCheck(ch, c))}</li>`).join('')}</ul><p class="small">+2 if every check is met, −1 for each one missed.</p><p class="small">Ask the table: "${esc(w.ask)}"</p></div>`; }).join('')}</div>`
    : '<p class="hint">This game was played without winter conditions.</p>'}
    <div class="row" role="tablist" style="margin-bottom:.6rem">${st.porches.map((p, i) => `<button role="tab" class="${i === k ? 'on' : ''}" aria-selected="${i === k}" data-act="winterPorch" data-arg="${i}">${esc(seatName(p.household))}'s porch · <span class="num">${scores[i].total}</span>/<span class="num">${scores[i].max}</span></button>`).join('')}</div>
    <div class="grid2">
      <div class="stack">
        <div id="winter-slot"></div>
        <div class="panel"><h3>Priorities</h3><p class="hint">Click a row to light up the items that earned its points.</p>
          <ul class="checks">${pri.goals.map((g) => priRow(g, `${goalSymbol(c.goals[g.id], 14)} ${esc(c.goals[g.id].name)}`, c.goals[g.id].color)).join('')}${pri.generic.map((g) => priRow(g, esc(g.name))).join('')}</ul></div>
        ${winterOn ? `<div class="panel"><h3>Winter checks</h3><p class="hint">Click a check to highlight the items it looked at. ✓ held up, ❄ frosted.</p>
          ${sc.winter.map((w, wi) => `<h3 style="margin-top:.7rem">${esc(w.card.name)} <span class="${w.passed ? 'pass' : 'fail'} small">${w.passed ? '+2, every check met' : `${w.results.filter((r) => !r.pass).length} missed`}</span></h3>
            <ul class="checks">${w.results.map((r, ri) => `<li data-act="focusCheck" data-arg="${wi}:${ri}" class="${focus === `${wi}:${ri}` ? 'on' : ''}"><span class="mark ${r.pass ? 'pass' : 'fail'}">${r.pass ? '✓' : '✗'}</span><span>${esc(r.detail)}</span></li>`).join('')}</ul>`).join('')}</div>` : ''}
        ${focus ? '<button class="small" data-act="focusCheck" data-arg="">Show all</button>' : ''}
        ${reviewPanel(porch, hh, seat)}
      </div>
      <div class="stack">
        <div class="panel"><h3>Porch Score</h3><table class="score">
          ${sc.rows.map((r) => `<tr><td>${esc(r.label)}<br><span class="small muted">${esc(r.detail)}</span></td><td class="pts">${r.points > 0 ? '+' : ''}${r.points}</td></tr>`).join('')}
          <tr class="total"><td>Total</td><td class="pts">${sc.total} of ${sc.max}</td></tr></table></div>
        <div class="panel stack"><h3>Porch Brief</h3><p class="hint">One page for ${esc(seatName(porch.household))} to keep and bring to their next housing project.</p>
          <button class="primary" data-act="openBrief" data-arg="${k}">Open ${esc(seatName(porch.household))}'s Brief</button></div>
        <details class="panel"><summary><b>Reflection questions</b></summary><ol style="padding-left:1.2rem">
          ${winterOn ? '<li>Which winter condition was hardest on each porch, and why?</li>' : ''}<li>What did we draft that nobody used? What did we wish we'd drafted?</li>
          <li>What got lent, borrowed or passed from one porch to the next?</li><li>Where did the points and how a household really lives disagree?</li>
          <li>Seeing your own wall up close, what did you need others to tell you?</li><li>What did the professionals learn that they didn't know to ask about?</li></ol></details>
      </div>
    </div>`;

  if (!viewEl) {
    viewEl = document.createElement('div');
    viewEl.className = 'sheet view3d';
    viewEl.style.height = '380px';
    const holder = document.createElement('div'); holder.style.cssText = 'position:absolute;inset:0';
    viewEl.appendChild(holder);
    view = new RoomView(holder, c, { autoRotate: true });
  }
  document.getElementById('winter-slot').appendChild(viewEl);
  view.update({ room: porch.room, items: porch.items, seat: porch.household, showAll: true, highlights, overlay: ui.overlay, winter: winterOn });
}

function reviewPanel(porch, hh, seat) {
  const c = G.content, st = G.state;
  const list = hh.consultant;
  const isHh = seat === porch.household;
  const addOk = can('addReview', { household: porch.household, cardId: c.consultantList[0].id });
  const asker = (q) => (q.seat === MOD ? 'the moderator' : seatName(q.seat));
  return `<div class="panel stack"><h3>Consultant review</h3>
    <p class="hint">The moderator or another seat asks up to ${c.settings.consultantPerPorch} questions about this porch; ${esc(seatName(porch.household))} answers. This never scores.</p>
    ${list.length ? list.map((q, i) => { const card = c.consultant[q.cardId]; return `<div><b>${esc(card.name)}</b>${q.itemUid ? ` <span class="small muted">on ${esc(itemName(c, st.items[q.itemUid]))}, asked by ${esc(asker(q))}</span>` : ` <span class="small muted">review, asked by ${esc(asker(q))}</span>`}
      <p class="small">"${esc(card.ask)}" <span class="muted">Bring knowledge of: ${esc(card.knowledge)}</span></p>
      <textarea data-change="answer" data-arg="${i}" ${isHh ? '' : 'disabled'} placeholder="${isHh ? 'Our answer…' : 'The Household answers'}">${esc(q.answer)}</textarea></div>`; }).join('') : '<p class="muted">No questions yet.</p>'}
    ${seat !== porch.household ? `<div class="row"><select id="review-card" style="flex:1">${c.consultantList.map((k) => `<option value="${k.id}">${esc(k.name)}</option>`).join('')}</select>
      <button data-act="addReview" ${addOk.ok ? '' : 'disabled'}>Ask</button></div>${addOk.ok ? '' : `<p class="hint">${esc(addOk.reason)}</p>`}` : ''}
    <h3 style="margin-top:.6rem">Open questions</h3>
    ${(() => { const qs = st.openQuestions.filter((q) => q.household === porch.household); return qs.length ? `<ul>${qs.map((q) => `<li>${esc(q.text)} <span class="small muted">(${esc(q.seat === MOD ? 'moderator' : seatName(q.seat))})</span></li>`).join('')}</ul>` : '<p class="muted small">None logged.</p>'; })()}
    <div class="row"><input type="text" id="winter-q" placeholder="Something the table didn't agree on…" style="flex:1"><button class="small" data-act="winterQuestion">Add</button></div>
  </div>`;
}

// ---------- Porch Brief ----------
function openBrief(index) {
  const st = G.state, c = G.content;
  const porch = st.porches[index], hh = st.households[porch.household];
  const sc = porchScores()[index];
  G.ui.winterPorch = index;
  G.render();
  const img = view?.snapshot() ?? '';
  const isHh = G.ui.seat === porch.household;
  const field = (label, body) => `<div class="field"><b>${label}</b><div>${body}</div></div>`;
  const write = (key, ph) => `<textarea data-change="brief" data-arg="${key}" ${isHh ? '' : 'disabled'} placeholder="${isHh ? ph : 'The Household writes this'}">${esc(hh.brief[key] ?? '')}</textarea>`;
  const all = Object.values(st.items);
  const draftedUnused = all.filter((it) => it.forHousehold === porch.household && (it.loc === 'pool' || it.loc === 'outside')).map((it) => itemName(c, it));
  const borrowed = [...porch.sharedUids.map((u) => itemName(c, porch.items[u])), ...Object.values(porch.items).filter((x) => x.lentFrom != null).map((x) => `${itemName(c, x)} (lent by ${seatName(x.lentFrom)})`)];
  const leftOutside = all.filter((it) => it.loc === 'outside' && it.outsideSince === porch.round).map((it) => itemName(c, it));
  const missing = all.filter((it) => c.items[it.itemId].kit === 'missing' && (it.forHousehold === porch.household || porch.items[it.uid])).map((it) => it.label);
  const list = (a) => (a.length ? esc(a.join(', ')) : '<span class="muted">None</span>');
  const qs = st.openQuestions.filter((q) => q.household === porch.household);
  const pri = sc.priorities;
  const el = document.getElementById('brief');
  el.hidden = false;
  el.innerHTML = `<div class="brief-tools">${framed ? '' : '<button data-act="printBrief">Print or save as PDF</button>'}<button data-act="copyBrief">Copy Brief as text</button><button data-act="closeBrief">Close</button></div>
  <article class="brief-page">
    <p class="small no-print" style="background:#FBF1D6;padding:.5rem .7rem;border-radius:6px">${esc(c.settings.strings.consent)}</p>
    <h1>Porch Brief · ${esc(seatName(porch.household))}</h1>
    <p class="muted">Arctic Entry · ${new Date().toLocaleDateString()} · ${c.settings.boards[porch.board].name} board, ${c.settings.boards[porch.board].wFt} × ${c.settings.boards[porch.board].dFt} ft</p>
    ${img ? `<img src="${img}" alt="Our porch, axonometric view">` : ''}
    ${field('Board size we chose, and why', write('boardWhy', 'Why this size?'))}
    ${field('Our goals, most important first', `${pri.goals.map((g) => `${goalSymbol(c.goals[g.id], 14)} ${esc(c.goals[g.id].name)}: ${g.earned} of ${g.target} points ${g.met ? '(met)' : ''}`).join('<br>')}${write('goalRank', 'Most important first…')}`)}
    ${field('Our priorities', `${pri.generic.map((g) => `${esc(g.name)}: ${g.earned} of ${g.target}`).join(' · ') || '<span class="muted">None</span>'}<br><b>Porch Score ${sc.total} of ${sc.max}</b>`)}
    ${field('Where the points and how we live disagree', write('disagree', 'In our words…'))}
    ${field("What we drafted but didn't use", list(draftedUnused))}
    ${field('What we borrowed or reused', list(borrowed))}
    ${field('What we left outside for the next household', list(leftOutside))}
    ${field('What was missing', list(missing))}
    ${sc.winter.length ? field('How winter went', sc.winter.map((w) => `<b>${esc(w.card.name)}</b>: ${w.results.map((r) => `${r.pass ? '✓' : '✗'} ${esc(r.detail)}`).join(' ')}`).join('<br>')) : ''}
    ${field('Consultant questions and our answers', hh.consultant.length ? hh.consultant.map((q) => `<b>${esc(c.consultant[q.cardId].name)}</b>: "${esc(c.consultant[q.cardId].ask)}"<br>${esc(q.answer) || '<span class="muted">No answer yet</span>'}`).join('<br>') : '<span class="muted">None</span>')}
    ${field('Open questions', qs.length ? qs.map((q) => esc(q.text)).join('<br>') : '<span class="muted">None</span>')}
    ${field("What we'd change first", write('changeFirst', 'First change…'))}
    ${field('What I want my builder to know', write('builder', 'For the builder…'))}
    <footer>${esc(c.settings.strings.briefFooter)}</footer>
  </article>`;
}

export const acts = {
  winterPorch: (a) => { G.ui.winterPorch = Number(a); G.ui.highlightCheck = null; G.render(); },
  focusCheck: (a) => { G.ui.highlightCheck = a || null; G.render(); },
  addReview: () => {
    const p = G.state.porches[G.ui.winterPorch];
    dispatch('addReview', { household: p.household, cardId: document.getElementById('review-card').value });
  },
  answer: (a, el) => { const p = G.state.porches[G.ui.winterPorch]; dispatch('answerConsultant', { household: p.household, index: Number(a), answer: el.value }); },
  winterQuestion: () => {
    const p = G.state.porches[G.ui.winterPorch];
    dispatch('addOpenQuestion', { text: document.getElementById('winter-q').value, household: p.household });
  },
  openBrief: (a) => openBrief(Number(a)),
  brief: (a, el) => {
    const p = G.state.porches[G.ui.winterPorch];
    const res = can('setBrief', { household: p.household, field: a, text: el.value });
    if (!res.ok) return toast(res.reason);
    // Update quietly so the open Brief keeps its place.
    const prev = G.render; G.render = () => {}; dispatch('setBrief', { household: p.household, field: a, text: el.value }); G.render = prev;
  },
  printBrief: () => window.print(),
  copyBrief: async () => {
    const page = document.querySelector('.brief-page');
    const text = [...page.querySelectorAll('h1, .field, footer')].map((n) => {
      if (!n.classList.contains('field')) return n.innerText.trim();
      const label = n.querySelector('b').innerText.trim();
      const ta = n.querySelector('textarea');
      const body = ta ? ta.value.trim() || '(not written yet)' : n.lastElementChild.innerText.trim();
      return `${label}\n${body}`;
    }).join('\n\n');
    try { await navigator.clipboard.writeText(text); toast('Brief copied. Paste it into a document to save or print it.'); }
    catch { toast("Couldn't reach the clipboard. Select the Brief text and copy it."); }
  },
  closeBrief: () => { const el = document.getElementById('brief'); el.hidden = true; el.innerHTML = ''; G.render(); },
};

