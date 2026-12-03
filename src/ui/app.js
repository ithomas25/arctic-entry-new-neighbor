// Entry point: loads content, owns the render loop, and routes UI events.
import { loadContent, ContentError } from '../content/loader.js';
import { initialState, timerRemaining, draftCost, kitHouseholds, isHousehold, MOD, bargeFill, ROLE_NAMES, roleOf } from '../core/state.js';
import { G, dispatch, can, toast, esc, seatName, wallName, goalSymbol, itemCard, confirmBox, onDialogDone, isMod } from './ctx.js';
import { net, initNet, hostGame, joinGame, claimSeat, leaveSeat, savedSession, lookupGame, seatStatus } from './net.js';
import * as summer from './summer.js';
import * as winter from './winter.js';
import * as moderator from './moderator.js';
import { runDemo } from './demo.js';
import { goHome } from '../home-nav.js';
import { maybeGuide, showGuide, showRules, rulesHTML } from './guide.js';
import { bargeAxon } from './axon.js';
import { wallLength, validateDesign, ftToCells } from '../rules/grid.js';
import { itemGoal } from '../rules/priorities.js';

const $ = (s) => document.querySelector(s);

async function boot() {
  try {
    G.content = await loadContent('content/');
  } catch (e) {
    const list = e instanceof ContentError ? e.problems : [e.message];
    $('#screen').innerHTML = `<div class="panel"><h2>The game content has a problem</h2><p>Fix these fields in <span class="mono">/content</span> and reload:</p><ul>${list.map((p) => `<li class="mono small">${esc(p)}</li>`).join('')}</ul></div>`;
    return;
  }
  G.render = render;
  window.arcticEntry = G; // handy for debugging in the console
  G.state = initialState();
  try { G.ui.trayHidden = localStorage.getItem('ae-tray-hidden') === '1'; } catch { /* fine without it */ }
  render();
  setInterval(tickTimer, 1000);
  window.addEventListener('beforeunload', (e) => { if (net.mode === 'local' && G.state.phase !== 'setup' && !window.aeLeaving) { e.preventDefault(); e.returnValue = ''; } });
  // Online play lights up when the page runs on claude.ai with its shared database.
  const ok = await initNet(G.content, (s) => {
    G.state = s ?? initialState();
    if (net.seat === MOD) G.ui.seat = MOD; else if (net.seat != null) { G.ui.seat = net.seat; G.ui.view = net.seat; }
    render();
  });
  if (ok) {
    const saved = savedSession();
    if (saved) {
      try { await joinGame(saved.code, saved.seat); toast(`Rejoined game ${saved.code}.`); } catch { /* the game is gone; stay on the landing page */ }
    }
    render();
  }
}

// ---------- render ----------
function render() {
  const st = G.state;
  const inGame = st.phase !== 'setup';
  $('#top').innerHTML = topBar();
  $('#tabs').innerHTML = inGame || net.mode === 'online' ? seatTabs() : '';
  const screen = $('#screen');
  const showing = G.ui.console ? 'console' : st.phase;
  if (showing !== 'summer') summer.teardown();
  if (showing !== 'winter') winter.teardown();
  if (G.ui.console) moderator.render(screen);
  else if (!inGame) screen.innerHTML = preGameScreen();
  else if (st.phase === 'goals') screen.innerHTML = goalsScreen();
  else if (st.phase === 'draft') screen.innerHTML = draftScreen();
  else if (st.phase === 'summer') summer.render(screen);
  else if (st.phase === 'winter') winter.render(screen);
  $('#ribbon').innerHTML = !G.ui.console && st.phase === 'summer' ? summer.ribbon() : '';
  $('#ribbon').classList.toggle('collapsed', !!G.ui.trayHidden);
  document.documentElement.style.setProperty('--pinned-h', `${$('.pinned').offsetHeight}px`);
  bindDesign();
  tickTimer();
  if (inGame && !G.ui.console) maybeGuide();
}

const PHASES = { goals: 'Phase 1 · Goals and rooms', draft: 'Phase 1 · Draft', summer: 'Phase 2 · Summer', winter: 'Phase 3 · Winter' };

