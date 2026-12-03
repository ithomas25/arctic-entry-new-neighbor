// The New Neighbor: entry point, screens and the drag controller.
import { net, configureNet, initNet, hostGame, joinGame, claimSeat, leaveSeat, savedSession, lookupGame, seatStatus, send } from '../ui/net.js';
import { initialState, apply, canPerform, NEIGHBOR, MAX_COMMUNITY, STEPS, STEP_TITLES, STEP_BLURBS, stepName, seatsInGame, playerName, roomView, HOUSE, ENTRY_SQ, sideLen, clampSite, defaultSite } from './model.js';
import * as geo from './geom.js';
import { itemFront, planSVG, elevationSVG, onWall, alongFromU, fmtFt, NEAR_WALL } from './draw.js';
import { AxonView } from './scene.js';
import { showHelp, maybeHelp, rulesHTML, viewHelp, siteHelp } from './help.js';
import { bearFor } from './bear.js';
import { formHTML, readForm, feedbackWorkbook, saveFile } from './feedback.js';
import { loadArchive, saveGame, clearArchive, archiveSummary } from './archive.js';
import { neighborHero } from './art.js';
import { setTerm, termWord } from './term.js';
import { WindView, sitePolys, housePlanPoly, planVector, windTravel, compassSVG, bearingName, bearingWords, exposure, BEARINGS } from './wind.js';

// The offline file sets this: one shared device, everything built in, no internet at all.
const OFFLINE = !!window.AE_OFFLINE;
import { fixtureAxon } from '../ui/axon.js';
import { goHome } from '../home-nav.js';

const $ = (s) => document.querySelector(s);
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const snap = (v) => Math.round(v * 2) / 2;
const WALLS = ['North', 'East', 'South', 'West'];
const WALL_NOTE = ['outside', 'side', 'house', 'side'];

const G = { content: null, state: initialState(), ui: { seat: 0, screen: 'landing', wall: 0, sel: null, rot: 0, local: 2, steps: [...STEPS], feedback: true, fold: { spin: 0, tilt: 0, open: 0, busy: false }, proj: {} }, axon: null };
window.newNeighbor = G; // handy for debugging in the console

// ---------- boot ----------
async function boot() {
  document.body.classList.add('nb');
  try {
    // The offline file carries its content inside it; online it comes from the content folder.
    const load = (u) => (window.AE_CONTENT?.[u] ? Promise.resolve(structuredClone(window.AE_CONTENT[u])) : fetch(u, { cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error(`${u}: ${r.status}`); return r.json(); }));
    const [nb, fixtures] = await Promise.all(['content/v2/neighbor.json', 'content/fixtures.json'].map(load));
    const fl = geo.v2Fixtures(fixtures, nb);
    G.content = { nb, items: Object.fromEntries(nb.items.map((i) => [i.id, i])), fixtures: Object.fromEntries(fl.map((f) => [f.id, f])), fixtureList: fl };
  } catch (e) {
    $('#screen').innerHTML = `<div class="panel"><h2>The game content didn't load</h2><p class="mono small">${esc(e.message)}</p></div>`;
    return;
  }
  G.render = render;
  // The agreement bar lives in the pinned header, in the same spot on every step.
  const ab = document.createElement('div');
  ab.id = 'agreebar';
  $('.pinned').insertBefore(ab, $('#ribbon'));
  configureNet({ root: 'nbgames', hostSeat: NEIGHBOR, initialState, apply, chapterKey: (s) => s.phase, keepSeat: (seat) => seat !== NEIGHBOR });
  render();
  window.addEventListener('beforeunload', (e) => { if (net.mode === 'local' && G.state.phase !== 'setup' && !window.aeLeaving) { e.preventDefault(); e.returnValue = ''; } });
  const ok = await initNet(G.content, (s) => {
    G.state = s ?? initialState();
    if (net.seat != null) G.ui.seat = net.seat;
    render();
  });
  if (ok) {
    const saved = savedSession();
    if (saved) { try { await joinGame(saved.code, saved.seat); toast(`Rejoined game ${saved.code}.`); } catch { /* the game is gone */ } }
    render();
  }
}

// ---------- dispatch ----------
function dispatch(type, payload = {}, seat = G.ui.seat) {
  const a = { type, seat, payload };
  if (net.mode === 'online') {
    const err = canPerform(G.state, a, G.content);
    if (err) { toast(err); return false; }
    send(a);
    // Show the move straight away; the shared log confirms it a moment later.
    const res = apply(G.state, a, G.content);
    if (res.error) { toast(res.error); return false; }
    G.state = res.state; render();
    return true;
  }
  const res = apply(G.state, a, G.content);
  if (res.error) { toast(res.error); return false; }
  G.state = res.state;
  render();
  return true;
}
const role = () => (G.ui.seat === NEIGHBOR ? 'neighbor' : 'community');
// Who runs the game's last steps: the new neighbor, or the lone player in a solo game.
const leads = () => G.ui.seat === NEIGHBOR || G.state.solo;
// This player's own room, from Step 3 on.
const V = () => roomView(G.state, G.ui.seat);

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 3200);
}

// ---------- render ----------
function render() {
  const st = G.state;
  // What this game calls the room. A change rewrites every screen from scratch.
  if (setTerm(st.phase === 'setup' ? G.ui.term : st.term)) $('#screen').dataset.key = '';
  $('#top').innerHTML = topBar();
  $('#tabs').innerHTML = tabs();
  $('#ribbon').innerHTML = ribbon();
  $('#agreebar').innerHTML = agreeStrip();
  const key = screenKey();
  const screen = $('#screen');
  if (screen.dataset.key !== key) {
    G.axon?.dispose(); G.axon = null; G.wind?.dispose(); G.wind = null;
    screen.innerHTML = SCREENS[key.split(':')[0]].skel();
    screen.dataset.key = key;
    SCREENS[key.split(':')[0]].mount?.();
  }
  SCREENS[key.split(':')[0]].update?.();
  document.documentElement.style.setProperty('--pinned-h', `${$('.pinned').offsetHeight}px`);
  // One way to play: Bruno's short version in the corner, and the full guide at each step.
  bearFor(st.phase === 'setup' ? key.split(':')[0] : st.phase === 'goals' || st.phase === 'sort' ? `${st.phase}:${role()}` : st.phase, true);
  if (stepName(st, st.phase) && st.phase !== 'feedback' && (net.mode !== 'online' || net.seat != null)) maybeHelp(st.phase, role(), st.gameId);
}

function screenKey() {
  const st = G.state;
  if (st.phase === 'setup') {
    if (net.mode === 'online') return net.seat === NEIGHBOR ? 'setup:online' : 'waiting';
    // Rebuild the landing and host pages once the shared database answers, so Join and Host light up.
    return { setup: 'setup:local', join: 'join', host: `host:${net.available}` }[G.ui.screen] ?? `landing:${net.available}`;
  }
  if (st.phase === 'goals') return `goals:${role()}`;
  if (st.phase === 'sort') return `sort:${role()}`;
  if (st.phase === 'feedback' && G.ui.peekScore) return 'score';
  if (['orient', 'design', 'place', 'feedback'].includes(st.phase)) return `${st.phase}:${G.ui.seat}`;
  return st.phase;
}

function topBar() {
  const st = G.state;
  const step = stepName(st, st.phase);
  return `<div class="brand" data-raw>${logo()}<span>Arctic Entry</span><span class="nb-sub">The New Neighbor</span></div>
    ${step ? `<span class="phase-chip">${step}</span>` : ''}
    ${net.mode === 'online' ? `<span class="phase-chip">Game <b class="mono">${esc(net.code)}</b>${net.status ? ` · ${esc(net.status)}` : net.connected ? '' : ' · connecting…'}</span>` : ''}
    <span class="spacer"></span>
    <div class="toolbar">
      ${step ? '<button class="small help-q" data-act="help" title="What to do, and how to read the drawings">? Help</button>' : ''}
      <button class="small" data-act="drawings" title="Plans, elevations and axons explained">Drawings</button>
      ${net.mode === 'online' ? '<button class="small ghost" data-act="leave">Leave</button>' : ''}
      <button class="small ghost" data-act="home" title="Back to the page where you choose a version">⌂ Home</button>
    </div>`;
}

const AGREE_PHASES = ['goals', 'sort', 'orient', 'design', 'place'];
function tabs() {
  const st = G.state;
  if (st.phase === 'setup') return '';
  if (net.mode === 'online') return `<span class="you-chip">You are <b>${esc(playerName(st, net.seat))}</b> · ${net.seat === NEIGHBOR ? 'the new neighbor' : 'community'}</span><span class="spacer"></span>${agreeDots()}`;
  if (st.solo) return '';
  return `${seatsInGame(st).map((s) => `<button class="tab ${G.ui.seat === s ? 'active' : ''}" data-act="seat" data-arg="${s}" aria-pressed="${G.ui.seat === s}">
    <span class="who">${esc(playerName(st, s))}${AGREE_PHASES.includes(st.phase) ? `<span class="dot ${st.agree[s] ? 'agreed' : ''}"></span>` : ''}</span><span class="role">${s === NEIGHBOR ? 'New neighbor' : 'Community'}</span></button>`).join('')}
    <span class="spacer"></span><span class="hint tabs-hint">One computer: switch players with these tabs</span>`;
}

function agreeDots() {
  const st = G.state;
  if (!AGREE_PHASES.includes(st.phase)) return '';
  return `<span class="presence">${seatsInGame(st).map((s) => `<span class="${st.agree[s] ? 'on' : ''}" title="${esc(playerName(st, s))}${st.agree[s] ? ' agrees' : ''}">${esc(playerName(st, s)[0])}</span>`).join('')}</span>`;
}

const AGREE_WHAT = {
  goals: 'Agree when these are the goals for the entry.',
  sort: 'Agree when the entry holds the right things.',
  orient: 'Agree when your house and entry are where you want them.',
  design: 'Agree when your room is ready to fill.',
  place: 'Agree when everything in your room has a place.',
};
// One bar, pinned under the player tabs: who agrees, and the buttons. Only the new neighbor
// gets "We all agree", to move everyone on.
function agreeStrip() {
  const st = G.state;
  if (!AGREE_PHASES.includes(st.phase)) return '';
  const me = st.agree[G.ui.seat];
  const n = seatsInGame(st).filter((s) => st.agree[s]).length;
  const own = ['orient', 'design', 'place'].includes(st.phase);
  // Playing alone, there's no one to agree with: just a button to the next step.
  if (st.solo) return `<div class="agree-strip"><span class="as-title">Ready?</span><span class="as-what hint">${AGREE_WHAT[st.phase].replace('Agree when', 'Go on when')}</span><span class="as-btns"><button class="small primary" data-act="agree">Next step →</button></span></div>`;
  return `<div class="agree-strip">
    <span class="as-title">Ready to move on?</span>
    <span class="as-what hint">${AGREE_WHAT[st.phase]} ${own ? `Changing your ${st.phase === 'orient' ? 'setup' : 'room'} takes back your agreement.` : "Any change clears everyone's agreement."}</span>
    <span class="agree-list">${seatsInGame(st).map((s) => `<span class="${st.agree[s] ? 'yes' : ''}" title="${esc(playerName(st, s))}${st.agree[s] ? ' agrees' : ''}">${st.agree[s] ? '✓ ' : ''}${esc(playerName(st, s))}</span>`).join('')}</span>
    <span class="as-count">${n} of ${seatsInGame(st).length}</span>
    <span class="as-btns"><button class="small ${me ? '' : 'primary'}" data-act="agree">${me ? 'Take back' : 'I agree'}</button>
    ${G.ui.seat === NEIGHBOR ? '<button class="small game2" data-act="agreeAll" title="Move everyone on to the next step">We all agree</button>' : ''}</span>
  </div>`;
}

function logo() {
  return '<svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"><path d="M4 12 16 6l12 6-12 6z"/><path d="M4 12v10l12 6V18M28 12v10l-12 6"/><path d="M19 19.5v6" stroke-dasharray="1.5 1.5"/></svg>';
}

// ---------- item helpers ----------
const def = (uid) => geo.itemDef(G.state, G.content, uid);
const catOf = (d) => G.content.nb.categories[d.category] ?? G.content.nb.categories.household;
const goalsOfItem = (uid) => G.state.goals.filter((g) => geo.servesGoal(G.state, g, uid));
const dimsText = (d) => `${d.dims.w}×${d.dims.d}×${d.dims.h} ft`;