function topBar() {
  const st = G.state;
  const inGame = st.phase !== 'setup';
  const paused = st.timer?.pausedAt != null;
  const conn = net.mode === 'online'
    ? `<span class="phase-chip" title="Game code">Game <b class="mono">${esc(net.code)}</b>${net.status ? ` · ${esc(net.status)}` : net.connected ? '' : ' · connecting…'}</span>` : '';
  return `
    <div class="brand">${logo()}<span>Arctic Entry</span></div>
    ${inGame ? `<span class="phase-chip">${PHASES[st.phase]}${st.phase === 'summer' ? ` · ${st.round.step === 'layout' ? 'Layout' : 'Organization'} · ${esc(seatName(st.round.household))}'s porch` : ''}</span>` : ''}
    ${conn}
    <span class="spacer"></span>
    ${inGame ? `<span class="timer" id="timer" title="Time left in this step">--:--</span>
      <button class="small" data-act="${paused ? 'resume' : 'pause'}" title="The moderator or any Household can pause">${paused ? '▶ Resume' : '❚❚ Pause'}</button>` : ''}
    <div class="toolbar">
      ${inGame ? `<button class="small ${G.ui.overlay ? 'on' : ''}" data-act="overlay" aria-pressed="${G.ui.overlay}" title="Show tags and points on the plan">Overlay</button>` : ''}
      <button class="small" data-act="mute" aria-pressed="${G.ui.muted}">${G.ui.muted ? 'Sound off' : 'Sound on'}</button>
      ${inGame ? '<button class="small" data-act="guide" title="What to do in this phase">Phase guide</button>' : ''}
      <button class="small" data-act="help">Rules</button>
      <button class="small ghost" data-act="home" title="Back to the page where you choose a version">⌂ Home</button>
      ${net.mode === 'online' ? '<button class="small ghost" data-act="leave">Leave</button>' : ''}
    </div>`;
}

// Tabs: on one computer they switch whose seat you play. Online, players see only their own
// seat; the moderator's tabs switch whose wall they're looking at (the consultant view).
function seatTabs() {
  const st = G.state;
  const online = net.mode === 'online';
  if (online && net.seat !== MOD) {
    const s = net.seat;
    const role = st.phase === 'summer' ? ROLE_NAMES[roleOf(st, s)] : isHousehold(st, s) ? 'Household' : 'Helper';
    return `<span class="you-chip">You are <b>${esc(seatName(s))}</b> · ${wallName(s)} wall${st.phase === 'setup' ? '' : ` · ${esc(role)}`}</span>
      <span class="spacer"></span>${presence()}`;
  }
  if (st.phase === 'setup') return `<span class="you-chip">You are the <b>moderator</b>. Share the game code so players can join.</span><span class="spacer"></span>${presence()}`;
  const tabs = [0, 1, 2, 3].map((i) => {
    let role = '';
    if (st.phase === 'summer') role = ROLE_NAMES[roleOf(st, i)];
    else role = isHousehold(st, i) ? 'Household' : 'Helper';
    if (st.phase === 'draft' && st.draft.done[i]) role += ' · done';
    const agreed = st.phase === 'summer' && st.round.step === 'layout' ? `<span class="dot ${st.round.agree[i] ? 'agreed' : ''}" title="${st.round.agree[i] ? 'Agreed' : 'Not yet agreed'}"></span>` : '';
    const active = !G.ui.console && (online ? G.ui.view === i : G.ui.seat === i);
    return `<button class="tab ${active ? 'active' : ''}" data-act="seat" data-arg="${i}" aria-pressed="${active}">
      <span class="who">${esc(seatName(i))}${agreed}</span><span class="role">${wallName(i)} wall · ${esc(role)}</span></button>`;
  }).join('');
  const modTab = `<button class="tab mod ${G.ui.console ? 'active' : ''}" data-act="console" aria-pressed="${!!G.ui.console}"><span class="who">Moderator</span><span class="role">Game controls</span></button>`;
  const hint = online ? 'Consultant view: look at any player\'s wall' : 'One computer: switch seats with these tabs';
  return `${tabs}${modTab}<span class="spacer"></span><span class="hint" style="align-self:center">${hint}</span>${presence()}`;
}

function presence() {
  if (net.mode !== 'online') return '';
  return `<span class="presence" title="Seats taken">${[0, 1, 2, 3].map((i) => `<span class="${net.seats[i] ? 'on' : ''}">${wallName(i)[0]}</span>`).join('')}</span>`;
}

function tickTimer() {
  const el = document.getElementById('timer');
  if (!el || !G.state.timer) return;
  const ms = timerRemaining(G.state.timer, Date.now());
  const m = Math.floor(ms / 60000), s = Math.floor((ms % 60000) / 1000);
  el.textContent = ms > 0 ? `${m}:${String(s).padStart(2, '0')}${G.state.timer.pausedAt != null ? ' paused' : ''}` : "Time's up: finish when ready";
  el.classList.toggle('up', ms <= 0);
}

function logo() {
  return `<svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"><path d="M4 12 16 6l12 6-12 6z"/><path d="M4 12v10l12 6V18M28 12v10l-12 6"/><path d="M19 19.5v6" stroke-dasharray="1.5 1.5"/></svg>`;
}

// ---------- before the game ----------
function preGameScreen() {
  if (net.mode === 'online' && net.seat !== MOD) return waitingScreen();
  if (net.mode === 'online' || G.ui.screen === 'setup') return setupScreen();
  if (G.ui.screen === 'join') return joinScreen();
  return landingScreen();
}

function landingScreen() {
  const online = net.available;
  return `<div class="setup">
    <div class="hero">
      <div>
        <h1>Arctic Entry</h1>
        <p>A four-player co-design game about Arctic entryways. Households set their goals and design their rooms, everyone drafts supplies onto one barge, and then the table lays out and organizes each Household's entry together. At the end, winter can test every porch.</p>
        <p><a href="#rules" class="small">Read the rules ↓</a></p>
      </div>
      ${foldIllustration()}
    </div>
    <div class="cols3">
      <div class="panel stack"><h2>Host a game</h2><p class="hint">For the designer or moderator. You get a game code, set up the table, and run the clock, the winter and the scoring from your own screen.</p>
        <button class="primary" data-act="host" ${online ? '' : 'disabled'}>Host on this computer</button></div>
      <div class="panel stack"><h2>Join a game</h2><p class="hint">For players, each on their own computer. Enter the code the moderator gives you and pick your wall.</p>
        <button class="primary" data-act="joinScreen" ${online ? '' : 'disabled'}>Join with a code</button></div>
      <div class="panel stack"><h2>One computer</h2><p class="hint">Everyone shares this screen and switches seats with tabs. Good for trying the game out.</p>
        <button data-act="local">Play on one computer</button></div>
    </div>
    ${online ? '' : '<p class="notice" style="margin-top:1rem">Hosting and joining work when this page is opened from claude.ai by people signed in with access to it. Here, only one-computer play is available.</p>'}
    <details class="panel rules" id="rules" open style="margin-top:1rem"><summary><h2 style="display:inline">Rules</h2> <span class="hint">read these together before you start</span></summary>${rulesHTML()}</details>
  </div>`;
}

function joinScreen() {
  const code = G.ui.joinCode ?? '';
  const g = G.ui.joinGame;
  return `<div class="setup"><div class="panel stack">
    <h2>Join a game</h2>
    <form class="row" data-form="lookup"><label style="flex:1">Game code<input type="text" id="join-code" value="${esc(code)}" maxlength="4" autocomplete="off" style="text-transform:uppercase;font-size:1.4rem;letter-spacing:.2em" class="mono"></label>
      <button class="primary" type="submit">Find game</button></form>
    ${g ? `<h3>Pick your wall</h3><div class="seats">${[0, 1, 2, 3].map((i) => {
      const taken = g.seats?.[i];
      return `<button class="seat-card" data-act="claim" data-arg="${i}"><b>${wallName(i)} wall</b><br><span class="small muted">${taken ? 'Taken: tap to take over' : 'Free'}</span></button>`;
    }).join('')}</div>` : ''}
    <button class="ghost" data-act="landing">Back</button>
  </div></div>`;
}

function waitingScreen() {
  return `<div class="setup"><div class="panel stack">
    <h2>You're on the ${wallName(net.seat)} wall</h2>
    <p>Waiting for the moderator to start the game. Keep this page open; your screen will change when it starts.</p>
    <p class="hint">Game ${esc(net.code)} · ${Object.values(net.seats).filter(Boolean).length} of 4 seats taken.</p>
  </div></div>`;
}

function setupScreen() {
  const s = G.content.settings;
  const last = G.ui.lastSeats;
  const online = net.mode === 'online';
  return `<div class="setup">
    ${online ? `<div class="panel stack" style="margin-bottom:1rem"><h2>Game code <span class="mono code-big">${esc(net.code)}</span></h2>
      <p class="hint">Players open this page, choose <i>Join a game</i>, and enter the code. Seats taken: ${[0, 1, 2, 3].map((i) => `${wallName(i)} ${net.seats[i] ? '✓' : '–'}`).join(' · ')}</p></div>` : ''}
    <div class="panel stack">
      <h2>Set up the table</h2>
      <p class="hint">Tick the community players: each one takes a Household round, so the game runs 2 to 4 rounds. Professionals sit as Doorkeeper and Wall players and help.</p>
      <div class="seats">
        ${[0, 1, 2, 3].map((i) => `<label class="seat-card">
          <span class="small muted">${s.seatNames[i]} wall</span>
          <input type="text" id="seat-name-${i}" value="${esc(last?.[i]?.name ?? `Player ${i + 1}`)}" aria-label="${s.seatNames[i]} seat name">
          <span class="row" style="margin-top:.4rem"><input type="checkbox" id="seat-comm-${i}" ${(last ? last[i].community : i < 2) ? 'checked' : ''} style="width:22px;height:22px"> Community player</span>
        </label>`).join('')}
      </div>
      <label class="row toggle"><input type="checkbox" id="winter-on" ${s.winter.enabledByDefault ? 'checked' : ''} style="width:22px;height:22px">
        <span><b>Winter conditions</b><br><span class="small muted">At the end, ${s.winter.conditions} hidden winter conditions test every porch. Turn off to play without them.</span></span></label>
      <details><summary>Timers and seed</summary>
        <div class="cols" style="margin-top:.6rem">
          ${Object.entries(s.timers).map(([k, v]) => `<label>${k[0].toUpperCase() + k.slice(1)} (min)<input type="number" min="1" max="90" id="timer-${k}" value="${v}"></label>`).join('')}
          <label>Winter seed<input type="text" id="seed" value="arctic-${new Date().toISOString().slice(0, 10)}"></label>
        </div>
      </details>
      <div class="row">
        <button class="primary" data-act="startGame">Start the game</button>
        ${online ? '' : '<button data-act="demo">Quick demo (skip to Layout)</button>'}
        <button class="ghost" data-act="${online ? 'leave' : 'landing'}">Back</button>
      </div>
    </div>
  </div>`;
}