function itemCard(uid, { count = 1, compact = false, entry = false } = {}) {
  const d = def(uid), cat = catOf(d), st = G.state;
  const sugg = !d.custom && st.suggested[d.id];
  const goals = goalsOfItem(uid);
  const link = entry ? `<select class="goal-link" data-change="link" data-arg="${uid}" aria-label="Goal this serves"><option value="">Serves… (optional)</option>${st.goals.map((g) => `<option value="${g.id}" ${st.items[uid].goal === g.id ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select>` : '';
  const hang = geo.isHookItem(d) ? ' · hangs on hooks' : '';
  return `<div class="nb-card ${compact ? 'compact' : ''} ${sugg ? 'suggested' : ''} ${G.ui.sel === uid ? 'held' : ''}" data-drag="item" data-arg="${uid}" style="--cat:${cat.color}" title="${esc(d.name)} · ${esc(cat.label)} · ${dimsText(d)}${hang}${sugg ? ' · the new neighbor suggests this' : ''}">
    <span class="art">${itemFront(d, cat, compact ? { maxW: 40, maxH: 40 } : { maxW: 58, maxH: 52 })}</span>
    <span class="nm">${esc(d.name)}${count > 1 ? ` <b class="cnt">×${count}</b>` : ''}</span>
    <span class="meta"><span class="cat-chip">${cat.icon} ${esc(cat.label)}</span>${compact ? '' : ` ${dimsText(d)}`}${sugg && !compact ? ' <span class="sugg-chip">Suggested</span>' : ''}${goals.length && !compact ? `<br><span class="serves">for ${goals.map((g) => esc(g.name)).join(', ')}</span>` : ''}</span>
    ${link}
  </div>`;
}

// ---------- pre-game ----------
const SCREENS = {};
SCREENS.landing = {
  skel: () => `<div class="setup">
    <div class="hero">
      <div>
        <h1>The New Neighbor</h1>
        <p class="lead">A new neighbor is moving to your town from the south. They've never lived in Alaska or used an arctic entryway. They're excited to join your community and its traditions.</p>
        <p>Help them choose what to bring into the entry, design the room, and organize it so they're ready for their first winter.</p>
      </div>
      ${neighborHero('hero-art')}
    </div>
    ${OFFLINE ? `<div class="choice-grid offline-grid">
      ${choiceCard('Play on this device', 'Everyone shares this laptop or tablet and switches players with tabs, or one person plays every part. No internet needed.', '<div class="stack"><button class="primary" data-act="localSetup">Play together</button><button data-act="localSolo">Play on my own</button></div>')}
      <div class="panel choice-card" id="archive-card"></div>
    </div>` : `<div class="choice-grid">
      ${choiceCard('Host a game', 'For the new neighbor. Make a game code, share it, and everyone joins from their own phone or computer.', '<button class="primary" data-act="host">Host as the new neighbor</button>')}
      ${choiceCard('Join a game', 'For community members. Enter the code the new neighbor shares with you.', `<button class="primary" data-act="joinScreen" ${net.available ? '' : 'disabled'}>Join with a code</button>`)}
      ${choiceCard('One computer', 'Everyone shares this screen and switches players with tabs. Or play on your own, with every tool on one screen.', '<div class="stack"><button class="primary" data-act="localSetup">Play together</button><button data-act="localSolo">Play on my own</button></div>')}
    </div>
    ${net.available ? '' : '<p class="notice" style="margin-top:1rem">Hosting and joining work when this page is opened from its claude.ai link by people signed in with access to it. Here, only one-computer play is available.</p>'}`}
    <details class="panel rules" open style="margin-top:1rem"><summary><h2 style="display:inline">How it plays</h2></summary>${rulesHTML()}
      <p class="small"><button class="small" data-act="drawings">How to read the drawings</button></p></details>
  </div>`,
  update: () => { if ($('#archive-card')) $('#archive-card').innerHTML = archiveHTML(); },
};

// What's saved on this device, with the buttons to take it off (offline, this is the only copy).
function archiveHTML() {
  const a = archiveSummary();
  return `<h2>Saved on this device</h2>
    <p class="hint">${a.answers || a.rooms ? `<b>${a.answers}</b> feedback answer${a.answers === 1 ? '' : 's'} and <b>${a.rooms}</b> room score${a.rooms === 1 ? '' : 's'} from <b>${a.games}</b> game${a.games === 1 ? '' : 's'}. They stay here, even with the browser closed, until you clear them.` : 'Nothing yet. Feedback and scores from each game are saved here, on this device, as you play.'}</p>
    <div class="choice-go stack"><button class="primary" data-act="downloadArchive" ${a.answers || a.rooms ? '' : 'disabled'}>⤓ Download everything (.xlsx)</button>
      ${a.answers || a.rooms ? '<button class="ghost small" data-act="clearArchive">Clear saved answers…</button>' : ''}</div>`;
}
// One look for every "choose one" box: same size, title, text, and the button at the bottom.
const choiceCard = (title, text, action) => `<div class="panel choice-card"><h2>${title}</h2><p class="hint">${text}</p><div class="choice-go">${action}</div></div>`;

SCREENS.host = {
  skel: () => `<div class="setup"><div class="panel stack">
    <h2>Host a game</h2>
    <ol class="host-steps"><li><b>Make a game code.</b> It's four letters.</li><li><b>Share it</b> with your community. They open this same link, choose <i>Join a game</i>, and type the code, each on their own phone or computer.</li><li><b>Choose the steps</b> to play while they join.</li><li><b>Start</b> when everyone is in. Every screen moves together.</li></ol>
    <label>Your name (the new neighbor)<input type="text" id="host-name" maxlength="40" value="${esc(G.ui.hostName ?? '')}" placeholder="New neighbor"></label>
    ${net.available ? '' : '<p class="notice">Making a code needs the shared game database, which works when this page is opened from its claude.ai link by people signed in with access. Here you can play on one computer instead.</p>'}
    <div class="row"><button class="primary" data-act="createCode" ${net.available ? '' : 'disabled'}>Make a game code</button>
      ${net.available ? '' : '<button data-act="localSetup">Play on one computer</button>'}
      <button class="ghost" data-act="landing">Back</button></div>
  </div></div>`,
};

SCREENS.join = {
  skel: () => `<div class="setup"><div class="panel stack">
    <h2>Join a game</h2>
    <p class="hint">Ask the new neighbor for their four-letter game code.</p>
    <form class="join-form" data-form="lookup"><label>Game code<input type="text" id="join-code" maxlength="4" autocomplete="off" autocapitalize="characters" class="mono code-input" value="${esc(G.ui.joinCode ?? '')}"></label>
      <label>Your name<input type="text" id="join-name" maxlength="40" autocomplete="off" value="${esc(G.ui.joinName ?? '')}"></label>
      <button class="primary" type="submit">Join</button></form>
    <div id="join-seats"></div>
    <div class="row"><button class="ghost" data-act="landing">Back</button></div>
  </div></div>`,
  update: () => {
    const g = G.ui.joinGame;
    $('#join-seats').innerHTML = g?.full ? `<h3>Every seat is taken</h3><p class="hint">Pick a seat to take it over, if its player left.</p><div class="seats">${Array.from({ length: MAX_COMMUNITY }, (_, k) => k + 1).map((i) => `<button class="seat-card" data-act="claim" data-arg="${i}"><b>Community seat ${i}</b><br><span class="small muted">Take over</span></button>`).join('')}</div>` : '';
  },
};

SCREENS.waiting = {
  skel: () => '<div class="setup"><div class="panel stack" id="wait"></div></div>',
  update: () => {
    const joined = Object.entries(net.seats).filter(([s, by]) => by && Number(s) > 0).map(([s]) => Number(s));
    $('#wait').innerHTML = `<h2>You're in, ${esc(playerName(G.state, net.seat))}</h2><p>Waiting for the new neighbor to start. Keep this page open: it changes for everyone when the game starts.</p>
      <p class="hint">Game <b class="mono">${esc(net.code)}</b></p>
      <h3>Who's here</h3><div class="joined">${[0, ...joined].map((s) => `<span class="tag">${esc(playerName(G.state, s))}${s === net.seat ? ' (you)' : ''}</span>`).join(' ')}</div>`;
  },
};

SCREENS.setup = {
  skel: () => {
    const online = net.mode === 'online';
    const n = G.ui.local;
    return `<div class="setup stack">
      ${online ? `<div class="panel stack code-panel">
        <h2>Share this game code</h2>
        <div class="code-row"><span class="mono code-big" id="code">${esc(net.code)}</span>
          <div class="stack"><button class="primary" data-act="copyCode">Copy the code</button><button data-act="copyInvite">Copy an invitation</button></div></div>
        <p class="hint">Your community opens this same link, chooses <i>Join a game</i> and types the code. Up to ${MAX_COMMUNITY} people can join, each on their own phone or computer.</p>
        <div id="joined"></div>
      </div>` : `<div class="panel stack"><h2>Who is playing?</h2>
        ${G.ui.solo ? `<p class="hint">You're playing on your own, as a member of the community. A new neighbor is moving in from the south: you'll help them by choosing goals, sorting what comes in, and designing and filling an entry for them.</p>
        <label>Your name<input type="text" id="solo-name" value="${esc(G.ui.soloName ?? '')}" maxlength="40" placeholder="Community member"></label>` : `
        <label>The new neighbor's name<input type="text" id="nb-name" value="${esc(G.state.players[0]?.name ?? 'New neighbor')}" maxlength="40"></label>
        <div class="row"><span>Community members</span><div class="stepper"><button data-act="localCount" data-arg="-1" aria-label="Fewer">−</button><span class="num">${n}</span><button data-act="localCount" data-arg="1" aria-label="More">+</button></div></div>
        <div class="seats">${Array.from({ length: n }, (_, k) => `<label class="seat-card"><span class="small muted">Community ${k + 1}</span><input type="text" id="cm-${k + 1}" value="${esc(G.ui.names?.[k + 1] ?? `Neighbor ${k + 1}`)}" maxlength="40"></label>`).join('')}</div>`}</div>`}
      <div class="panel stack" data-raw><h2>What do you call it?</h2>
        <p class="hint">The room between outside and the house has many names. The game uses yours everywhere.</p>
        <div class="term-grid" id="term-grid"></div></div>
      <div class="panel stack"><label>Where are you playing? <span class="hint">(optional: it labels this game's feedback and scores)</span><input type="text" id="place" maxlength="80" value="${esc(G.ui.place ?? '')}" placeholder="e.g. Kotzebue community hall"></label></div>
      <div class="panel stack"><h2>Steps for this session</h2>
        <p class="hint">Choose the exercises to play. The game fills in any step you leave out, so the later steps still have something to work with. The score is always last.</p>
        <div class="step-grid" id="step-grid"></div>
        <p class="small" id="step-count"></p></div>
      <div class="panel row start-row"><button class="primary" data-act="start" id="start-btn">Start the game</button>
        ${online ? '<span class="hint" id="start-hint"></span>' : ''}
        <span class="spacer"></span><button class="ghost" data-act="${online ? 'leave' : 'landing'}">Back</button></div>
    </div>`;
  },
  update: () => {
    const el = $('#joined');
    const joined = Object.entries(net.seats).filter(([s, by]) => by && Number(s) > 0);
    if (el) el.innerHTML = `<h3>Joined so far</h3><div class="joined">${joined.map(([s]) => `<span class="tag">${esc(playerName(G.state, Number(s)))}</span>`).join(' ') || '<span class="hint">Nobody yet. Share the code.</span>'}</div>`;
    const sg = $('#step-grid');
    sg.innerHTML = [...STEPS.map((s, i) => {
      const on = G.ui.steps.includes(s);
      return `<button class="step-card ${on ? 'on' : ''}" data-act="toggleStep" data-arg="${s}" aria-pressed="${on}"><span class="step-check">${on ? '✓' : ''}</span><span class="step-n">Step ${i + 1}</span><b>${STEP_TITLES[s]}</b><span class="hint">${STEP_BLURBS[s]}</span></button>`;
    }), `<div class="step-card fixed"><span class="step-check">✓</span><span class="step-n">Step ${G.ui.steps.length + 1}</span><b>${STEP_TITLES.score}</b><span class="hint">Every player's room gets its own score. Always played.</span></div>`,
    `<button class="step-card ${G.ui.feedback ? 'on' : ''}" data-act="toggleFeedback" aria-pressed="${G.ui.feedback}"><span class="step-check">${G.ui.feedback ? '✓' : ''}</span><span class="step-n">After the score</span><b>Feedback form</b><span class="hint">Everyone fills out a short form. You download the answers as a spreadsheet.</span></button>`].join('');
    const tm = G.ui.term ?? { key: 'entryway' };
    $('#term-grid').innerHTML = [['entryway', 'Arctic entryway'], ['porch', 'Arctic porch']].map(([k, label]) => `<button class="mode-card ${tm.key === k ? 'on' : ''}" data-act="pickTerm" data-arg="${k}" aria-pressed="${tm.key === k}"><b>${label}</b></button>`).join('')
      + `<label class="mode-card ${tm.key === 'custom' ? 'on' : ''}"><b>Your own word</b><input type="text" id="term-word" data-change="termWord" maxlength="30" placeholder="e.g. mudroom, qanisaq" value="${esc(tm.key === 'custom' ? tm.word : '')}"></label>`;
    $('#step-count').textContent = `${G.ui.steps.length} of ${STEPS.length} steps, plus the score${G.ui.feedback ? ' and the feedback form' : ''}.`;
    if (net.mode === 'online') {
      $('#start-btn').disabled = !joined.length || !G.ui.steps.length;
      $('#start-hint').textContent = joined.length ? `${joined.length} community member${joined.length > 1 ? 's' : ''} ready` : 'Waiting for at least one person to join';
    } else $('#start-btn').disabled = !G.ui.steps.length;
  },
};

// ---------- step 1: goals ----------
// Every goal uses one card, wherever it is: suggested, personal, written by a player, or chosen.
function goalCard(g, { chosen = false } = {}) {
  const nb = G.content.nb, st = G.state;
  const cat = nb.categories[g.category];
  const kind = chosen ? nb.goalKinds[g.kind] : null;
  const icon = g.src === 'custom' ? nb.goalKinds[g.kind].icon : g.src === 'personal' ? '✦' : cat?.icon ?? '•';
  // A goal keeps its own colour wherever it is; a chosen goal's body is shaded by its kind.
  const stripe = g.src === 'custom' ? nb.goalKinds[g.kind].color : cat?.color ?? '#E79AB4';
  const kit = (g.items ?? []).map((i) => esc(G.content.items[i]?.name ?? i)).join(' · ');
  const by = chosen ? `<span class="gc-by">Added by ${esc(playerName(st, g.by))}${g.edited ? ' · edited' : ''}</span>` : '';
  const body = `<span class="gc-icon" aria-hidden="true">${esc(icon)}</span>
    <span class="gc-body"><b class="gc-name">${esc(g.name)}</b>${g.blurb ? `<span class="gc-blurb">${esc(g.blurb)}</span>` : ''}${kit ? `<span class="gc-kit">${kit}</span>` : ''}${by}</span>`;
  if (!chosen) return `<button class="goal-card" data-act="pickGoal" data-arg="${g.id}" style="--goal:${stripe}" title="Add to your goals">${body}<span class="gc-foot"><span class="gc-add">+ Add</span></span></button>`;
  const mine = G.ui.seat === NEIGHBOR || g.by === G.ui.seat;
  const editable = G.ui.seat === NEIGHBOR;
  const kindable = G.ui.seat === NEIGHBOR;
  return `<div class="goal-card chosen k-${g.kind}" style="--goal:${stripe}">
    ${editable ? `<button class="gc-edit" data-act="editGoal" data-arg="${g.id}" title="Click to edit the wording">${body}</button>` : `<div class="gc-edit">${body}</div>`}
    <span class="gc-foot">
      <button class="small kind-chip k-${g.kind}" data-act="goalKind" data-arg="${g.id}" ${kindable ? '' : 'disabled'} title="${kindable ? 'Switch between a new neighbor goal and a community goal' : kind.label}">${kind.icon} ${kind.short}</button>
      <span class="spacer"></span>
      ${mine ? `<button class="small ghost" data-act="removeGoal" data-arg="${g.id}" aria-label="Remove ${esc(g.name)}" title="Remove">✕</button>` : ''}
    </span></div>`;
}

const kindToggle = (name, on) => {
  const k = G.content.nb.goalKinds;
  return `<div class="seg kind-seg" role="radiogroup" aria-label="Whose goal">${Object.entries(k).map(([key, v]) => `<button type="button" class="k-${key} ${on === key ? 'on' : ''}" data-act="${name}" data-arg="${key}" role="radio" aria-checked="${on === key}">${v.icon} ${v.short}</button>`).join('')}</div>`;
};