function foldIllustration() {
  return `<svg viewBox="0 0 300 200" fill="none" stroke="currentColor" stroke-width="1.1" aria-hidden="true">
    <g stroke-dasharray="3 3" opacity=".55"><path d="M20 120 80 90l60 30-60 30z"/><path d="M80 90 50 75M140 120l30-15M20 120l-30-15"/></g>
    <path d="M160 110 220 80l60 30-60 30z"/><path d="M160 110V60l60-30v50"/><path d="M220 30l60 30v50"/>
    <path d="M232 48v40l14 7V55z"/><path d="M178 78l16-8v22l-16 8z"/>
    <path d="M180 120h12v8h-12z" stroke-dasharray="2 2"/><path d="M200 112h18v10h-18z" stroke-dasharray="2 2"/>
    <path d="M100 150c20 10 40 10 55-15" stroke-dasharray="2 4"/><path d="m150 132 6 2-2 6"/>
  </svg>`;
}

function startFromForm(demo = false) {
  const s = G.content.settings;
  const seats = [0, 1, 2, 3].map((i) => ({ name: $(`#seat-name-${i}`).value.trim() || `Player ${i + 1}`, community: $(`#seat-comm-${i}`).checked }));
  const householdOrder = seats.map((x, i) => (x.community ? i : -1)).filter((i) => i >= 0);
  const timers = Object.fromEntries(Object.keys(s.timers).map((k) => [k, Math.max(1, Number($(`#timer-${k}`).value) || s.timers[k])]));
  const ok = dispatch('startGame', { seats, householdOrder, timers, winter: $('#winter-on').checked, seed: $('#seed').value.trim() || 'arctic' }, MOD);
  if (ok && net.mode === 'local') { G.ui.seat = householdOrder[0]; G.ui.view = householdOrder[0]; if (demo) runDemo(); G.render(); }
}

// ---------- goals and room design ----------
function goalsScreen() {
  const st = G.state, c = G.content, s = c.settings;
  const seat = G.ui.view;
  const mine = st.households[seat];
  const editable = G.ui.seat === seat;
  const status = st.householdOrder.map((h) => {
    const hh = st.households[h];
    return `<li><b>${esc(seatName(h))}</b>: ${s.boards[hh.board].name}, ${hh.goals.map((g) => esc(c.goals[g].name)).join(', ') || 'no goals yet'} ${hh.goals.length ? '<span class="pass">✓</span>' : ''}</li>`;
  }).join('');
  const market = can('openMarket');
  const side = `<div class="panel stack">
      <h3>Households</h3><ul style="padding-left:1.1rem;margin:0">${status}</ul>
      <button class="primary" data-act="openMarket" ${market.ok ? '' : 'disabled'}>Open the market</button>
      ${market.ok ? '' : `<p class="hint">${esc(market.reason)}</p>`}
      <p class="hint">The market holds every kit item for the chosen goals, plus the Everyday kit and Missing pieces.</p>
    </div>`;
  if (!mine) {
    return `<div class="grid2"><div class="panel"><h2>${esc(seatName(seat))} helps this game</h2>
      <p>You don't take a Household round, but you have ${s.draft.freight} freight to draft for anyone once the market opens.</p>
      <p class="quote">"The pool is shared. What will the next household need?"</p></div>${side}</div>`;
  }
  const board = s.boards[mine.board];
  const ro = editable ? '' : 'disabled';
  const cardHtml = (g) => {
    const on = mine.goals.includes(g.id);
    const r = can('toggleGoal', { goalId: g.id }, seat);
    const gen = Object.entries(g.target.generic).map(([k, n]) => `${n} ${esc(catName(k))}`).join(', ');
    return `<button class="goal-card ${on ? 'on' : ''}" data-act="toggleGoal" data-arg="${g.id}" aria-pressed="${on}" ${!editable || (!on && !r.ok) ? `disabled title="${esc(editable ? r.reason : `Only ${seatName(seat)} chooses`)}"` : ''} style="--goal:${g.color}">
      <b>${goalSymbol(g)}${esc(g.name)}</b>
      <p class="stmt">"${esc(g.statement)}"</p>
      <p class="kit"><b>Needs ${g.target.goal} ${esc(g.name)} points</b>${gen ? ` + ${gen}` : ''}</p>
      <p class="kit">Kit: ${g.kit.map((k) => esc(c.items[k].name)).join(', ')}</p>
    </button>`;
  };
  return `<div class="grid2"><div class="stack">
    <div class="panel">
      <h2>${esc(seatName(seat))}: your entry</h2>
      ${editable ? '' : `<p class="notice">You're looking at ${esc(seatName(seat))}'s choices. Only they can change them.</p>`}
      <p class="hint">Choose a board size. A bigger porch holds more goals but loses more heat.</p>
      <div class="row">${Object.entries(s.boards).map(([k, b]) => `<button class="board-opt ${mine.board === k ? 'on' : ''}" data-act="chooseBoard" data-arg="${k}" aria-pressed="${mine.board === k}" ${ro}>
        <b>${b.name} · ${b.wFt} × ${b.dFt} ft</b><span class="small muted">Up to ${b.maxGoals} goals · ${b.minFixtures} fixtures · heat ${b.heatCost}</span></button>`).join('')}</div>
    </div>
    <div class="panel">
      <h2>Your room's doors and windows</h2>
      <p class="hint">Put the two doors on any walls, but not both on one wall, and add up to ${s.windows.max} windows if you want them. These stay put for the rest of the game. In your round you'll sit at the interior door's wall.</p>
      ${designEditor(mine, editable)}
    </div>
    <div class="panel">
      <h2>Goals <span class="muted small">${mine.goals.length} of ${board.maxGoals}</span></h2>
      <p class="hint">Each goal comes with its priorities: the points your porch needs to meet it. Items earn points for their own goal (a fishing net counts for Fishing) and generic points like Storage that count for any goal. Placing things well together earns bonus points.</p>
      <div class="cols">${c.goalList.map(cardHtml).join('')}</div>
    </div>
    ${mine.goals.length ? `<div class="panel"><h2>Your priorities</h2>${prioritySummary(mine)}</div>` : ''}
    </div>${side}</div>`;
}