SCREENS.goals = {
  skel: () => {
    const neighbor = role() === 'neighbor';
    return `<div class="nb-goals">
      <section class="stack">
        <div class="panel stack"><h2>Your goals</h2><p class="hint">Shared by everyone in the game. ${neighbor ? 'Click a goal to edit its wording.' : 'The new neighbor can edit the wording.'}</p>
          ${G.state.solo ? `<div class="goal-fields solo"><div><h3 class="field-h k-community">${G.content.nb.goalKinds.community.icon} Goals for your new neighbor's entry</h3><div class="goal-grid" id="chosen-community"></div></div></div></div>` : `<div class="goal-fields"><div><h3 class="field-h k-neighbor">${G.content.nb.goalKinds.neighbor.icon} New neighbor goals</h3><div class="goal-grid" id="chosen-neighbor"></div></div>
            <div><h3 class="field-h k-community">${G.content.nb.goalKinds.community.icon} Community goals</h3><div class="goal-grid" id="chosen-community"></div></div></div></div>`}
        <div class="panel stack"><h2>Suggested goals</h2><p class="hint">Click one to add it to your goals.</p><div class="goal-grid" id="suggested"></div></div>
        <div class="panel stack"><h2>Personal goals</h2><p class="hint">Goals only one household would have. They show a non-traditional use for the space.</p><div class="goal-grid" id="personal"></div></div>
      </section>
      <section class="stack">
        <div class="panel stack"><h2>Write your own goal</h2>
          <div class="own-goal">
            <form class="stack" data-form="addGoal"><label>Goal<input type="text" id="goal-name" maxlength="90" placeholder="e.g. Somewhere to wax my skis"></label>
              <label>Why it matters (optional)<input type="text" id="goal-blurb" maxlength="240"></label>
              <div class="stack" id="kind-wrap"><span class="small">Whose goal is it?</span><div id="kind-pick"></div></div>
              <div class="row"><button class="primary" type="submit">Add goal</button></div></form>
            ${G.state.solo ? '' : '<aside class="prompts" id="prompts"></aside>'}
          </div></div>
      </section>
      ${neighbor ? `<section class="panel stack prompt-admin"><h2>Prompts for your community</h2><p class="hint">Questions or ideas to get your community writing goals. They appear beside everyone's goal box.</p>
        <form class="row" data-form="addPrompt"><input type="text" id="prompt-text" maxlength="200" placeholder="e.g. What do you wish your first entry had?" aria-label="Prompt"><button type="submit">Add prompt</button></form>
        <ul class="prompt-list" id="prompt-list"></ul></section>` : ''}
    </div>`;
  },
  update: () => {
    const st = G.state, nb = G.content.nb;
    const chosen = new Set(st.goals.map((g) => g.id));
    for (const k of ['neighbor', 'community'].filter((x) => document.getElementById(`chosen-${x}`))) {
      const list = st.goals.filter((g) => g.kind === k);
      $(`#chosen-${k}`).innerHTML = list.length ? list.map((g) => goalCard(g, { chosen: true })).join('') : `<p class="hint empty-field">No ${k === 'neighbor' ? 'new neighbor' : 'community'} goals yet.</p>`;
    }
    const left = (arr, src) => arr.filter((g) => !chosen.has(g.id)).map((g) => goalCard({ ...g, src }));
    const sug = left(nb.goals, 'list'), per = left(nb.personal, 'personal');
    $('#suggested').innerHTML = sug.join('') || '<p class="hint">All of them are in your goals.</p>';
    $('#personal').innerHTML = per.join('') || '<p class="hint">All of them are in your goals.</p>';
    G.ui.goalKind ??= {};
    const myKind = G.ui.goalKind[G.ui.seat] ?? (G.ui.seat === NEIGHBOR ? 'neighbor' : 'community');
    if (G.ui.seat === NEIGHBOR) $('#kind-pick').innerHTML = kindToggle('pickKind', myKind);
    else $('#kind-wrap').innerHTML = `<span class="kind-chip k-community fixed-kind">${nb.goalKinds.community.icon} Your goals are community goals</span>`;
    if ($('#prompts')) $('#prompts').innerHTML = `<h3>Prompts from ${esc(playerName(st, 0))}</h3>${st.prompts.length ? `<ul>${st.prompts.map((q) => `<li>${esc(q.text)}</li>`).join('')}</ul>` : `<p class="hint">${role() === 'neighbor' ? 'Add prompts at the bottom of this page.' : 'None yet.'}</p>`}`;
    if ($('#prompt-list')) $('#prompt-list').innerHTML = st.prompts.map((q) => `<li><span>${esc(q.text)}</span><button class="small ghost" data-act="removePrompt" data-arg="${q.id}" aria-label="Remove prompt">✕</button></li>`).join('') || '<li class="hint">No prompts yet.</li>';
  },
};

function editGoalDialog(id) {
  const g = G.state.goals.find((x) => x.id === id);
  if (!g) return;
  const dlg = $('#dialog');
  dlg.innerHTML = `<form method="dialog" class="stack">
    <h2>Edit this goal</h2><p class="hint">Change the wording to reflect what your community said.</p>
    <label>Goal<input type="text" id="eg-name" maxlength="90" value="${esc(g.name)}" required></label>
    <label>Why it matters<textarea id="eg-blurb" maxlength="240">${esc(g.blurb)}</textarea></label>
    <div class="row"><button class="primary" value="ok">Save</button><button value="cancel" formnovalidate>Cancel</button></div></form>`;
  dlg.showModal();
  dlg.querySelector('form').addEventListener('submit', (e) => {
    if (e.submitter?.value !== 'ok') return;
    dispatch('editGoal', { id, name: $('#eg-name').value, blurb: $('#eg-blurb').value });
  });
}

// ---------- step 2: sort ----------
function goalsBrief() {
  const st = G.state, k = G.content.nb.goalKinds;
  const list = (kind) => st.goals.filter((g) => g.kind === kind);
  const li = (g) => `<li><b>${esc(g.name)}</b>${g.items.length ? ` <span class="small muted">${g.items.map((i) => esc(G.content.items[i].name)).join(', ')}</span>` : ''}</li>`;
  return `<div class="panel stack"><h3>The goals</h3><div class="goal-fields compact">
    <div><h4 class="field-h k-neighbor">${k.neighbor.icon} New neighbor goals</h4><ul class="chosen">${list('neighbor').map(li).join('') || '<li class="hint">None</li>'}</ul></div>
    <div><h4 class="field-h k-community">${k.community.icon} Community goals</h4><ul class="chosen">${list('community').map(li).join('') || '<li class="hint">None</li>'}</ul></div></div></div>`;
}

SCREENS.sort = {
  skel: () => `<div class="nb-sort-head" id="sort-head"></div>
    <div class="nb-sort">
      <section class="col" data-drop="outside"><header><h2>Outside</h2><span class="hint">Yard, shed and truck</span></header><div class="col-body" id="col-outside"></div></section>
      <section class="col entry" data-drop="entry"><header><h2>Arctic entry</h2><span class="hint" id="entry-sum"></span></header><div class="col-body" id="col-entry"></div></section>
      <section class="col" data-drop="inside"><header><h2>Inside</h2><span class="hint">The house</span></header><div class="col-body" id="col-inside"></div></section>
    </div>
    <div class="sort-bottom">
      <section class="col none" data-drop="none"><header><h2>Not applicable</h2><span class="hint">Things that don't belong anywhere: drag them here</span></header><div class="col-body" id="col-none"></div></section>
      <section class="panel stack add-box"><h2>Add an item</h2><p class="hint">Something missing? Give it a name, a size and a category. It shows up where you choose, ready to drag like any other.</p><button class="primary" data-act="addItemDlg">+ Add an item</button></section>
    </div>
    <div class="grid-sort-foot" id="sort-foot"></div>`,
  update: () => {
    const st = G.state, nb = G.content.nb;
    const neighbor = role() === 'neighbor';
    const by = { outside: [], inside: [], entry: [], none: [] };
    for (const it of Object.values(st.items)) (by[it.where] ?? by.none).push(it.uid);
    const groupCol = (uids, entry, emptyText) => {
      const cats = Object.keys(nb.categories);
      const groups = new Map();
      for (const u of uids) {
        const d = def(u);
        const k = entry ? u : d.custom ? u : d.id;
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k).push(u);
      }
      const list = [...groups.values()].sort((a, b) => cats.indexOf(def(a[0]).category) - cats.indexOf(def(b[0]).category) || def(a[0]).name.localeCompare(def(b[0]).name));
      if (!list.length) return `<p class="hint empty">${emptyText}</p>`;
      return list.map((g) => itemCard(g[0], { count: g.length, entry })).join('');
    };
    $('#col-outside').innerHTML = groupCol(by.outside, false, 'Nothing here.');
    $('#col-inside').innerHTML = groupCol(by.inside, false, 'Nothing here.');
    $('#col-entry').innerHTML = groupCol(by.entry, true, 'Drag things here that belong in the entry.');
    $('#col-none').innerHTML = groupCol(by.none, false, 'Nothing here yet.');
    const v = by.entry.reduce((a, u) => a + geo.vol(def(u).dims), 0);
    $('#entry-sum').textContent = `${by.entry.length} things · ${Math.round(v)} ft³`;
    $('#sort-head').innerHTML = `<div class="row">${neighbor
      ? '<span class="notice">Your community decides what goes where. Suggest the things that matter for your goals: suggested items turn gold for everyone.</span>'
      : `<span class="hint">Drag things between the areas, or tap one and then tap an area.${st.solo ? '' : ' Gold items are the new neighbor\'s suggestions.'}</span>`}</div>`;
    let left = goalsBrief();
    if (neighbor) {
      const inEntry = new Set(by.entry.map((u) => st.items[u].id));
      const ids = [...new Set(st.goals.flatMap((g) => g.items))];
      const sugg = [...ids];
      for (const it of nb.items) if (!ids.includes(it.id) && !inEntry.has(it.id) && sugg.length < 40) sugg.push(it.id);
      left = `<div class="panel stack"><h3>Suggestions</h3><p class="hint">Items for your goals first, then other things you might want. Press one to suggest it: it turns gold on everyone's screen.</p>
        <div class="sugg">${sugg.map((id) => { const d = G.content.items[id]; const cat = nb.categories[d.category]; const inE = inEntry.has(id); return `<button class="small sugg-btn ${st.suggested[id] ? 'on' : ''}" data-act="suggest" data-arg="${id}" style="--cat:${cat.color}" aria-pressed="${!!st.suggested[id]}" ${inE ? 'title="Already in the entry"' : ''}>${esc(d.name)}${inE ? ' ✓' : ''}</button>`; }).join('')}</div></div>${goalsBrief()}`;
    }
    $('#sort-foot').innerHTML = `<div class="stack">${left}</div>`;
  },
};

function addItemDialog() {
  const nb = G.content.nb;
  const dlg = $('#dialog');
  const M = nb.sizes.M;
  dlg.innerHTML = `<form method="dialog" class="stack add-item" data-form="addItem">
    <h2>Add an item</h2>
    <label>Name<input type="text" id="ai-name" maxlength="40" required></label>
    <fieldset class="dims"><legend>Size in feet</legend>
      <div class="row size-presets">${Object.entries(nb.sizes).map(([k, s]) => `<button type="button" class="small" data-size="${k}">${k}</button>`).join('')}</div>
      <div class="cols3"><label>Width<input type="number" id="ai-w" min="0.25" max="8" step="0.25" value="${M.w}"></label><label>Depth<input type="number" id="ai-d" min="0.25" max="8" step="0.25" value="${M.d}"></label><label>Height<input type="number" id="ai-h" min="0.25" max="8" step="0.25" value="${M.h}"></label></div></fieldset>
    <div class="cols"><label>Category<select id="ai-cat">${Object.entries(nb.categories).map(([k, c]) => `<option value="${k}">${c.icon} ${esc(c.label)}</option>`).join('')}</select></label>
      <label>How it's kept<select id="ai-store"><option value="floor">On the floor</option><option value="shelf">On a shelf</option><option value="wall">Hung on a wall or hooks</option><option value="freezer">In a freezer</option></select></label>
      <label>Put it<select id="ai-where"><option value="entry">In the arctic entry</option><option value="outside">Outside</option><option value="inside">Inside</option><option value="none">Not applicable</option></select></label>
      <label>Serves goal<select id="ai-goal"><option value="">None</option>${G.state.goals.map((g) => `<option value="${g.id}">${esc(g.name)}</option>`).join('')}</select></label></div>
    <label class="row"><input type="checkbox" id="ai-wet" style="width:20px;height:20px"> It comes in wet or snowy</label>
    <div class="row"><button class="primary" value="ok">Add</button><button value="cancel" formnovalidate>Cancel</button></div>
  </form>`;
  dlg.showModal();
  dlg.querySelectorAll('[data-size]').forEach((b) => b.addEventListener('click', () => { const s = nb.sizes[b.dataset.size]; $('#ai-w').value = s.w; $('#ai-d').value = s.d; $('#ai-h').value = s.h; }));
  dlg.querySelector('form').addEventListener('submit', (e) => {
    if (e.submitter?.value !== 'ok') return;
    dispatch('addItem', { name: $('#ai-name').value, w: $('#ai-w').value, d: $('#ai-d').value, h: $('#ai-h').value, category: $('#ai-cat').value, store: $('#ai-store').value, where: $('#ai-where').value, goal: $('#ai-goal').value || null, wet: $('#ai-wet').checked });
  });
}

// ---------- orient: storms, the house and where the entry sits ----------
const siteOf = (seat = G.ui.seat) => G.state.sites?.[seat] ?? defaultSite();
const T_WALL = 0.35;
const SITE_VIEW = 38; // feet from the middle to each edge of the site drawing

// Wind over a drawing: canvas pixels follow the SVG's viewBox, measured each frame.
function windScene(svg, canvas, obstacles, dir) {
  const vb = svg.viewBox.baseVal;
  return {
    dir, obstacles, bounds: { x0: vb.x, y0: vb.y, x1: vb.x + vb.width, y1: vb.y + vb.height },
    measure: () => {
      const r = svg.getBoundingClientRect(), c = canvas.getBoundingClientRect();
      const k = Math.min(r.width / vb.width, r.height / vb.height);
      const ox = r.left - c.left + (r.width - vb.width * k) / 2, oy = r.top - c.top + (r.height - vb.height * k) / 2;
      return (x, y) => [ox + (x - vb.x) * k, oy + (y - vb.y) * k];
    },
  };
}

// The outside door and the storm: what it costs, in words.
function doorText(sc) {
  const nb = G.content.nb, storm = bearingWords(G.state.storm ?? 0);
  if (!sc.doorWind) return '';
  return {
    lee: `✓ The outside door faces away from the storms from ${storm}: no points lost.`,
    side: `◐ The outside door is side-on to the storms from ${storm}: −${nb.points.sideDoor} point. Wind sweeps snow past it.`,
    storm: `✕ The outside door faces into the storms from ${storm}: −${nb.points.stormDoor} points. Snow drifts against it and blows in. Move it to another wall.`,
  }[sc.doorWind];
}
const doorClass = (sc) => (sc.doorWind === 'lee' ? 'pass' : sc.doorWind === 'storm' ? 'fail' : '');

const exposureText = (site, storm) => ({
  lee: `✓ Your entry is on the lee side, out of the wind from ${bearingWords(storm)}. Its door will be sheltered.`,
  storm: `✕ Your entry faces the storms from ${bearingWords(storm)}. Snow will drift against its door.`,
  side: `◐ Your entry is side-on to the storms from ${bearingWords(storm)}. Wind will sweep past its door.`,
})[exposure(site, storm)];

function siteSVG(site) {
  const V = SITE_VIEW, { house, entry, anchor } = sitePolys(site);
  const pts = (p) => p.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
  let g = `<rect x="${-V}" y="${-V}" width="${2 * V}" height="${2 * V}" fill="#D6EBEF"/>`;
  for (let k = -V + 4; k < V; k += 4) g += `<line x1="${k}" y1="${-V}" x2="${k}" y2="${V}" stroke="#C3DCE2" stroke-width=".12"/><line x1="${-V}" y1="${k}" x2="${V}" y2="${k}" stroke="#C3DCE2" stroke-width=".12"/>`;
  g += `<polygon points="${pts(house)}" fill="#FBD8CE" stroke="#1E1E1E" stroke-width=".5"/>`;
  g += `<text x="0" y="1" font-size="2.6" text-anchor="middle" fill="#9A5548" letter-spacing=".2" transform="rotate(${site.rot} 0 0)">HOUSE</text>`;
  g += `<g class="site-entry" data-drag="siteEntry"><polygon points="${pts(entry)}" fill="#fff" stroke="#1E1E1E" stroke-width=".5"/>
    <text x="${((entry[0][0] + entry[2][0]) / 2).toFixed(2)}" y="${((entry[0][1] + entry[2][1]) / 2 + 0.7).toFixed(2)}" font-size="${Math.min(1.8, 12 / Math.max(5, termWord().length))}" text-anchor="middle" fill="#1E1E1E">${esc(termWord().toUpperCase())}</text><title>Drag along the house to move the entry</title></g>`;
  g += `<circle cx="${anchor[0].toFixed(2)}" cy="${anchor[1].toFixed(2)}" r=".6" fill="#1E1E1E"/>`;
  // the turning handle sits off the house's corner
  const a = site.rot * Math.PI / 180, c = [HOUSE.w / 2 + 3, -HOUSE.d / 2 - 3];
  const h = [c[0] * Math.cos(a) - c[1] * Math.sin(a), c[0] * Math.sin(a) + c[1] * Math.cos(a)];
  g += `<g class="site-rot" data-drag="siteRot"><circle cx="${h[0].toFixed(2)}" cy="${h[1].toFixed(2)}" r="2.4" fill="#F15C55"/><text x="${h[0].toFixed(2)}" y="${(h[1] + 1.1).toFixed(2)}" font-size="3" text-anchor="middle" fill="#fff">⟳</text><title>Drag to turn the house</title></g>`;
  return `<svg class="site-svg" viewBox="${-V} ${-V} ${2 * V} ${2 * V}" font-family="IBM Plex Sans, sans-serif">${g}</svg>`;
}

SCREENS.orient = {
  skel: () => `<div class="grid2 nb-orient">
    <div class="stack">
      <div class="howto" role="note"><b>Set up the site:</b>
        <span><i class="hi">◎</i> choose where storms come from</span>
        <span><i class="hi rot">⟳</i> drag the coral handle to turn the house</span>
        <span><i class="hi dash"></i> drag the entry along the house walls</span></div>
      <div class="field-wrap"><button class="view-q" data-act="viewHelp" data-arg="site" aria-label="What is this drawing, and how do I use it?">?</button>
        <div class="sheet site-host" id="site-host"></div><canvas class="wind-canvas" id="wind"></canvas><div class="compass-wrap" id="compass"></div></div>
      <div class="ghost-msg" id="msg"></div></div>
    <aside class="stack" id="orient-side"></aside>
  </div>`,
  mount: () => { G.wind = new WindView($('#wind')); },
  update: () => {
    drawSite();
    const st = G.state, site = siteOf();
    $('#orient-side').innerHTML = `<div class="panel stack">
        <h3>Where do your storms come from?</h3>
        <p class="hint">Everyone shares this: it's your community's weather. The moving blue lines show the wind; the calm area behind a building is its <b>lee</b>.</p>
        <div class="bearing-grid">${BEARINGS.map((b, i) => `<button class="small ${bearingName(st.storm) === b ? 'on' : ''}" data-act="storm" data-arg="${i * 45}">${b}</button>`).join('')}</div>
        <label class="small">Fine-tune: <b class="num">${st.storm}°</b><input type="range" min="0" max="355" step="5" value="${st.storm}" data-change="stormFine" aria-label="Storm direction in degrees"></label></div>
      <div class="panel stack"><h3>Your house and entry</h3>
        <p class="hint">Turn the house to match yours, then slide the entry along its walls to where it fits best.</p>
        <div class="row"><button class="small" data-act="turn" data-arg="-15">⟲ Turn left</button><button class="small" data-act="turn" data-arg="15">Turn right ⟳</button><span class="num small">${site.rot}°</span></div>
        <div class="row"><button class="small" data-act="slide" data-arg="-2">◀ Slide</button><button class="small" data-act="slide" data-arg="2">Slide ▶</button><button class="small" data-act="nextSide">Next wall ↻</button></div>
        <p class="${exposure(site, st.storm) === 'lee' ? 'pass' : exposure(site, st.storm) === 'storm' ? 'fail' : ''}">${exposureText(site, st.storm)}</p>
        <p class="hint">In the next step the plan turns so the house is at the bottom. The wind and compass come with it.</p></div>`;
  },
};

function drawSite(preview = null) {
  const st = G.state, site = preview ?? siteOf();
  $('#site-host').innerHTML = siteSVG(site);
  const { house, entry } = sitePolys(site);
  G.wind?.set(windScene($('#site-host svg'), $('#wind'), [house, entry], windTravel(st.storm)));
  $('#compass').innerHTML = compassSVG({ storm: st.storm });
}

// Pointer → the site in feet, and the nearest house wall and spot along it.
function siteFromPointer(e, site) {
  const p = svgPoint($('#site-host svg'), e);
  const a = -site.rot * Math.PI / 180;
  const x = p.x * Math.cos(a) - p.y * Math.sin(a), y = p.x * Math.sin(a) + p.y * Math.cos(a);
  const w = HOUSE.w / 2, d = HOUSE.d / 2;
  const opts = [
    { side: 0, t: x + w, dist: Math.abs(y + d) }, { side: 1, t: y + d, dist: Math.abs(x - w) },
    { side: 2, t: w - x, dist: Math.abs(y - d) }, { side: 3, t: d - y, dist: Math.abs(x + w) },
  ];
  const best = opts.sort((m, n) => m.dist - n.dist)[0];
  return { p, local: [x, y], ...best };
}

// ---------- step 3: design ----------
SCREENS.design = {
  skel: () => `<div class="grid2 nb-design">
    <div class="stack">
      <div class="howto" role="note"><b>You can change this room:</b>
        <span><i class="hi grip">▲</i> drag a coral arrow to resize it</span>
        <span><i class="hi dash"></i> drag a door or window to move it</span>
        <span><i class="hi">＋</i> add a window, shelves, hooks and more from the toolbar</span>
        <span><i class="hi lock">⌂</i> the house wall stays put</span></div>
      <div class="field-wrap"><button class="view-q" data-act="viewHelp" data-arg="plan" aria-label="What is this drawing, and how do I use it?">?</button><div class="sheet plan-host" id="plan-host"></div><canvas class="wind-canvas" id="wind"></canvas><div class="compass-wrap" id="compass"></div></div>
      <div class="ghost-msg" id="msg"></div></div>
    <aside class="stack"><div class="sheet view3d" id="axon"></div><div id="proj"></div><div id="design-info"></div></aside>
  </div>`,
  mount: () => { G.axon = new AxonView($('#axon')); G.wind = new WindView($('#wind')); },
  update: () => {
    const st = V();
    drawDesignPlan();
    G.axon.setActiveWall(null);
    G.axon.update(st, G.content, G.content.nb);
    const p = geo.passage(st, G.content, G.content.nb.room);
    const r = st.room;
    $('#proj').innerHTML = projPanel();
    $('#design-info').innerHTML = `<div class="panel stack">
      <h3>${G.ui.seat === NEIGHBOR || net.mode === 'online' || G.state.solo ? 'Your room' : `${esc(playerName(G.state, G.ui.seat))}'s room`}</h3>
      <p class="num">${fmtFt(r.W)} × ${fmtFt(r.D)} × ${fmtFt(r.H)} high · ${Math.round(r.W * r.D * r.H)} ft³</p>
      <div class="stack"><span class="small">Walls</span><div class="seg ins-seg"><button class="${r.insulated ? '' : 'on'}" data-act="insulate" data-arg="0">❄ Not insulated</button><button class="${r.insulated ? 'on' : ''}" data-act="insulate" data-arg="1">♨ Insulated</button></div>
        <p class="hint">${r.insulated ? 'Insulated: the entry is warm like the house.' : 'Not insulated: the entry is as cold as outside.'}</p></div>
      <p class="${p.open ? 'pass' : 'fail'}">${p.open ? `✓ The passage between the doors is open (${p.lengthFt.toFixed(1)} ft long).` : '✕ The passage between the doors is blocked. Keep a 2.5 ft path clear.'}</p>
      <p class="hint">${entrySummary()} The bottom wall is the house wall: it stays put.</p>
      <p class="small">${exposureText(siteOf(), G.state.storm)}</p>
      <p class="small ${doorClass(geo.score(st, G.content, G.content.nb))}">${doorText(geo.score(st, G.content, G.content.nb))}</p>
      <div class="row"><button data-act="autoDesign">Lay out my room for me</button></div>
      ${role() === 'neighbor' ? `<div class="notice stack"><b>Opt out of designing</b><p class="small">The game sets up shelves, freezers, hooks and benches to fit what came into the entry in every room nobody has started, and moves everyone to the next step. Nothing is placed in them yet.</p><button data-act="optOutDesign">Opt out: lay it out for us</button></div>` : ''}
    </div>`;
  },
};

// The projected volume score beside the axon, and how much the last change moved it.
function projPanel() {
  const st = V(), seat = G.ui.seat;
  const pr = geo.projectedScore(st, G.content, G.content.nb);
  const key = JSON.stringify([st.room.W, st.room.D, st.room.fixtures.length, st.room.doors, st.room.windows, st.room.fixtures]);
  const rec = G.ui.proj[seat];
  if (!rec) G.ui.proj[seat] = { key, value: pr.volumeScore, delta: null };
  else if (rec.key !== key) G.ui.proj[seat] = { key, value: pr.volumeScore, delta: pr.volumeScore - rec.value };
  const d = G.ui.proj[seat].delta;
  return `<div class="panel stack proj">
    <div class="proj-row"><span><span class="hint">Projected volume score</span><br><b class="num big-num">${pr.volumeScore} ft³</b></span>
      ${d != null && d !== 0 ? `<span class="delta ${d < 0 ? 'better' : 'worse'}">${d < 0 ? '▼' : '▲'} ${Math.abs(d)} ft³<br><span class="small">${d < 0 ? 'better' : 'worse'} after your last change</span></span>` : '<span class="hint small">Change a wall to see how the score moves.</span>'}</div>
    <p class="hint small">If everything coming in fits: ${Math.round(pr.used)} ft³ of fixtures and things for ${Math.round(pr.usable)} ft³ of storage space. Closer to zero is better.</p></div>`;
}

function entrySummary() {
  const uids = Object.keys(G.state.items).filter((u) => G.state.items[u].where === 'entry');
  const v = uids.reduce((a, u) => a + geo.vol(def(u).dims), 0);
  return `${uids.length} things are coming into the entry, ${Math.round(v)} ft³ in all.`;
}

function drawDesignPlan(preview = null) {
  const st = V();
  const s = preview?.room ? { ...st, room: preview.room } : st;
  const p = geo.passage(s, G.content, G.content.nb.room);
  const site = siteOf(), housePoly = housePlanPoly(site, s.room.W, s.room.D + T_WALL);
  $('#plan-host').innerHTML = planSVG(s, G.content, G.content.nb, { route: p.route, routeOk: p.open, wallHandles: true, selected: G.ui.sel, ghost: preview?.ghost, hide: preview?.hide, housePoly });
  const svg = $('#plan-host svg');
  // The storm wind and a compass, turned to match the plan (house at the bottom). Shown, not set, here.
  const room = [[-T_WALL, -T_WALL], [s.room.W + T_WALL, -T_WALL], [s.room.W + T_WALL, s.room.D + T_WALL], [-T_WALL, s.room.D + T_WALL]];
  G.wind?.set(windScene(svg, $('#wind'), [room, housePoly], planVector(site, windTravel(G.state.storm))));
  $('#compass').innerHTML = compassSVG({ north: planVector(site, [0, -1]), storm: G.state.storm });
  svg.querySelectorAll('.pfix').forEach((el) => { el.setAttribute('data-drag', 'fixture'); el.setAttribute('data-arg', el.dataset.uid); });
  svg.querySelectorAll('.wall-handle').forEach((el) => { el.setAttribute('data-drag', 'wall'); el.setAttribute('data-arg', el.dataset.wall); });
  svg.querySelectorAll('.opening').forEach((el) => { el.setAttribute('data-drag', 'opening'); el.setAttribute('data-arg', el.dataset.ref); });
  if (preview?.msg != null) setMsg(preview.msg, preview.ok);
  else if (G.ui.pendingFix) setMsg(`Tap the plan to put the ${G.content.fixtures[G.ui.pendingFix].name.toLowerCase()} there.`, null);
}

function setMsg(text, ok) {
  const m = $('#msg');
  if (!m) return;
  m.textContent = text ?? '';
  m.className = `ghost-msg ${ok === false ? 'bad' : ok ? 'ok' : ''}`;
}

const svgPoint = (svg, e) => { const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(svg.getScreenCTM().inverse()); };

// ---------- step 4: place ----------
SCREENS.place = {
  skel: () => `<div class="grid2 nb-place">
    <div class="stack">
      <div class="row wall-pick-row"><span class="hint">Pick a wall to unfold:</span>${WALLS.map((w, i) => `<button class="small" data-act="wall" data-arg="${i}" id="wbtn-${i}" title="${w} wall (${WALL_NOTE[i]})">${w[0]} · ${w}</button>`).join('')}<button class="small ghost" data-act="foldUp">Fold up the box</button></div>
      <div class="field-wrap"><button class="view-q" data-act="viewHelp" data-arg="box" aria-label="What are these drawings, and how do I use them?">?</button><div class="fold-stage sheet" id="stage"></div></div>
      <div class="ghost-msg" id="msg"></div>
    </div>
    <aside class="stack"><div class="sheet view3d" id="axon"></div><div id="place-info"></div></aside>
  </div>`,
  mount: () => { G.axon = new AxonView($('#axon')); buildStage(); },
  update: () => {
    const st = V();
    if (G.ui.stageFor !== stageKey()) buildStage();
    fillStage();
    G.axon.setActiveWall(G.ui.fold.open);
    G.axon.update(st, G.content, G.content.nb);
    for (let i = 0; i < 4; i++) $(`#wbtn-${i}`)?.classList.toggle('on', G.ui.fold.open === i);
    $('#place-info').innerHTML = liveScore();
  },
};