const catName = (k) => G.content.settings.priorityCategories.find((x) => x.id === k)?.name ?? k;

export function prioritySummary(hh) {
  const c = G.content;
  const gen = {};
  for (const g of hh.goals) for (const [k, n] of Object.entries(c.goals[g].target.generic)) gen[k] = (gen[k] ?? 0) + n;
  return `<table class="score">${hh.goals.map((g) => `<tr><td>${goalSymbol(c.goals[g], 14)} ${esc(c.goals[g].name)}</td><td class="pts">${c.goals[g].target.goal} pts</td></tr>`).join('')}
    ${Object.entries(gen).map(([k, n]) => `<tr><td>${esc(catName(k))} <span class="small muted">(any item)</span></td><td class="pts">${n} pts</td></tr>`).join('')}</table>`;
}

function designEditor(hh, editable) {
  const s = G.content.settings;
  const d = hh.design;
  const tool = G.ui.designTool ?? 'interior';
  const m = 3, S = Math.max(d.W, d.D) + m * 2;
  const seg = (o) => {
    switch (o.wall) {
      case 0: return [[o.offset, 0], [o.offset + o.width, 0]];
      case 1: return [[d.W, o.offset], [d.W, o.offset + o.width]];
      case 2: return [[o.offset, d.D], [o.offset + o.width, d.D]];
      default: return [[0, o.offset], [0, o.offset + o.width]];
    }
  };
  const lineOf = ([a, b], attrs) => `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" ${attrs}/>`;
  const mid = (o, inset) => { const [[x1, y1], [x2, y2]] = seg(o); const n = [[0, 1], [-1, 0], [0, -1], [1, 0]][o.wall]; return [(x1 + x2) / 2 + n[0] * inset, (y1 + y2) / 2 + n[1] * inset]; };
  const label = (o, t) => { const [x, y] = mid(o, -1.3); return `<text x="${x}" y="${y}" font-size="1.1" text-anchor="middle" dominant-baseline="central">${t}</text>`; };
  const check = validateDesign(d, s);
  return `<div class="design">
    <div class="row" role="group" aria-label="What to place">${[['interior', 'Interior door'], ['exterior', 'Exterior door'], ['window', 'Add window'], ['erase', 'Remove window']]
      .map(([k, t]) => `<button class="small ${tool === k ? 'on' : ''}" data-act="designTool" data-arg="${k}" aria-pressed="${tool === k}" ${editable ? '' : 'disabled'}>${t}</button>`).join('')}</div>
    <svg class="design-plan" viewBox="${-m} ${-m} ${S} ${S}" data-design="${editable ? '1' : ''}" role="img" aria-label="Room plan: click a wall to place">
      <rect x="0" y="0" width="${d.W}" height="${d.D}" fill="#F1F0EC" stroke="#1E1E1E" stroke-width=".15"/>
      ${Array.from({ length: d.W / 2 - 1 }, (_, i) => `<line x1="${(i + 1) * 2}" y1="0" x2="${(i + 1) * 2}" y2="${d.D}" stroke="#D9D6CF" stroke-width=".05"/>`).join('')}
      ${Array.from({ length: d.D / 2 - 1 }, (_, i) => `<line x1="0" y1="${(i + 1) * 2}" x2="${d.W}" y2="${(i + 1) * 2}" stroke="#D9D6CF" stroke-width=".05"/>`).join('')}
      ${lineOf(seg(d.doors.interior), 'stroke="#1E1E1E" stroke-width=".55"')}${label(d.doors.interior, 'interior')}
      ${lineOf(seg(d.doors.exterior), 'stroke="#1E1E1E" stroke-width=".55" stroke-dasharray=".6 .25"')}${label(d.doors.exterior, 'exterior')}
      ${d.windows.map((w) => lineOf(seg(w), 'stroke="#6C9BD2" stroke-width=".45"') + label(w, 'window')).join('')}
      <text x="${d.W / 2}" y="${d.D / 2}" font-size="1" text-anchor="middle" fill="#6B675F">${s.boards[hh.board].wFt} × ${s.boards[hh.board].dFt} ft</text>
    </svg>
    <p class="hint">${editable ? `Pick what to place, then click a wall. ${check.ok ? '' : `<span class="fail">${esc(check.reason)}</span>`}` : ''}</p>
  </div>`;
}