// The box: the plan with its four walls hinged along its edges. Picking a wall turns the box
// so that wall is at the top, then folds it down flat above the plan.
const stageKey = () => { const r = V().room; return `${G.ui.seat}:${r.W}x${r.D}x${r.H}`; };
function stageScale() {
  const r = V().room;
  const host = $('#stage');
  const avail = Math.max(260, (host?.clientWidth || 640) - 16);
  const m = Math.max(r.W, r.D);
  return Math.max(12, Math.min(avail / (m + 4.2), 560 / (m + r.H + 4), 46));
}
function buildStage() {
  const r = V().room;
  const s = stageScale();
  G.ui.scale = s;
  G.ui.stageFor = stageKey();
  const m = Math.max(r.W, r.D);
  const T = 0.35;
  const stage = $('#stage');
  stage.style.height = `${(m + r.H + 4.4) * s}px`;
  const hinge = (w) => [[r.W / 2, -T], [r.W + T, r.D / 2], [r.W / 2, r.D + T], [-T, r.D / 2]][w];
  stage.innerHTML = `<div class="fold-box" id="fold-box" style="width:${r.W * s}px;height:${r.D * s}px;left:calc(50% - ${(r.W * s) / 2}px);top:${(r.H + 1.2 + (m - r.D) / 2) * s}px">
    <div class="fold-plan" id="fold-plan" style="left:${-1.9 * s}px;top:${-1.9 * s}px"></div>
    ${[0, 1, 2, 3].map((w) => { const [hx, hy] = hinge(w); const L = geo.wallLen(r, w); return `<div class="hinge" style="left:${hx * s}px;top:${hy * s}px;transform:rotateZ(${w * 90}deg)"><div class="fold-face" id="face-${w}" data-wall="${w}" style="left:${(-L * s) / 2}px;top:${-r.H * s}px;width:${L * s}px;height:${r.H * s}px"><div class="face-svg" style="left:${-0.6 * s}px;top:${-0.5 * s}px"></div><span class="face-label">${WALLS[w]} wall</span></div></div>`; }).join('')}
  </div>`;
  applyFold(true);
}

function fillStage(preview = null) {
  const st = V(), s = G.ui.scale;
  const p = geo.passage(st, G.content, G.content.nb.room);
  $('#fold-plan').innerHTML = planSVG(st, G.content, G.content.nb, { housePoly: housePlanPoly(siteOf(), st.room.W, st.room.D + T_WALL), scale: s, route: p.route, routeOk: p.open, showItems: true, selected: G.ui.sel, activeWall: G.ui.fold.open, ghost: preview?.plan, hide: preview?.hide });
  for (let w = 0; w < 4; w++) {
    const face = $(`#face-${w} .face-svg`);
    if (!face) continue;
    if (w !== G.ui.fold.open && preview) continue; // only the open wall needs a live ghost
    face.innerHTML = elevationSVG(st, G.content, G.content.nb, w, { scale: s, selected: G.ui.sel, ghost: w === G.ui.fold.open ? preview?.elev : null, hide: preview?.hide });
  }
  $('#fold-plan').querySelectorAll('.pitem').forEach((el) => { el.setAttribute('data-drag', 'item'); el.setAttribute('data-arg', el.dataset.uid); });
  $('#fold-plan').querySelectorAll('.wall-pick').forEach((el) => { el.setAttribute('data-act', 'wall'); el.setAttribute('data-arg', el.dataset.wall); });
  document.querySelectorAll('.fold-face .eitem').forEach((el) => { el.setAttribute('data-drag', 'item'); el.setAttribute('data-arg', el.dataset.uid); });
  if (preview?.msg != null) setMsg(preview.msg, preview.ok);
  else if (G.ui.sel && !st.placed[G.ui.sel] && st.items[G.ui.sel]) setMsg(`Tap the plan or the unfolded wall to put ${def(G.ui.sel).name} there.`, null);
}

function applyFold(instant = false) {
  const box = $('#fold-box');
  if (!box) return;
  const f = G.ui.fold;
  box.classList.toggle('instant', instant);
  box.style.transform = `rotateX(${f.tilt}deg) rotateZ(${f.spin}deg)`;
  for (let w = 0; w < 4; w++) {
    const face = $(`#face-${w}`);
    const open = f.open === w && f.tilt === 0;
    face.classList.toggle('instant', instant);
    face.classList.toggle('open', open);
    face.classList.toggle('faded', f.tilt === 0 && !open);
    face.style.transform = `rotateX(${open ? 0 : -90}deg)`;
  }
  if (instant) requestAnimationFrame(() => { box.classList.remove('instant'); document.querySelectorAll('.fold-face').forEach((x) => x.classList.remove('instant')); });
}

function openWall(w) {
  const f = G.ui.fold;
  if (f.busy) return;
  if (f.open === w && f.tilt === 0) return;
  f.busy = true;
  // Fold everything up and tilt into a box, turn it, then fold the chosen wall down flat.
  f.open = w; f.tilt = 52;
  applyFold();
  fillStage();
  G.axon?.setActiveWall(w);
  for (let i = 0; i < 4; i++) $(`#wbtn-${i}`)?.classList.toggle('on', i === w);
  setTimeout(() => {
    let target = -w * 90;
    while (target - f.spin > 180) target -= 360;
    while (f.spin - target > 180) target += 360;
    f.spin = target;
    applyFold();
    setTimeout(() => { f.tilt = 0; applyFold(); setTimeout(() => { f.busy = false; }, 650); }, 650);
  }, 480);
}

function foldUp() {
  const f = G.ui.fold;
  if (f.busy) return;
  f.tilt = 52; applyFold();
  setMsg('Pick a wall to unfold it and place things.', null);
}

// Screen point → plan feet, undoing the box's turn (the box is flat whenever a wall is open).
function planPointFromScreen(e) {
  const r = V().room, s = G.ui.scale;
  const box = $('#fold-box').getBoundingClientRect();
  const cx = box.left + box.width / 2, cy = box.top + box.height / 2;
  const dx = e.clientX - cx, dy = e.clientY - cy;
  const k = ((Math.round(-G.ui.fold.spin / 90) % 4) + 4) % 4;
  const a = (k * Math.PI) / 2;
  const lx = dx * Math.cos(a) - dy * Math.sin(a), ly = dx * Math.sin(a) + dy * Math.cos(a);
  return { x: lx / s + r.W / 2, y: ly / s + r.D / 2 };
}

function liveScore() {
  const st = V(), sc = geo.score(st, G.content, G.content.nb);
  const unplaced = sc.unplaced.length;
  const pct = Math.min(100, Math.round(sc.fill * 100));
  return `<div class="panel stack">
    <h3>Your volume score so far: <span class="num">${sc.volumeScore} ft³</span></h3>
    <p class="hint">Closer to zero is better: it's the storage space not taken up by fixtures or things, plus anything that didn't fit.</p>
    <div class="vol-bar" title="Storage space used"><span style="width:${pct}%"></span></div>
    <p class="small num">Used ${Math.round(sc.stored)} of ${Math.round(sc.usable)} ft³ of storage space (${pct}%: fixtures ${Math.round(sc.fixtureVol)}, things outside them ${Math.round(sc.itemVol)}) · ${unplaced ? `${unplaced} not placed (${Math.round(sc.missing)} ft³)` : 'everything placed'}</p>
    <p class="small ${sc.passage.open ? 'pass' : 'fail'}">${sc.passage.open ? '✓ Passage between the doors is open' : '✕ The passage between the doors is blocked'}</p>
    <p class="small ${doorClass(sc)}">${doorText(sc)}</p>
    <h3>Goals</h3>
    <ul class="checks">${sc.goals.map((g) => `<li><span class="mark ${g.met ? 'pass' : 'fail'}">${g.met ? '✓' : g.items ? '…' : '–'}</span><span>${esc(g.goal.name)} <span class="small muted">${g.items ? `${g.placed} of ${g.items} placed` : 'nothing in the entry for this yet'}</span></span></li>`).join('')}</ul>
    <div class="row"><button data-act="autoPlace">Place everything for me</button></div>
    ${role() === 'neighbor' ? `<div class="notice stack"><b>Opt out of placing</b><p class="small">The game fills every room nobody has started, as well as it can for your goals and the space, and moves everyone to the score.</p><button data-act="optOutPlace">Opt out: place it for us</button></div>` : ''}
  </div>`;
}

// Work out where a dragged item would go.
function placeTarget(uid, e) {
  const st = V(), room = st.room, c = G.content;
  const d = def(uid);
  const rot = G.ui.rot;
  const hit = document.elementFromPoint(e.clientX, e.clientY);
  const face = hit?.closest('.fold-face.open');
  if (face) {
    const w = Number(face.dataset.wall);
    const rect = face.getBoundingClientRect();
    const s = G.ui.scale;
    const u = (e.clientX - rect.left) / s, z = (rect.bottom - e.clientY) / s;
    return elevTarget(uid, d, w, u, z, rot);
  }
  if (!hit?.closest('#fold-box') || G.ui.fold.tilt !== 0) return null;
  const { x, y } = planPointFromScreen(e);
  if (x < -0.2 || y < -0.2 || x > room.W + 0.2 || y > room.D + 0.2) return null;
  const under = room.fixtures.filter((g) => { const r = geo.fixtureRect(c, g); return !['rail', 'floatShelf'].includes(c.fixtures[g.id].kind) && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.d; });
  const rack = under.find((g) => c.fixtures[g.id].kind === 'rack');
  // A coat dropped near a hook rail hangs from it (unless it's dropped on the drying rack).
  if (geo.isHookItem(d) && !rack) {
    const dist = [y, room.W - x, room.D - y, x];
    const w = dist.indexOf(Math.min(...dist));
    const rail = geo.railsOn(st, c, w).find((r) => { const a = w % 2 === 0 ? x : y; return a >= r.start - 0.5 && a <= r.end + 0.5; });
    if (rail) {
      const a = w % 2 === 0 ? x : y;
      const along = Math.max(rail.start - d.dims.w / 2, Math.min(rail.end - d.dims.w / 2, snap(a - d.dims.w / 2)));
      return { m: 'wall', wall: w, along, z: geo.hookZ(rail, d.dims) };
    }
    return { bad: `${d.name} hangs on a hook rail. Drop it on one.` };
  }
  const f = rack ?? under[0];
  if (f) {
    const kind = c.fixtures[f.id].kind;
    if (kind === 'container') return { m: 'in', f: f.uid };
    const r = geo.fixtureRect(c, f);
    const run = f.rot % 2 === 0 ? x - r.x : y - r.y;
    const len = rot % 2 === 0 ? d.dims.w : d.dims.d;
    const along = Math.max(0, Math.min(c.fixtures[f.id].dims.w - len, snap(run - len / 2)));
    const lv = geo.levelsOf(c, f);
    const order = kind === 'shelving' ? lv.map((_, i) => i) : lv.map((_, i) => i).reverse();
    for (const level of order) { const spot = { m: 'slot', f: f.uid, level, along, rot }; if (geo.validateItem(st, c, uid, spot).ok) return spot; }
    return { m: 'slot', f: f.uid, level: order[0], along, rot };
  }
  const fw = rot % 2 === 0 ? d.dims.w : d.dims.d, fd = rot % 2 === 0 ? d.dims.d : d.dims.w;
  return { m: 'floor', x: Math.max(0, Math.min(room.W - fw, snap(x - fw / 2))), y: Math.max(0, Math.min(room.D - fd, snap(y - fd / 2))), rot };
}

function elevTarget(uid, d, w, u, z, rot) {
  const st = V(), room = st.room, c = G.content;
  const L = geo.wallLen(room, w);
  const hook = geo.isHookItem(d);
  const rackUnder = room.fixtures.find((f) => { if (c.fixtures[f.id].kind !== 'rack') return false; const e = onWall(room, w, geo.fixtureRect(c, f)); return e.depth <= 0.6 && u >= e.u && u <= e.u + e.len && z <= c.fixtures[f.id].dims.h + 0.3; });
  // Coats go on the hooks: find the rail under the pointer, at any height (or onto the drying rack).
  if (hook && !rackUnder) {
    const along = alongFromU(room, w, snap(u - d.dims.w / 2), d.dims.w);
    const rail = geo.railFor(st, c, w, along, d.dims.w) ?? geo.railsOn(st, c, w).find((r) => along + d.dims.w > r.start - 0.5 && along < r.end + 0.5);
    if (!rail) return { bad: `${d.name} hangs on a hook rail. ${geo.railsOn(st, c, w).length ? 'Drop it on the hooks.' : 'There are no hooks on this wall.'}` };
    const a = Math.max(rail.start - d.dims.w / 2, Math.min(rail.end - d.dims.w / 2, along));
    return { m: 'wall', wall: w, along: a, z: geo.hookZ(rail, d.dims) };
  }
  // A fixture standing against this wall, under the pointer?
  for (const f of room.fixtures) {
    const r = geo.fixtureRect(c, f);
    const e = onWall(room, w, r);
    if (e.depth > 0.6 || u < e.u || u > e.u + e.len) continue;
    const fd = c.fixtures[f.id];
    if (fd.kind === 'container' && z <= fd.dims.h + 0.5) return { m: 'in', f: f.uid };
    if (fd.kind === 'rail') {
      if (d.placements.includes('wall') && Math.abs(z - fd.mountHeightFt) < 2) {
        const top = fd.mountHeightFt + fd.dims.h;
        return { m: 'wall', wall: w, along: clampAlong(alongFromU(room, w, snap(u - d.dims.w / 2), d.dims.w), d.dims.w, L), z: Math.max(0, top - d.dims.h) };
      }
      continue;
    }
    const lv = geo.levelsOf(c, f);
    const level = lv.findIndex((l) => z >= l.heightFt - 0.2 && z < l.heightFt + l.clearFt);
    if (level < 0) continue;
    const len = rot % 2 === 0 ? d.dims.w : d.dims.d;
    // u runs the other way on the south and west walls.
    const start = f.rot % 2 === 0 ? r.x : r.y;
    const worldLow = alongFromU(room, w, u - len / 2, len);
    const along = Math.max(0, Math.min(fd.dims.w - len, snap(worldLow - start)));
    return { m: 'slot', f: f.uid, level, along, rot };
  }
  if (d.placements.includes('wall') && z > 0.8) {
    return { m: 'wall', wall: w, along: clampAlong(alongFromU(room, w, snap(u - d.dims.w / 2), d.dims.w), d.dims.w, L), z: Math.max(0, snap(z - d.dims.h / 2)) };
  }
  if (z <= Math.max(1.5, d.dims.h)) {
    const fr = w % 2 === 0 ? 0 : 1;
    const len = fr === 0 ? d.dims.w : d.dims.d, dep = fr === 0 ? d.dims.d : d.dims.w;
    const along = clampAlong(alongFromU(room, w, snap(u - len / 2), len), len, L);
    const r = geo.wallRect(room, w, along, len, dep);
    return { m: 'floor', x: r.x, y: r.y, rot: fr };
  }
  return { bad: `${d.name} can't hang on a wall. Put it on a shelf or the floor.` };
}
const clampAlong = (a, len, L) => Math.max(0, Math.min(L - len, snap(a)));

function spotBox(uid, spot) {
  const st = V(), c = G.content, d = def(uid);
  if (spot.m === 'in') { const f = st.room.fixtures.find((x) => x.uid === spot.f); const r = geo.fixtureRect(c, f); return { ...r, z: 0, h: c.fixtures[f.id].dims.h }; }
  if (spot.m === 'slot') { const f = st.room.fixtures.find((x) => x.uid === spot.f); return geo.slotBox(c, f, spot.level, spot.along, spot.rot ?? 0, d.dims); }
  return geo.freeBox(st.room, d.dims, spot);
}

function placePreview(uid, e) {
  const spot = placeTarget(uid, e);
  if (!spot) { fillStage({ msg: G.ui.fold.tilt ? 'Pick a wall first: the box unfolds so you can place things.' : 'Drop on the plan or the unfolded wall.', ok: null, hide: uid }); return null; }
  if (spot.bad) { fillStage({ msg: spot.bad, ok: false, hide: uid }); return null; }
  const st = V();
  const v = geo.validateItem(st, G.content, uid, spot);
  const b = spotBox(uid, spot);
  const w = G.ui.fold.open;
  const e2 = onWall(st.room, w, b);
  const fz = spot.m === 'in' ? st.room.fixtures.find((f) => f.uid === spot.f) : null;
  const where = fz ? `in the freezer (${Math.round(geo.freezerUse(st, G.content, fz.uid) + (st.placed[uid]?.f === fz.uid ? 0 : geo.vol(def(uid).dims)))} of ${Math.round(geo.freezerCapacity(G.content, fz))} ft³ full)` : spot.m === 'slot' ? `on the ${geo.levelsOf(G.content, st.room.fixtures.find((f) => f.uid === spot.f))[spot.level].name}` : spot.m === 'wall' ? (geo.isHookItem(def(uid)) ? 'on the hooks' : `hung at ${fmtFt(spot.z)}`) : 'on the floor';
  fillStage({ plan: { rect: b, ok: v.ok }, elev: e2.depth <= NEAR_WALL ? { u: e2.u, z: b.z, len: e2.len, h: b.h, ok: v.ok } : null, msg: v.ok ? `${def(uid).name} ${where}${v.warn ? ` · ${v.warn}` : ''}` : v.msg, ok: v.ok, hide: uid });
  return v.ok ? spot : null;
}

// ---------- step 5: score ----------
function allScores() {
  const st = G.state;
  return seatsInGame(st).map((s) => ({ seat: s, sc: geo.score(roomView(st, s), G.content, G.content.nb) }))
    .sort((a, b) => b.sc.total - a.sc.total || a.sc.volumeScore - b.sc.volumeScore);
}

SCREENS.score = {
  skel: () => '<div class="grid2 nb-score"><div class="stack" id="score-main"></div><aside class="stack"><div class="sheet view3d" id="axon"></div><div id="score-side"></div></aside></div>',
  mount: () => { G.axon = new AxonView($('#axon')); },
  update: () => {
    const st = G.state, nb = G.content.nb;
    archiveThisGame();
    const rows = allScores();
    const seat = G.ui.scoreSeat ?? G.ui.seat;
    const view = roomView(st, seat);
    const sc = rows.find((x) => x.seat === seat).sc;
    G.axon.setActiveWall(null);
    G.axon.update(view, G.content, nb);
    const r = view.room;
    const auto = st.auto[seat] ?? {};
    const met = sc.goals.filter((g) => g.met).length;
    const row = (label, v, cls = '') => `<tr class="${cls}"><td>${label}</td><td class="val">${v}</td></tr>`;
    // The room's volume as one bar: kept clear, fixtures, things, empty storage, then what didn't fit.
    const parts = [
      ['clear', 'Kept clear for the passage', sc.clearVol], ['fix', 'Shelves, freezers and fixtures', sc.fixtureVol],
      ['thing', 'Things outside fixtures', sc.itemVol], ['empty', 'Empty storage space', Math.max(0, sc.usable - sc.stored)],
    ];
    const total = sc.roomVol + sc.missing;
    const bar = `<div class="vbar">${parts.map(([k, l, v]) => (v > 0.5 ? `<span class="vb-${k}" style="flex:${v}" title="${l}: ${Math.round(v)} ft³"></span>` : '')).join('')}${sc.missing > 0.5 ? `<span class="vb-miss" style="flex:${sc.missing}" title="Didn't fit: ${Math.round(sc.missing)} ft³"></span>` : ''}</div>
      <div class="vlegend">${parts.map(([k, l, v]) => `<span><i class="vb-${k}"></i>${l} <b class="num">${Math.round(v)}</b></span>`).join('')}${sc.missing > 0.5 ? `<span><i class="vb-miss"></i>Didn't fit <b class="num">${Math.round(sc.missing)}</b></span>` : ''}</div>`;
    void total;
    const goalChip = (g) => {
      const c = goalColor(g.goal);
      const pct = g.items ? Math.round((g.placed / g.items) * 100) : 0;
      return `<div class="gscore ${g.met ? 'met' : ''}" style="--goal:${c}">
        <span class="gs-mark">${g.met ? '✓' : g.items ? `${g.placed}/${g.items}` : '–'}</span>
        <span class="gs-body"><b>${esc(g.goal.name)}</b><span class="gs-bar"><span style="width:${g.met ? 100 : pct}%"></span></span>
          <span class="small muted">${g.met ? `Met: +${nb.points.goalMet} points` : g.items ? `${g.placed} of ${g.items} things placed` : 'Nothing in the entry for this goal'}</span></span></div>`;
    };
    const dots = (x) => x.sc.goals.map((g) => `<i class="gdot ${g.met ? 'met' : ''}" style="--goal:${goalColor(g.goal)}" title="${esc(g.goal.name)}${g.met ? ': met' : ''}"></i>`).join('');
    $('#score-main').innerHTML = `<div class="panel stack">
      <h2>Everyone's rooms</h2>
      <p class="hint">Each coloured dot is a goal; filled dots are goals that room met. Pick a room to see it.</p>
      <div class="board2">${rows.map((x, i) => `<button class="brow ${x.seat === seat ? 'sel' : ''}" data-act="scoreSeat" data-arg="${x.seat}">
        <span class="rank r${i + 1}">${i + 1}</span>
        <span class="bname"><b>${esc(playerName(st, x.seat))}</b>${x.seat === G.ui.seat ? ' <span class="small muted">(you)</span>' : ''}<span class="small muted">${fmtFt(st.rooms[x.seat].W)} × ${fmtFt(st.rooms[x.seat].D)} · ${x.sc.volumeScore} ft³ empty</span></span>
        <span class="bdots">${dots(x)}</span>
        <span class="bpts"><b class="num">${x.sc.total}</b><span class="small muted">/${x.sc.max}</span></span></button>`).join('')}</div>
    </div>
    <div class="panel stack">
      <h2>${esc(playerName(st, seat))}'s arctic entry</h2>
      <p class="hint">${auto.design ? 'Laid out by the game. ' : ''}${auto.place ? 'Filled by the game. ' : ''}${fmtFt(r.W)} × ${fmtFt(r.D)} × ${fmtFt(r.H)} high, ${r.insulated ? 'insulated' : 'not insulated'}.</p>
      <div class="tiles">
        <div class="tile t-pts"><span class="tl">Points</span><b class="num">${sc.total}</b><span class="small">of ${sc.max}${sc.doorPenalty ? ` · door −${sc.doorPenalty}` : ''}</span></div>
        <div class="tile t-goals"><span class="tl">Goals met</span><b class="num">${met}</b><span class="small">of ${sc.goals.length} · +${sc.goalPts}</span></div>
        <div class="tile t-vol"><span class="tl">Volume score</span><b class="num">${sc.volumeScore}</b><span class="small">ft³ · closer to 0 is better · +${sc.efficiency}</span></div>
      </div>
      <h3>Goals</h3>
      <div class="gscores">${sc.goals.map(goalChip).join('') || '<p class="hint">No goals were set.</p>'}</div>
      <h3>Where the room's volume went</h3>
      ${bar}
      <p class="small ${doorClass(sc)}">${doorText(sc)}</p>
      <p class="small">${sc.passage.open ? '✓ The passage between the doors is open.' : '✕ The passage between the doors is blocked: the clear space counts against the score again.'}${sc.unplaced.length ? ` <b>Didn't fit:</b> ${sc.unplaced.map((u) => esc(def(u).name)).join(', ')}.` : ' Everything fit.'}</p>
      <details class="math"><summary>Show the math</summary>
      <table class="score">
        ${row('Room volume', `${Math.round(sc.roomVol)} ft³`)}
        ${row('− Kept clear for the passage and door swings', `${Math.round(sc.clearVol)} ft³`)}
        ${row('= Storage space', `${Math.round(sc.usable)} ft³`)}
        ${row('− Shelves, freezers and other fixtures', `${Math.round(sc.fixtureVol)} ft³`)}
        ${row('− Things standing or hanging outside a fixture', `${Math.round(sc.itemVol)} ft³`)}
        ${row(sc.usable >= sc.stored ? '= Empty storage space' : '= Packed past the clear space by', `${Math.round(sc.gap)} ft³`)}
        ${row('+ Volume of what didn\'t fit', `${Math.round(sc.missing)} ft³`)}
        ${sc.blockedPenalty ? row('+ Passage blocked: the clear space counts again', `${Math.round(sc.blockedPenalty)} ft³`) : ''}
        ${row('Volume score', `${sc.volumeScore} ft³`, 'total')}
        ${row(`Efficiency points: ${nb.points.efficiencyMax} × (1 − volume score ÷ room volume)`, `+${sc.efficiency}`)}
        ${row(`Goal points: ${nb.points.goalMet} for each goal met`, `+${sc.goalPts}`)}
        ${sc.doorPenalty ? row(`Outside door ${sc.doorWind === 'storm' ? 'facing into' : 'side-on to'} the storm`, `−${sc.doorPenalty}`) : ''}
        ${row('Points', `${sc.total} of ${sc.max}`, 'total')}
      </table></details>
      <div class="row">${st.phase === 'feedback' ? '<button class="primary" data-act="backToScore">← Back to the feedback form</button>' : st.feedbackOn ? (leads() ? '<button class="primary" data-act="toFeedback">On to the feedback form →</button>' : '<span class="hint">The new neighbor will open the feedback form next.</span>') : ''}
        ${leads() ? `<button class="${st.feedbackOn ? '' : 'primary'}" data-act="playAgain">Play again</button>` : ''}<button class="ghost" data-act="home">⌂ Home</button></div>
    </div>`;
    $('#score-side').innerHTML = `<div class="panel stack"><h3>What the score rewards</h3><p class="small"><b>Goals:</b> ${nb.points.goalMet} points for each goal whose things all found a place.</p><p class="small"><b>Efficiency:</b> up to ${nb.points.efficiencyMax} points for a room sized to what it holds. Too big, and empty storage space adds up. Too small, and things don't fit.</p><p class="small">Keeping the passage open matters most: blocking it costs the whole clear space again.</p></div>`;
  },
};

// This game's feedback answers and room results, as spreadsheet rows.
function gameRows() {
  const st = G.state;
  const base = { game: st.gameId, place: st.place };
  const entries = seatsInGame(st).filter((s) => st.feedback[s]).map((s) => ({ ...base, name: playerName(st, s), seat: s, role: s === NEIGHBOR ? 'New neighbor' : 'Community', at: st.feedback[s].at, answers: st.feedback[s].answers }));
  const results = seatsInGame(st).every((x) => st.rooms[x]) ? allScores().map(({ seat, sc }) => ({ ...base, date: st.date, seat, name: playerName(st, seat), role: seat === NEIGHBOR ? 'New neighbor' : 'Community',
    room: `${st.rooms[seat].W} × ${st.rooms[seat].D}`, insulated: st.rooms[seat].insulated, volumeScore: sc.volumeScore, goalsMet: sc.goals.filter((g) => g.met).length, goals: sc.goals.length,
    points: sc.total, max: sc.max, unplaced: sc.unplaced.map((u) => def(u).name).join(', ') })) : [];
  return { entries, results };
}

// Keep a copy of this game's results and answers on this device: always offline, and on the
// new neighbor's (the host's) device online.
function archiveThisGame() {
  if (!G.state.gameId || (net.mode === 'online' && net.seat !== NEIGHBOR)) return;
  const { entries, results } = gameRows();
  saveGame(G.state.gameId, entries, results);
}

async function download(el, bytes, filename) {
  if (el) el.disabled = true;
  try { await saveFile(bytes, filename); toast('The spreadsheet is ready.'); }
  catch (e) { toast(e?.code === 'declined' ? 'Download cancelled.' : e?.message ?? "The download didn't work."); }
  finally { if (el) el.disabled = false; }
}

// A goal's colour: its category's for suggested goals, its kind's for goals players wrote.
function goalColor(g) {
  const nb = G.content.nb;
  if (g.src === 'custom') return nb.goalKinds[g.kind]?.color ?? '#999';
  return nb.categories[g.category]?.color ?? '#E79AB4';
}

// ---------- after the score: feedback ----------
SCREENS.feedback = {
  skel: () => {
    const st = G.state, seat = G.ui.seat;
    const mine = st.feedback[seat]?.answers;
    const prefill = { q1: seat === NEIGHBOR ? 'New neighbor' : 'Community member', q2: net.mode === 'online' ? 'On my own phone or tablet' : 'On a shared screen' };
    return `<div class="fb-wrap">
      <div class="panel stack"><h2>The New Neighbor: feedback</h2>
        <p>Thank you for playing${net.mode === 'local' ? `, ${esc(playerName(st, seat))}` : ''}! Your answers help us make this game better. Skip any question you like.</p>
        ${net.mode === 'local' ? '<p class="hint">On one computer, each player fills out the form on their own tab above.</p>' : ''}
        <div id="fb-status"></div></div>
      <form class="panel stack fb-form" data-form="feedback">${formHTML(mine, prefill)}
        <div class="row"><button class="primary" type="submit">${mine ? 'Update my answers' : 'Send my answers'}</button><span class="hint" id="fb-sent"></span></div></form>
    </div>`;
  },
  update: () => {
    const st = G.state;
    archiveThisGame();
    const done = seatsInGame(st).filter((s) => st.feedback[s]);
    $('#fb-sent').textContent = st.feedback[G.ui.seat] ? 'Sent. You can still change your answers.' : '';
    $('#fb-status').innerHTML = `<div class="agree-list">${seatsInGame(st).map((s) => `<span class="${st.feedback[s] ? 'yes' : ''}">${st.feedback[s] ? '✓ ' : ''}${esc(playerName(st, s))}</span>`).join('')}</div>
      <p class="small">${done.length} of ${seatsInGame(st).length} have sent their answers.</p>
      ${leads() ? `<div class="row"><button class="game1" data-act="downloadFeedback">⤓ This game's answers and scores (.xlsx)</button><button class="ghost" data-act="backToScore">See the scores</button></div>
        <div class="saved-note"><b>Saved on this device.</b> ${(() => { const a = archiveSummary(); return `${a.answers} answer${a.answers === 1 ? '' : 's'} from ${a.games} game${a.games === 1 ? '' : 's'} so far.`; })()} Every answer is kept here as soon as it's sent, even if the browser closes. <button class="small" data-act="downloadArchive">⤓ Everything on this device (.xlsx)</button></div>` : '<button class="ghost small" data-act="backToScore">See the scores</button>'}`;
  },
};