function bindDesign() {
  const svg = document.querySelector('svg.design-plan[data-design="1"]');
  if (!svg) return;
  svg.addEventListener('pointerdown', (e) => {
    const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY;
    const q = p.matrixTransform(svg.getScreenCTM().inverse());
    const hh = G.state.households[G.ui.seat];
    const d = structuredClone(hh.design);
    const s = G.content.settings;
    const dists = [Math.abs(q.y), Math.abs(d.W - q.x), Math.abs(d.D - q.y), Math.abs(q.x)];
    const wall = dists.indexOf(Math.min(...dists));
    if (dists[wall] > 3) return toast('Click on a wall');
    const along = wall % 2 === 0 ? q.x : q.y;
    const tool = G.ui.designTool ?? 'interior';
    const width = ftToCells(tool === 'window' ? s.windows.widthFt : s.doors.widthFt, s);
    const offset = Math.max(0, Math.min(wallLength(d, wall) - width, Math.round(along - width / 2)));
    if (tool === 'erase') {
      const i = d.windows.findIndex((w) => w.wall === wall && along >= w.offset - 1 && along <= w.offset + w.width + 1);
      if (i < 0) return toast('No window there');
      d.windows.splice(i, 1);
    } else if (tool === 'window') {
      if (d.windows.length >= s.windows.max) return toast(`Up to ${s.windows.max} windows. Remove one first.`);
      d.windows.push({ wall, offset, width });
    } else {
      d.doors[tool] = { wall, offset, width };
    }
    dispatch('setDesign', { design: d });
  });
}

// ---------- draft (simultaneous) ----------
function draftScreen() {
  const st = G.state, c = G.content, s = c.settings, d = st.draft;
  const seat = G.ui.seat;
  const mod = isMod();
  const groups = {};
  for (const [id, n] of Object.entries(d.market)) (groups[c.items[id].kit] ??= []).push([id, n]);
  const kitName = (k) => (k === 'everyday' ? 'Everyday kit' : k === 'missing' ? 'Missing pieces' : c.goals[k].name);
  const order = ['everyday', ...c.goalList.map((g) => g.id), 'missing'].filter((k) => groups[k]);
  const fill = bargeFill(st, c);
  const cargo = d.order.map((u) => st.items[u]).filter(Boolean).map((rec) => {
    const g = itemGoal(c, rec);
    return { dims: c.items[rec.itemId].dims, color: g ? c.goals[g].color : null };
  });
  const status = mod ? '<p class="hint">You\'re moderating: players draft on their own screens.</p>'
    : d.done[seat]
      ? `<p class="notice">${esc(seatName(seat))}, you're done. Rejoin to draft more, or take back items below.</p><button class="primary" data-act="rejoinDraft">Rejoin the draft</button>`
      : '<button data-act="doneDraft">I\'m done drafting</button>';
  const goalsStrip = st.householdOrder.map((h) => `<div class="hh-goals"><b>${esc(seatName(h))}</b> <span class="small muted">${s.boards[st.households[h].board].name}</span>${prioritySummary(st.households[h])}</div>`).join('');
  return `<div class="draft-top panel">
      <div class="barge-wrap">${bargeAxon(cargo, { pct: fill.pct })}</div>
      <div class="stack">
        <div><span class="muted small">The barge is</span><div class="big-score num">${fill.pct}%</div><span class="small muted">full: ${fill.used} of ${fill.total} freight shipped</span></div>
        <div class="meter"><span style="width:${fill.pct}%"></span></div>
        <div class="freight">${[0, 1, 2, 3].map((i) => `<span class="seat ${i === seat ? 'turn' : ''} ${d.done[i] ? 'passed' : ''}">${esc(seatName(i))} · <span class="num">${d.freight[i]}</span> left${d.done[i] ? ' · done' : ''}</span>`).join('')}</div>
        <div class="row">${status}${mod ? '<button class="ghost" data-act="endDraft">End the draft for everyone</button>' : ''}</div>
      </div>
      <div class="freight-help small">
        <b>Freight is your shipping budget.</b> Everything comes in on one barge, and bigger things cost more to ship: ${Object.entries(s.draft.costs).map(([k, v]) => `<span class="size">${k}</span> ${v}`).join(' · ')}. Each seat has ${s.draft.freight}. Everyone drafts at once, for any Household. What nobody uses counts −1 at the end; what one porch leaves outside, the next can use.
      </div>
    </div>
    <div class="grid2"><div class="stack">
      <div class="panel"><h2>What each Household needs</h2><p class="hint">Points each goal needs. Item cards show the points each item earns once it's placed.</p><div class="cols">${goalsStrip}</div></div>
      <div class="panel"><h2>Market</h2><div class="market">
        ${order.map((k) => `<h3 ${c.goals[k] ? `style="--goal:${c.goals[k].color}" class="kit-head"` : ''}>${c.goals[k] ? goalSymbol(c.goals[k], 18) : ''}${esc(kitName(k))}${c.goals[k] ? ` <span class="small muted">for ${kitHouseholds(st, c, groups[k][0][0]).map(seatName).map(esc).join(', ')}</span>` : ''}</h3>
          ${groups[k].map(([id, n]) => {
            const cost = draftCost(c, id);
            const ok = !mod && !d.done[seat] && d.freight[seat] >= cost && n > 0;
            return itemCard({ itemId: id, act: 'draft', arg: id, disabled: !ok, note: `<span class="num">${n}</span> left · ships for <b class="num">${cost}</b> freight${c.items[id].optional ? ' · optional' : ''}` });
          }).join('')}`).join('')}
      </div></div></div>
      <div class="panel stack">
        <h3>On the barge <span class="muted small">${st.pool.length} items</span></h3>
        <p class="hint">Everything drafted goes into one shared pool. You can take back what you drafted and get its freight back.</p>
        <div class="tray">${st.pool.length ? st.pool.slice().reverse().map((u) => st.items[u]).map((rec) => `<div class="pool-row">${itemCard({ rec, act: 'noop', arg: '', compact: true, note: `${rec.forHousehold != null ? `for ${esc(seatName(rec.forHousehold))}` : 'for anyone'} · by ${esc(seatName(rec.draftedBy))}` })}
          ${rec.draftedBy === seat ? `<button class="small" data-act="undraft" data-arg="${rec.uid}">Take back (+${draftCost(c, rec.itemId)})</button>` : ''}</div>`).join('') : '<p class="muted">Nothing yet.</p>'}</div>
      </div></div>`;
}