// ---------- the pinned toolbar ----------
function ribbon() {
  const st = G.state, c = G.content;
  if (st.phase === 'design') {
    const room = V().room;
    const sel = room.fixtures.find((f) => f.uid === G.ui.sel) || room.windows.find((w) => w.id === G.ui.sel);
    return `<div class="ribbon-row"><span class="rlabel">Drag onto the plan</span>
      <div class="nb-tray">${c.fixtureList.map((f) => `<div class="fixture-card ${G.ui.pendingFix === f.id ? 'held' : ''}" data-drag="newfix" data-arg="${f.id}" title="${esc(f.name)}: ${f.dims.w} × ${f.dims.d} × ${f.dims.h} ft"><span class="art">${fixtureAxon(f, { maxH: 46 })}</span><span class="nm">${esc(f.name)}</span><span class="meta">${f.dims.w}×${f.dims.d}×${f.dims.h} ft</span></div>`).join('')}</div>
      <div class="rtools"><button class="small" data-act="addWindow">+ Window</button>
        ${sel ? `<button class="small" data-act="rotateSel" ${G.ui.sel?.startsWith('w') ? 'disabled' : ''}>⟳ Turn (R)</button><button class="small" data-act="deleteSel">✕ Remove</button>` : '<span class="hint small">Click a piece to turn or remove it</span>'}</div></div>`;
  }
  if (st.phase === 'place') {
    const v = V();
    const unplaced = Object.keys(st.items).filter((u) => st.items[u].where === 'entry' && !v.placed[u]);
    const selPlaced = G.ui.sel && v.placed[G.ui.sel];
    return `<div class="ribbon-row"><span class="rlabel">To place · ${unplaced.length}</span>
      <div class="nb-tray">${unplaced.length ? unplaced.map((u) => itemCard(u, { compact: true })).join('') : '<span class="hint">Everything has a place.</span>'}</div>
      <div class="rtools"><button class="small" data-act="rot" title="Turn the next thing you drop (R)">⟳ Turn: ${G.ui.rot % 2 ? 'sideways' : 'front'}</button>
        ${selPlaced ? `<button class="small" data-act="rotateItem">⟳ Turn selected</button><button class="small" data-act="unplaceSel">↩ Take back</button>` : ''}</div></div>`;
  }
  return '';
}

// ---------- actions ----------
async function copyText(text, label) {
  try { await navigator.clipboard.writeText(text); toast(`${label} copied.`); }
  catch { toast(`Copy this: ${text}`); }
}

const ACTS = {
  home: async () => { if (G.state.phase !== 'setup' && net.mode === 'local' && !(await confirm2('Leave this game and go back to the home page? This game will be lost.', 'Go home'))) return; goHome(); },
  help: () => showHelp(G.state.phase, role()),
  drawings: () => showHelp(stepName(G.state, G.state.phase) ? G.state.phase : 'place', role(), { tab: 'drawings' }),
  seat: (a) => { G.ui.seat = Number(a); G.ui.sel = null; G.ui.pendingFix = null; G.ui.scoreSeat = null; render(); },
  landing: () => { G.ui.screen = 'landing'; render(); },
  host: () => { G.ui.screen = 'host'; render(); },
  joinScreen: () => { G.ui.screen = 'join'; G.ui.joinGame = null; render(); },
  localSetup: () => { G.ui.solo = false; G.ui.screen = 'setup'; render(); },
  localCount: (a) => { saveNames(); G.ui.local = Math.max(1, Math.min(MAX_COMMUNITY, G.ui.local + Number(a))); $('#screen').dataset.key = ''; render(); },
  toggleStep: (a) => { const s = new Set(G.ui.steps); if (s.has(a)) s.delete(a); else s.add(a); G.ui.steps = STEPS.filter((x) => s.has(x)); render(); },
  createCode: async (a, el) => {
    G.ui.hostName = $('#host-name').value.trim();
    el.disabled = true;
    try {
      await hostGame(); G.ui.seat = NEIGHBOR;
      if (G.ui.hostName) setTimeout(() => dispatch('setName', { name: G.ui.hostName }, NEIGHBOR), 300);
      render();
    } catch (e) { el.disabled = false; toast(e.message); }
  },
  copyCode: () => copyText(net.code, 'The code'),
  copyInvite: () => copyText(`Join my arctic entry game! Open the Arctic Entry link, choose "The New Neighbor", then "Join a game", and type the code ${net.code}.`, 'The invitation'),
  claim: async (a) => {
    const code = G.ui.joinCode, i = Number(a);
    let res = await claimSeat(code, i);
    if (!res.ok && res.taken) res = await claimSeat(code, i, { takeOver: true });
    if (!res.ok) return toast(res.reason);
    await enterSeat(code, i);
  },
  leave: async () => { await leaveSeat(); G.state = initialState(); G.ui.screen = 'landing'; render(); },
  start: () => {
    let names = {};
    let community;
    if (net.mode === 'online') {
      community = Object.entries(net.seats).filter(([s, by]) => by && Number(s) > 0).map(([s]) => Number(s));
      for (const s of [0, ...community]) names[s] = G.state.players[s]?.name;
    } else {
      saveSetup();
      names = { 0: $('#nb-name')?.value.trim() || 'New neighbor' };
      community = G.ui.solo ? [1] : Array.from({ length: G.ui.local }, (_, k) => k + 1);
      for (const s of community) names[s] = G.ui.names?.[s] || `Neighbor ${s}`;
      if (G.ui.solo) names[1] = G.ui.soloName || 'Community member';
    }
    G.ui.place = $('#place')?.value.trim() ?? G.ui.place ?? '';
    const now = new Date();
    const gameId = `${now.toISOString().slice(0, 10)}-${Math.random().toString(36).slice(2, 6)}`;
    dispatch('start', { community, names, steps: G.ui.steps, feedback: G.ui.feedback, place: G.ui.place, gameId, date: now.toLocaleString(), solo: !!G.ui.solo && net.mode !== 'online', term: G.ui.term }, NEIGHBOR);
    if (G.state.solo) { G.ui.seat = 1; render(); } // the lone player sits in the community
  },
  storm: (a) => dispatch('setStorm', { deg: Number(a) }),
  turn: (a) => { const x = siteOf(); dispatch('setSite', { ...x, rot: x.rot + Number(a) }); },
  slide: (a) => { const x = siteOf(); dispatch('setSite', { ...x, t: x.t + Number(a) }); },
  nextSide: () => { const x = siteOf(), side = (x.side + 1) % 4; dispatch('setSite', { ...x, side, t: sideLen(side) / 2 }); },
  localSolo: () => { G.ui.solo = true; G.ui.screen = 'setup'; render(); },
  pickTerm: (a) => { saveSetup(); G.ui.term = { key: a }; render(); },
  toggleFeedback: () => { G.ui.feedback = !G.ui.feedback; render(); },
  viewHelp: (a) => (a === 'site' ? siteHelp() : viewHelp(a)),
  pickGoal: (a) => dispatch('pickGoal', { id: a, kind: G.ui.goalKind?.[G.ui.seat] }),
  pickKind: (a) => { G.ui.goalKind ??= {}; G.ui.goalKind[G.ui.seat] = a; render(); },
  goalKind: (a) => { const g = G.state.goals.find((x) => x.id === a); if (g) dispatch('setGoalKind', { id: a, kind: g.kind === 'neighbor' ? 'community' : 'neighbor' }); },
  editGoal: (a) => editGoalDialog(a),
  removeGoal: (a) => dispatch('removeGoal', { id: a }),
  removePrompt: (a) => dispatch('removePrompt', { id: a }),
  suggest: (a) => dispatch('suggest', { id: a }),
  addItemDlg: addItemDialog,
  agree: () => dispatch('agree', { on: !G.state.agree[G.ui.seat] }),
  agreeAll: () => dispatch('agreeAll'),
  insulate: (a) => dispatch('setInsulated', { on: a === '1' }),
  addWindow: () => {
    const r = V().room, nb = G.content.nb;
    for (const wall of [1, 3, 0]) for (let off = 0.5; off + nb.window.width <= geo.wallLen(r, wall) - 0.5; off += 0.5) {
      const test = { ...r, windows: [...r.windows, { id: 'x', wall, offset: off, width: nb.window.width, sill: nb.window.sill, height: nb.window.height }] };
      if (!geo.validateOpenings(test, nb) && !r.fixtures.some((f) => !geo.validateFixture(test, G.content, f, r.fixtures).ok)) return dispatch('addWindow', { wall, offset: off });
    }
    toast('No wall has room for another window');
  },
  rotateSel: () => rotateFixture(),
  deleteSel: () => deleteSel(),
  autoDesign: async () => { if (!V().room.fixtures.length || await confirm2('Replace your fixtures with a layout made by the game?', 'Lay it out')) dispatch('autoDesign'); },
  optOutDesign: async () => { if (await confirm2('Lay out every room nobody has started and move everyone to the next step?', 'Lay it out')) dispatch('optOutDesign'); },
  autoPlace: async () => { if (!Object.keys(V().placed).length || await confirm2('Take everything back and let the game place it all in your room?', 'Place it')) dispatch('autoPlace'); },
  optOutPlace: async () => { if (await confirm2('Fill every room nobody has started and go to the score?', 'Place it')) dispatch('optOutPlace'); },
  wall: (a) => openWall(Number(a)),
  foldUp,
  rot: () => { G.ui.rot = (G.ui.rot + 1) % 2; render(); },
  rotateItem: () => rotatePlaced(),
  unplaceSel: () => { const u = G.ui.sel; G.ui.sel = null; dispatch('unplace', { uid: u }); },
  scoreSeat: (a) => { G.ui.scoreSeat = Number(a); render(); },
  toFeedback: () => dispatch('toFeedback'),
  backToScore: () => { G.ui.peekScore = !G.ui.peekScore; render(); },
  downloadFeedback: (a, el) => { const { entries, results } = gameRows(); return download(el, feedbackWorkbook(entries, results), `new-neighbor-feedback-${G.state.gameId || 'game'}.xlsx`); },
  downloadArchive: (a, el) => { const ar = loadArchive(); return download(el, feedbackWorkbook(ar.entries, ar.results), `new-neighbor-feedback-all-${new Date().toISOString().slice(0, 10)}.xlsx`); },
  clearArchive: async () => {
    const a = archiveSummary();
    if (!(await confirm2(`Delete the ${a.answers} answers and ${a.rooms} room scores saved on this device? Download them first: this can't be undone.`, 'Delete them'))) return;
    clearArchive(); toast('Cleared.'); render();
  },
  playAgain: () => { G.ui.fold = { spin: 0, tilt: 0, open: 0, busy: false }; G.ui.proj = {}; G.ui.scoreSeat = null; dispatch('playAgain'); },
};

async function enterSeat(code, i) {
  await joinGame(code, i);
  G.ui.seat = i;
  const name = G.ui.joinName || `Neighbor ${i}`;
  setTimeout(() => dispatch('setName', { name }, i), 400);
}

// In-page confirmation (embedded pages can't rely on window.confirm).
function confirm2(message, okLabel = 'Yes') {
  const dlg = $('#dialog');
  dlg.innerHTML = `<form method="dialog" class="stack"><p>${esc(message)}</p>
    <div class="row"><button class="primary" value="ok">${esc(okLabel)}</button><button value="cancel">Not yet</button></div></form>`;
  dlg.returnValue = '';
  dlg.showModal();
  return new Promise((resolve) => {
    let done = false;
    const finish = (v) => { if (!done) { done = true; resolve(v === 'ok'); } };
    dlg.querySelector('form').addEventListener('submit', (e) => finish(e.submitter?.value ?? ''));
    dlg.onclose = () => finish(dlg.returnValue);
  });
}

// Keep what's typed on the setup page before it's redrawn.
function saveSetup() {
  saveNames();
  const sn = document.getElementById('solo-name'); if (sn) G.ui.soloName = sn.value.trim();
  const pl = document.getElementById('place'); if (pl) G.ui.place = pl.value.trim();
}

function saveNames() {
  G.ui.names ??= {};
  for (let k = 1; k <= MAX_COMMUNITY; k++) { const el = document.getElementById(`cm-${k}`); if (el) G.ui.names[k] = el.value.trim(); }
  const n = document.getElementById('nb-name'); if (n) G.state.players[0] = { name: n.value.trim() || 'New neighbor' };
}

function rotateFixture() {
  const room = V().room;
  const f = room.fixtures.find((x) => x.uid === G.ui.sel);
  if (!f) return;
  const fd = G.content.fixtures[f.id];
  const r = geo.fixtureRect(G.content, f);
  const cx = r.x + r.w / 2, cy = r.y + r.d / 2;
  const rot = (f.rot + 1) % 4;
  const nf = geo.fixtureAt(room, G.content, f.id, cx, cy, geo.isWallMount(fd) ? null : rot);
  if (geo.isWallMount(fd)) { toast('Wall pieces turn by dragging them to another wall'); return; }
  dispatch('putFixture', { ...nf, rot, uid: f.uid });
}

function deleteSel() {
  const sel = G.ui.sel;
  const room = V().room;
  if (!sel) return;
  if (room.windows.some((w) => w.id === sel)) dispatch('removeWindow', { ref: sel });
  else if (room.fixtures.some((f) => f.uid === sel)) dispatch('removeFixture', { uid: sel });
  G.ui.sel = null; render();
}

function rotatePlaced() {
  const u = G.ui.sel, spot = V().placed[u];
  if (!spot || !['floor', 'slot'].includes(spot.m)) return toast('Only things on the floor or a shelf turn');
  dispatch('place', { uid: u, spot: { ...spot, rot: ((spot.rot ?? 0) + 1) % 2 } });
}

// Put a fixture where the plan was tapped (the touch alternative to dragging one in).
function putPendingFixture(e) {
  const svg = $('#plan-host svg');
  const id = G.ui.pendingFix;
  if (!svg || !id) return false;
  const p = svgPoint(svg, e);
  const room = V().room;
  if (p.x < -0.5 || p.y < -0.5 || p.x > room.W + 0.5 || p.y > room.D + 0.5) return false;
  const f = { ...geo.fixtureAt(room, G.content, id, p.x, p.y, null), uid: '_new' };
  const v = geo.validateFixture(room, G.content, f, room.fixtures);
  if (!v.ok) { setMsg(v.msg, false); return true; }
  G.ui.pendingFix = null;
  const { uid, ...rest } = f;
  if (dispatch('putFixture', rest)) setMsg(`${G.content.fixtures[id].name} placed. Drag it to move it.`, true);
  return true;
}

// ---------- events ----------
document.addEventListener('click', (e) => {
  if (Date.now() < suppressClick) return;
  const el = e.target.closest('[data-act]');
  if (el && !el.disabled && ACTS[el.dataset.act]) { e.preventDefault(); ACTS[el.dataset.act](el.dataset.arg, el); return; }
  const st = G.state;
  if (st.phase === 'design' && e.target.closest('#plan-host')) {
    // With a fixture in hand, a tap places it, even over another one (a floating shelf over a counter).
    if (G.ui.pendingFix && putPendingFixture(e)) return;
    const f = e.target.closest('.pfix'), o = e.target.closest('.opening');
    G.ui.sel = f?.dataset.uid ?? o?.dataset.ref ?? null;
    render();
  }
  // Tap to place: with an item picked from the toolbar, tap where it should go.
  const holding = st.phase === 'place' && G.ui.sel && st.items[G.ui.sel] && !V().placed[G.ui.sel];
  if (holding && e.target.closest('#stage') && !e.target.closest('[data-act]')) {
    const uid = G.ui.sel;
    const spot = placeTarget(uid, e);
    if (!spot || spot.bad) { setMsg(spot?.bad ?? 'Pick a wall first, or tap inside the room.', false); return; }
    const v = geo.validateItem(V(), G.content, uid, spot);
    if (!v.ok) { setMsg(v.msg, false); return; }
    G.ui.sel = null;
    if (dispatch('place', { uid, spot })) setMsg(`${def(uid).name} placed.`, true);
  }
});

document.addEventListener('change', (e) => {
  const el = e.target.closest('[data-change]');
  if (el?.dataset.change === 'link') dispatch('link', { uid: el.dataset.arg, goal: el.value || null });
  if (el?.dataset.change === 'stormFine') dispatch('setStorm', { deg: Number(el.value) });
  if (el?.dataset.change === 'termWord') { saveSetup(); G.ui.term = el.value.trim() ? { key: 'custom', word: el.value.trim() } : { key: 'entryway' }; render(); }
});

document.addEventListener('submit', (e) => {
  const f = e.target.closest('[data-form]');
  if (!f) return;
  const k = f.dataset.form;
  if (k === 'addItem') return; // handled by its dialog
  e.preventDefault();
  if (k === 'lookup') {
    const code = $('#join-code').value.trim().toUpperCase();
    G.ui.joinName = $('#join-name').value.trim();
    G.ui.joinCode = code;
    lookupGame(code).then(async (g) => {
      if (!g) return toast(`No game with the code ${code}`);
      const seats = await seatStatus(code);
      // Take the first free community seat.
      for (let i = 1; i <= MAX_COMMUNITY; i++) {
        if (seats[i]) continue;
        const res = await claimSeat(code, i);
        if (res.ok) return enterSeat(code, i);
      }
      G.ui.joinGame = { ...g, seats, full: true }; render();
    }).catch((err) => toast(err.message));
  }
  if (k === 'addGoal') {
    const kind = G.ui.goalKind?.[G.ui.seat];
    if (dispatch('addGoal', { name: $('#goal-name').value, blurb: $('#goal-blurb').value, kind })) { $('#goal-name').value = ''; $('#goal-blurb').value = ''; }
  }
  if (k === 'feedback') { if (dispatch('submitFeedback', { answers: readForm(f) })) toast('Thank you! Your answers are in.'); return; }
  if (k === 'addPrompt') { if (dispatch('addPrompt', { text: $('#prompt-text').value })) $('#prompt-text').value = ''; }
});

document.addEventListener('keydown', (e) => {
  if (e.target.matches?.('input, textarea, select')) return;
  const st = G.state;
  if (e.key === 'r' || e.key === 'R') {
    if (st.phase === 'design') rotateFixture();
    if (st.phase === 'place') { if (G.ui.sel && V().placed[G.ui.sel]) rotatePlaced(); else { G.ui.rot = (G.ui.rot + 1) % 2; render(); } }
  }
  if (e.key === 'Delete' || e.key === 'Backspace') {
    if (st.phase === 'design') deleteSel();
    if (st.phase === 'place' && G.ui.sel && V().placed[G.ui.sel]) ACTS.unplaceSel();
  }
  if (e.key === 'Escape') { G.ui.sel = null; G.ui.pendingFix = null; render(); }
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('tr[data-act]')) { e.preventDefault(); e.target.click(); }
});

// ---------- drag controller ----------
// One controller for every step: press on anything with data-drag, move a few pixels, and it
// follows the pointer with a live preview; release to drop. A press without moving is a click.
let drag = null, suppressClick = 0;
document.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || e.target.closest('select, input, textarea, button')) return;
  const el = e.target.closest('[data-drag]');
  if (!el) return;
  drag = { kind: el.dataset.drag, arg: el.dataset.arg, x0: e.clientX, y0: e.clientY, el, started: false };
});
document.addEventListener('pointermove', (e) => {
  if (!drag) return;
  if (!drag.started) {
    if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 6) return;
    drag.started = true;
    document.body.classList.add('dragging');
    if (drag.kind === 'item' || drag.kind === 'newfix') {
      const gh = document.createElement('div');
      gh.className = 'drag-ghost';
      gh.innerHTML = drag.el.closest('.nb-card, .fixture-card')?.outerHTML ?? `<div class="nb-card compact"><span class="nm">${esc(def(drag.arg).name)}</span></div>`;
      document.body.appendChild(gh);
      drag.ghost = gh;
    }
    if (drag.kind === 'item' && G.state.phase === 'place') { G.ui.sel = drag.arg; }
    if (drag.kind === 'wall') drag.proj0 = geo.projectedScore(V(), G.content, G.content.nb).volumeScore;
  }
  if (drag.ghost) { drag.ghost.style.left = `${e.clientX + 10}px`; drag.ghost.style.top = `${e.clientY + 10}px`; }
  dragMove(e);
});
document.addEventListener('pointerup', (e) => {
  if (!drag) return;
  const d = drag; drag = null;
  document.body.classList.remove('dragging');
  d.ghost?.remove();
  if (!d.started) { dragClick(d); return; }
  suppressClick = Date.now() + 250;
  dragDrop(d, e);
});
document.addEventListener('pointercancel', () => { drag?.ghost?.remove(); drag = null; document.body.classList.remove('dragging'); render(); });

function dragClick(d) {
  const st = G.state;
  if (st.phase === 'sort' && d.kind === 'item') { G.ui.sel = G.ui.sel === d.arg ? null : d.arg; render(); return; }
  if (st.phase === 'place' && d.kind === 'item') {
    // Holding something from the toolbar, a tap on the room places it, even on top of a coat.
    if (G.ui.sel && !V().placed[G.ui.sel] && d.el.closest('#stage')) return;
    G.ui.sel = G.ui.sel === d.arg ? null : d.arg; render(); suppressClick = Date.now() + 250;
  }
  if (st.phase === 'design' && d.kind === 'newfix') { G.ui.pendingFix = G.ui.pendingFix === d.arg ? null : d.arg; G.ui.sel = null; render(); }
  if (st.phase === 'design' && d.kind === 'fixture') { if (G.ui.pendingFix) return; G.ui.sel = d.arg; render(); suppressClick = Date.now() + 250; }
  if (st.phase === 'design' && d.kind === 'opening') { G.ui.sel = d.arg; G.ui.pendingFix = null; render(); suppressClick = Date.now() + 250; }
}

function dragMove(e) {
  const c = G.content;
  if (G.state.phase === 'orient' && (drag.kind === 'siteEntry' || drag.kind === 'siteRot')) {
    const site = siteOf();
    let next;
    if (drag.kind === 'siteEntry') { const h = siteFromPointer(e, site); next = clampSite({ ...site, side: h.side, t: h.t }); }
    else {
      const p = svgPoint($('#site-host svg'), e);
      const corner = Math.atan2(-HOUSE.d / 2 - 3, HOUSE.w / 2 + 3);
      next = clampSite({ ...site, rot: Math.round(((Math.atan2(p.y, p.x) - corner) * 180 / Math.PI) / 5) * 5 });
    }
    drag.target = next;
    drawSite(next);
    setMsg(drag.kind === 'siteEntry' ? 'Release to put the entry here.' : `Turned ${next.rot}°`, true);
    return;
  }
  if (G.state.phase === 'sort') {
    document.querySelectorAll('.col').forEach((col) => col.classList.toggle('over', col.contains(document.elementFromPoint(e.clientX, e.clientY))));
    return;
  }
  if (G.state.phase === 'design') {
    const st = V();
    const svg = $('#plan-host svg');
    if (!svg) return;
    const p = svgPoint(svg, e);
    if (drag.kind === 'newfix' || drag.kind === 'fixture') {
      const f0 = drag.kind === 'fixture' ? st.room.fixtures.find((x) => x.uid === drag.arg) : null;
      const id = f0?.id ?? drag.arg;
      const inside = p.x > -0.5 && p.y > -0.5 && p.x < st.room.W + 0.5 && p.y < st.room.D + 0.5;
      if (!inside) { drawDesignPlan({ msg: 'Drop it inside the room', ok: null, hide: f0?.uid }); drag.target = null; return; }
      const f = { ...geo.fixtureAt(st.room, c, id, p.x, p.y, geo.isWallMount(c.fixtures[id]) ? null : f0?.rot), uid: f0?.uid ?? '_new' };
      const v = geo.validateFixture(st.room, c, f, st.room.fixtures);
      drag.target = v.ok ? f : null;
      drawDesignPlan({ ghost: { rect: geo.fixtureRect(c, f), ok: v.ok }, msg: v.ok ? `${c.fixtures[id].name}${geo.isWallMount(c.fixtures[id]) ? ` on the ${WALLS[f.rot].toLowerCase()} wall` : ''}` : v.msg, ok: v.ok, hide: f0?.uid });
    }
    if (drag.kind === 'wall') {
      const w = Number(drag.arg);
      const p0 = svgPoint(svg, { clientX: drag.x0, clientY: drag.y0 });
      const raw = [p0.y - p.y, p.x - p0.x, p.y - p0.y, p0.x - p.x][w];
      const delta = snap(raw);
      const res = geo.resizeRoom(st.room, c, w, delta, c.nb.room);
      drag.target = res.error || !delta ? null : delta;
      if (res.error) drawDesignPlan({ msg: res.error, ok: false });
      else {
        const pr = geo.projectedScore({ ...st, room: res.room }, c, c.nb).volumeScore;
        const dd = pr - drag.proj0;
        drawDesignPlan({ room: res.room, msg: `${WALLS[w]} wall ${delta >= 0 ? 'out' : 'in'} ${fmtFt(Math.abs(delta))} → ${fmtFt(res.room.W)} × ${fmtFt(res.room.D)} · projected score ${drag.proj0} → ${pr} ft³${dd ? ` (${dd > 0 ? '+' : '−'}${Math.abs(dd)})` : ''}`, ok: true });
      }
    }
    if (drag.kind === 'opening') {
      const o = [...st.room.doors, ...st.room.windows].find((x) => x.id === drag.arg);
      const dist = [Math.abs(p.y), Math.abs(st.room.W - p.x), Math.abs(st.room.D - p.y), Math.abs(p.x)];
      // The house door stays in the house wall; nothing else goes there.
      let wall = dist.indexOf(Math.min(...dist));
      if (o.kind === 'interior') wall = geo.HOUSE_WALL;
      else if (wall === geo.HOUSE_WALL) { const d2 = [...dist]; d2[geo.HOUSE_WALL] = Infinity; wall = d2.indexOf(Math.min(...d2)); }
      const L = geo.wallLen(st.room, wall);
      const offset = Math.max(0, Math.min(L - o.width, snap((wall % 2 === 0 ? p.x : p.y) - o.width / 2)));
      const room = structuredClone(st.room);
      Object.assign([...room.doors, ...room.windows].find((x) => x.id === o.id), { wall, offset });
      const bad = geo.validateOpenings(room, c.nb) ?? (room.fixtures.some((f) => !geo.validateFixture(room, c, f, room.fixtures).ok) ? 'A fixture is in the way' : null);
      drag.target = bad ? null : { wall, offset };
      drawDesignPlan({ room, msg: bad ?? `${o.kind === 'exterior' ? 'Outside door' : o.kind === 'interior' ? 'House door' : 'Window'} on the ${WALLS[wall].toLowerCase()} wall`, ok: !bad });
    }
    return;
  }
  if (G.state.phase === 'place' && drag.kind === 'item') drag.target = placePreview(drag.arg, e);
}

function dragDrop(d, e) {
  const st = G.state;
  if (st.phase === 'orient' && (d.kind === 'siteEntry' || d.kind === 'siteRot')) {
    if (d.target) dispatch('setSite', d.target); else render();
    setTimeout(() => setMsg('', null), 1500);
    return;
  }
  if (st.phase === 'sort' && d.kind === 'item') {
    document.querySelectorAll('.col').forEach((col) => col.classList.remove('over'));
    const col = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-drop]');
    if (col) dispatch('move', { uid: d.arg, to: col.dataset.drop });
    return;
  }
  if (st.phase === 'design') {
    if ((d.kind === 'newfix' || d.kind === 'fixture') && d.target) { const { uid, ...f } = d.target; G.ui.sel = null; G.ui.pendingFix = null; dispatch('putFixture', uid === '_new' ? f : { ...f, uid }); }
    else if (d.kind === 'wall' && d.target) dispatch('resize', { wall: Number(d.arg), delta: d.target });
    else if (d.kind === 'opening' && d.target) dispatch('moveOpening', { ref: d.arg, ...d.target });
    else render();
    setTimeout(() => setMsg('', null), 2200);
    return;
  }
  if (st.phase === 'place' && d.kind === 'item') {
    const v = V();
    const onTray = document.elementFromPoint(e.clientX, e.clientY)?.closest('#ribbon');
    if (onTray && v.placed[d.arg]) { dispatch('unplace', { uid: d.arg }); return; }
    if (d.target) { G.ui.sel = null; dispatch('place', { uid: d.arg, spot: d.target }); G.ui.rot = 0; }
    else { const t = placeTarget(d.arg, e); fillStage(); setMsg(t?.bad ?? (t ? geo.validateItem(v, G.content, d.arg, t).msg : 'Drop on the plan or the unfolded wall'), false); }
  }
}

// Clicking an area while an item is selected moves it there (an alternative to dragging).
document.addEventListener('click', (e) => {
  if (G.state.phase !== 'sort' || !G.ui.sel || Date.now() < suppressClick) return;
  if (e.target.closest('[data-drag], button, select')) return;
  const col = e.target.closest('[data-drop]');
  if (col) { const u = G.ui.sel; G.ui.sel = null; dispatch('move', { uid: u, to: col.dataset.drop }); }
});

let resizeTimer;
window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => { if (G.state.phase === 'place' && $('#stage')) { G.ui.stageFor = null; render(); } }, 150); });

boot();