function draftClick(itemId) {
  const st = G.state, c = G.content;
  const def = c.items[itemId];
  const cands = kitHouseholds(st, c, itemId);
  if (def.kit !== 'missing' && cands.length <= 1) {
    if (dispatch('draftItem', { itemId, forHousehold: cands[0] ?? null })) G.ui.lastDrafted = itemId;
    return;
  }
  const dlg = $('#dialog');
  const tags = Object.entries(c.settings.tags);
  const hhs = cands.length ? cands : st.householdOrder;
  dlg.innerHTML = `<form method="dialog" class="stack" id="draft-form">
    <h2>${esc(def.name)}</h2>
    ${def.kit === 'missing' ? `<label>What is it? (label)<input type="text" id="mp-label" required placeholder="e.g. Dog food bin"></label>
      <fieldset style="border:none;padding:0"><legend class="small muted">Tags</legend><div class="row">${tags.map(([k, t]) => `<label class="tag"><input type="checkbox" value="${k}" class="mp-tag"> ${t.icon} ${esc(t.label)}</label>`).join('')}</div></fieldset>` : ''}
    <label>For which Household?<select id="mp-for">
      ${def.kit === 'missing' ? '<option value="">Anyone</option>' : ''}
      ${hhs.map((h) => `<option value="${h}">${esc(seatName(h))}</option>`).join('')}
    </select></label>
    ${def.kit === 'missing' ? `<label>Counts toward which goal?<select id="mp-goal"><option value="">No goal: general use</option>
      ${st.householdOrder.flatMap((h) => st.households[h].goals.map((g) => `<option value="${h}:${g}">${esc(seatName(h))}: ${esc(c.goals[g].name)}</option>`)).join('')}</select></label>` : ''}
    <div class="row"><button class="primary" value="ok">Put it on the barge</button><button value="cancel" formnovalidate>Cancel</button></div>
  </form>`;
  dlg.showModal();
  onDialogDone(dlg, (v) => {
    if (v !== 'ok') return;
    let f = $('#mp-for').value;
    let goal = null;
    const gv = $('#mp-goal')?.value;
    if (gv) { const [h, g] = gv.split(':'); f = h; goal = g; }
    dispatch('draftItem', {
      itemId, forHousehold: f === '' ? null : Number(f), goal,
      label: $('#mp-label')?.value ?? undefined,
      tags: [...document.querySelectorAll('.mp-tag:checked')].map((x) => x.value),
    });
  });
}

// ---------- events ----------
const ACTS = {
  seat: (a) => {
    const i = Number(a);
    G.ui.console = false;
    if (net.mode === 'online') G.ui.view = i; else { G.ui.seat = i; G.ui.view = i; }
    G.ui.holding = null; G.ui.selected = null;
    render();
  },
  console: () => { G.ui.console = true; if (net.mode === 'local') G.ui.seat = MOD; render(); },
  local: () => { G.ui.screen = 'setup'; render(); },
  landing: () => { G.ui.screen = 'landing'; G.ui.joinGame = null; render(); },
  joinScreen: () => { G.ui.screen = 'join'; render(); },
  host: async () => {
    try { await hostGame(); G.ui.seat = MOD; G.ui.view = 0; render(); } catch (e) { toast(e.message); }
  },
  claim: async (a) => {
    const code = G.ui.joinCode;
    const i = Number(a);
    let res = await claimSeat(code, i);
    if (res.taken && await confirmBox(`The ${wallName(i)} wall is taken. Take it over? Use this if that player lost their connection.`, 'Take over')) res = await claimSeat(code, i, { takeOver: true });
    if (!res.ok) return toast(res.reason);
    await joinGame(code, i);
    G.ui.seat = i; G.ui.view = i;
    render();
  },
  leave: async () => {
    if (!(await confirmBox('Leave this game? You can rejoin with the code.', 'Leave'))) return;
    await leaveSeat();
    G.state = initialState(); G.ui.screen = 'landing'; G.ui.console = false; G.ui.seat = 0; G.ui.view = 0;
    render();
  },
  startGame: () => startFromForm(false),
  demo: () => startFromForm(true),
  chooseBoard: (a) => dispatch('chooseBoard', { board: a }),
  toggleGoal: (a) => dispatch('toggleGoal', { goalId: a }),
  designTool: (a) => { G.ui.designTool = a; render(); },
  openMarket: () => dispatch('openMarket'),
  draft: (a) => draftClick(a),
  doneDraft: () => dispatch('doneDraft'),
  rejoinDraft: () => { if (dispatch('rejoinDraft')) toast("You're back in the draft."); },
  undraft: (a) => { const name = G.state.items[a].label || G.content.items[G.state.items[a].itemId].name; if (dispatch('undraftItem', { uid: a })) toast(`${name} is back in the market. Freight refunded.`); },
  endDraft: async () => { if (await confirmBox('End the draft for everyone now? Summer starts.', 'End the draft')) dispatch('endDraft'); },
  pause: () => dispatch('pauseTimer', {}, pauseSeat()),
  resume: () => dispatch('resumeTimer', {}, pauseSeat()),
  overlay: () => { G.ui.overlay = !G.ui.overlay; render(); },
  mute: () => { G.ui.muted = !G.ui.muted; render(); },
  guide: () => showGuide(),
  help: showRules,
  home: async () => {
    if (G.state.phase !== 'setup' && net.mode === 'local' && !(await confirmBox('Leave this game and go back to the home page? This game will be lost.', 'Go home'))) return;
    goHome();
  },
  noop: () => {},
  playAgain: async (a) => {
    const same = a === 'same';
    if (!(await confirmBox(same ? 'Start a new game with the same players? This winter\'s scores and Briefs will be cleared.' : 'Start a new game from setup? This winter\'s scores and Briefs will be cleared.', 'Start over'))) return;
    G.ui.lastSeats = same ? G.state.seats.map((s, i) => ({ ...s, community: G.state.householdOrder.includes(i) })) : null;
    if (net.mode === 'online') {
      if (net.seat !== MOD) return toast('The moderator starts the next game.');
      await leaveSeat();
      try { await hostGame(); } catch (e) { toast(e.message); }
    }
    G.state = initialState();
    Object.assign(G.ui, { screen: 'setup', console: false, holding: null, selected: null, winterPorch: 0, highlightCheck: null, lastFoldKey: null, seenGuides: new Set() });
    const b = document.getElementById('brief'); b.hidden = true; b.innerHTML = '';
    render();
    window.scrollTo(0, 0);
  },
  ...summer.acts,
  ...winter.acts,
  ...moderator.acts,
};

// Pausing is open to the moderator and any Household; on one computer, use the current tab if it's one.
const pauseSeat = () => (isMod() || isHousehold(G.state, G.ui.seat) ? G.ui.seat : MOD);

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  if (summer.swallowClick(el)) return;
  const fn = ACTS[el.dataset.act];
  if (fn) { e.preventDefault(); fn(el.dataset.arg, el); }
});
document.addEventListener('change', (e) => {
  const el = e.target.closest('[data-change]');
  if (el && ACTS[el.dataset.change]) ACTS[el.dataset.change](el.dataset.arg, el);
});
document.addEventListener('submit', async (e) => {
  const form = e.target.closest('[data-form="lookup"]');
  if (!form) return;
  e.preventDefault();
  const code = $('#join-code').value.trim().toUpperCase();
  G.ui.joinCode = code;
  const g = await lookupGame(code).catch(() => null);
  if (!g) { G.ui.joinGame = null; toast(`No game with the code ${code}`); return render(); }
  G.ui.joinGame = { seats: await seatStatus(code).catch(() => ({})) };
  render();
});
document.addEventListener('keydown', (e) => {
  if (e.target.matches?.('input, textarea, select')) return;
  if (G.state?.phase === 'summer') summer.onKey(e);
});

boot();
