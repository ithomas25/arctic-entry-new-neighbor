// Phase 2: the seat screen. A pinned ribbon of tools and trays, the live axon on the left, and
// the plan and this seat's wall elevation on the right. Drag anything from the ribbon or the room
// onto either view: a ghost tracks it in both, green where it fits and red with the reason where not.
import { G, dispatch, can, toast, esc, seatName, wallName, itemCard, fixtureCard, goalSymbol, sound, confirmBox, isMod } from './ctx.js';
import { roleOf, fixtureCount, ROLE_NAMES, isGoalItem, MOD } from '../core/state.js';
import { ownerOf } from '../core/permissions.js';
import { renderPlan, ghostMarkup } from './plan.js';
import { renderElevation, elevMap, elevGhost, alongWall } from './elevation.js';
import { RoomView } from '../render/scene.js';
import {
  fixtureTarget, fixtureTargetOnWall, itemTarget, wallTarget, shelfTarget, validateItem, itemName, itemDef,
  fixtureAt, isFinalSpot, modeWord, hostGeom, itemCells, slotSize, ftIn,
} from '../rules/placement.js';
import { ftToCells, wallSpanRect } from '../rules/grid.js';
import { analyze, runCheck, describeCheck } from '../rules/checks.js';
import { computePriorities } from '../rules/priorities.js';
import { itemGoal } from '../rules/priorities.js';

let view = null, viewEl = null;
let drag = null; // { x0, y0, moved }
let pointer = null; // last client {x, y}

export function teardown() {
  if (view) { view.dispose(); view = null; viewEl = null; }
}

const r = () => G.state.round;
const viewSeat = () => G.ui.view;
const actingRole = () => roleOf(G.state, G.ui.seat);

// ---------- screen ----------
export function render(screen) {
  const st = G.state, c = G.content, round = st.round, ui = G.ui;
  if (ui.holding?.kind === 'item' && !st.items[ui.holding.uid]) ui.holding = null;
  const v = viewSeat();
  const role = actingRole();
  const board = c.settings.boards[round.room.board];
  screen.innerHTML = `
    <div class="banner">
      <span class="role-name">${esc(seatName(round.household))}'s porch</span>
      <span class="muted">Round ${round.index + 1} of ${st.householdOrder.length} · ${board.name}, ${board.wFt} × ${board.dFt} ft · ${round.step === 'layout' ? 'Layout' : 'Organization'}</span>
      <span class="spacer"></span>
      <span class="role-badge">${isMod() ? `Moderator, looking at ${esc(seatName(v))}'s wall` : `${esc(seatName(ui.seat))} · ${ROLE_NAMES[role]} · ${wallName(ui.seat)} wall`}</span>
    </div>
    <div class="seat-grid">
      <div class="axon-col"><div id="view-slot"></div>
        <p class="hint small">Live 3D model: everyone's changes appear here as they happen.</p></div>
      <div class="views-col">
        <div class="sheet view-box">
          <div class="view-label">Plan <span class="muted">· ${esc(seatName(v))}'s wall at the top</span></div>
          ${renderPlan({ room: round.room, items: st.items, seat: v, content: c, seats: st.seats, selected: ui.selected, overlay: ui.overlay, step: round.step })}
          <div class="legend">
            <span><i style="background:${c.settings.palette.zoneCold}"></i>Cold</span>
            <span><i style="background:${c.settings.palette.zoneBuffer}"></i>Buffer</span>
            <span><i style="background:${c.settings.palette.zoneWarm}"></i>Warm-side</span>
            <span><i style="background:repeating-linear-gradient(-45deg,#D9D6CF 0 3px,#6B675F 3px 4px)"></i>Another wall's</span>
            <span>⋯ clear path</span>
          </div>
        </div>
        <div class="sheet view-box">
          <div class="view-label">Elevation <span class="muted">· ${esc(seatName(v))}'s wall, seen from inside</span></div>
          ${renderElevation({ room: round.room, items: st.items, wall: v, content: c, selected: ui.selected, seatName: seatName(v) })}
        </div>
        <div class="ghost-msg" id="ghost-msg">${esc(idleHint(role, round.step))}</div>
      </div>
    </div>
    <div class="info-grid">${infoPanels(role)}</div>`;
  mountView();
  if (ui.holding && pointer) updateGhost();
}

function idleHint(role, step) {
  if (isMod()) return 'You can watch any wall and play Consultant cards. Players do the placing.';
  if (step === 'layout') return 'Drag fixtures from the ribbon onto the plan or your wall elevation. Shelves and hook rails go on your own wall; floor fixtures go anywhere.';
  if (role === 'household') return "Drag items for your goals from the ribbon. Drag them onto a shelf or hook in the elevation if it's your wall, or onto the floor for a Wall player to put away.";
  if (role === 'doorkeeper') return 'Bring items in from the outside pile, and send floor items outside to make room. You stock your own wall too.';
  return 'Pick up floor items and drag them onto the shelves and hooks of your wall in the elevation. Everyday items in the ribbon are free for anyone to bring in.';
}

function mountView() {
  const st = G.state, round = st.round, ui = G.ui;
  if (!viewEl) {
    viewEl = document.createElement('div');
    viewEl.className = 'sheet view3d';
    const holder = document.createElement('div');
    holder.style.cssText = 'position:absolute;inset:0';
    viewEl.appendChild(holder);
    viewEl.insertAdjacentHTML('beforeend', '<div class="view-tools"><button class="small" data-act="spin" title="Start or stop the slow turn">Turn</button></div>');
    view = new RoomView(holder, G.content, { autoRotate: true, spin: 0.0015 });
  }
  document.getElementById('view-slot').appendChild(viewEl);
  view.update({ room: round.room, items: st.items, seat: viewSeat(), showAll: true, selected: ui.selected, overlay: ui.overlay, justPlaced: ui.justPlaced });
  ui.justPlaced = null;
  const fold = `${round.index}`;
  if (ui.lastFoldKey !== fold) { ui.lastFoldKey = fold; view.foldIn(); }
}

// ---------- ribbon ----------
export function ribbon() {
  const st = G.state, c = G.content, round = st.round, ui = G.ui;
  const role = actingRole();
  const h = ui.holding;
  const tools = [];
  if (h) {
    const name = h.kind === 'fixture' ? c.fixtures[h.fixtureId].name : itemName(c, st.items[h.uid]);
    tools.push(`<span class="holding-chip">Holding <b>${esc(name)}</b></span>`);
    tools.push('<button class="small" data-act="rotate" title="R">↻ Rotate</button>');
    if (h.kind === 'item') {
      const def = itemDef(c, st.items[h.uid]);
      tools.push(`<span class="seg" role="group" aria-label="Where it goes">${['auto', 'floor', 'overhead'].map((m) => {
        const okm = m === 'auto' || m === 'floor' || def.placements.includes(m);
        return `<button class="${h.mode === m ? 'on' : ''}" data-act="mode" data-arg="${m}" ${okm ? '' : 'disabled'} aria-pressed="${h.mode === m}">${m === 'auto' ? 'Auto' : m === 'floor' ? 'Floor' : 'Overhead'}</button>`;
      }).join('')}</span>`);
      if (h.from === 'room') tools.push('<button class="small" data-act="returnToPool">Remove from porch</button>');
      if (role === 'doorkeeper' && h.from === 'room' && round.room.placements[h.uid]?.mode === 'floor') tools.push('<button class="small" data-act="sendOutside">Send outside</button>');
    } else if (h.uid) tools.push('<button class="small" data-act="removeFixture">Remove fixture</button>');
    tools.push('<button class="small ghost" data-act="cancel" title="Esc">Cancel</button>');
  } else {
    tools.push(`<span class="hint">${round.step === 'layout' ? 'Drag a fixture onto the plan or your wall.' : 'Drag an item onto the plan or elevation. Click anything in the room to pick it up.'}</span>`);
  }
  const right = [];
  if (round.step === 'layout') {
    const min = c.settings.boards[round.room.board].minFixtures;
    const n = fixtureCount(round.room);
    right.push(`<span class="small">${n}/${min} fixtures · agreed ${round.agree.filter(Boolean).length}/4</span>`);
    if (isMod()) right.push('<button class="small" data-act="lockLayout">Lock layout now</button>');
    else {
      const ag = can('toggleAgree');
      right.push(`<button class="${round.agree[ui.seat] ? 'on small' : 'primary small'}" data-act="agree" ${ag.ok ? '' : `disabled title="${esc(ag.reason)}"`}>${round.agree[ui.seat] ? '✓ Agreed' : 'I agree with this layout'}</button>`);
    }
  } else if (role === 'household' || isMod()) {
    right.push('<button class="primary small" data-act="endStep">End Organization</button>');
  }
  right.push(`<button class="small ghost" data-act="toggleTray" aria-expanded="${!ui.trayHidden}">${ui.trayHidden ? 'Show tray ▾' : 'Hide tray ▴'}</button>`);
  return `<div class="ribbon-tools">${tools.join('')}<span class="spacer"></span>${right.join('')}</div>
    <div class="ribbon-tray">${round.step === 'layout' ? fixtureTray() : itemTray(role)}</div>`;
}

function fixtureTray() {
  const c = G.content, h = G.ui.holding;
  const note = (f) => (f.mount.length === 2 ? 'your wall or floor' : f.mount[0] === 'wall' ? 'your wall' : 'floor');
  return `<div class="tray-group"><span class="tray-label">Fixtures</span><div class="tray-row">${c.fixtureList.map((f) => fixtureCard(f, { held: h?.kind === 'fixture' && h.fixtureId === f.id && !h.uid, note: note(f) })).join('')}</div></div>`;
}

function itemTray(role) {
  const st = G.state, c = G.content, round = st.round, ui = G.ui;
  const pool = st.pool.map((u) => st.items[u]);
  const held = (u) => ui.holding?.uid === u;
  const card = (rec, note = '', drag = true) => itemCard({ rec, act: drag ? 'holdPool' : 'noop', arg: rec.uid, compact: true, held: held(rec.uid), drag: drag ? `item:${rec.uid}` : null, note });
  const mine = pool.filter((x) => isGoalItem(c, x) && x.forHousehold === round.household);
  const general = pool.filter((x) => !isGoalItem(c, x));
  const groups = [];
  groups.push(group(`For ${esc(seatName(round.household))}'s goals`, mine.map((x) => card(x, x.lentFrom != null ? `lent by ${esc(seatName(x.lentFrom))}` : '', role === 'household')).join('') || '<span class="hint">Nothing left in the pool for these goals.</span>', role === 'household' ? '' : 'Only the Household brings these in'));
  groups.push(group('Everyday and Missing pieces', general.map((x) => card(x)).join('') || '<span class="hint">None left.</span>', 'Anyone can bring these in'));
  if (role === 'doorkeeper') groups.push(group('Outside pile', st.outside.map((u) => card(st.items[u], st.items[u].outsideSince < round.index ? 'from an earlier porch' : '')).join('') || '<span class="hint">Nothing outside.</span>', 'Only you can reach it'));
  // A later Household sees what's waiting for their own porch, and can lend it now.
  const seat = ui.seat;
  if (seat !== round.household && seat !== MOD && st.households[seat]) {
    const later = pool.filter((x) => isGoalItem(c, x) && x.forHousehold === seat);
    const asked = (u) => (st.borrows ?? []).find((b) => b.uid === u && b.status === 'asked');
    groups.push(group('Yours, for your porch later', later.map((x) => `<div class="lend">${card(x, asked(x.uid) ? `<b>${esc(seatName(round.household))} asks to borrow it</b>` : '', false)}
      <button class="small" data-act="lend" data-arg="${x.uid}">Lend to ${esc(seatName(round.household))}</button>${asked(x.uid) ? `<button class="small ghost" data-act="keep" data-arg="${x.uid}">Keep it</button>` : ''}</div>`).join('') || '<span class="hint">Nothing waiting.</span>', 'Lend if they are short'));
  }
  if (role === 'household') {
    const others = pool.filter((x) => isGoalItem(c, x) && x.forHousehold !== round.household && (st.households[round.household].goals.includes(itemGoal(c, x))));
    const asked = (u) => (st.borrows ?? []).find((b) => b.uid === u);
    groups.push(group("Others' items you could borrow", others.map((x) => `<div class="lend">${card(x, `${esc(seatName(x.forHousehold))}'s`, false)}
      ${asked(x.uid)?.status === 'asked' ? '<span class="small muted">Asked</span>' : asked(x.uid)?.status === 'kept' ? '<span class="small muted">They kept it</span>' : `<button class="small" data-act="askBorrow" data-arg="${x.uid}">Ask to borrow</button>`}</div>`).join('') || '<span class="hint">Nobody else drafted items for your goals.</span>', 'Same goals, drafted for someone else'));
  }
  return groups.join('');
}

function group(title, body, sub = '') {
  return `<div class="tray-group"><span class="tray-label">${title}${sub ? `<br><span class="muted">${sub}</span>` : ''}</span><div class="tray-row">${body}</div></div>`;
}

// ---------- info panels ----------
function infoPanels(role) {
  const parts = [prioritiesPanel(), liveChecks()];
  if (r().step === 'organize') parts.push(role === 'household' ? questionsForYou() : consultantPanel());
  if (G.state.winter?.enabled) parts.push(winterPreview());
  parts.push(openQuestionPanel());
  return parts.join('');
}

function prioritiesPanel() {
  const st = G.state, c = G.content, round = st.round;
  const hh = st.households[round.household];
  const pri = computePriorities({ room: round.room, items: st.items }, hh, c, st.padding);
  const bar = (x, label, color) => `<div class="pri-row"><span>${label}</span><span class="num">${x.earned}/${x.target}</span>
    <span class="meter"><span style="width:${Math.min(100, (x.earned / Math.max(1, x.target)) * 100)}%;${color ? `background:${color}` : ''}"></span></span>${x.met ? '<span class="pass">✓</span>' : '<span></span>'}</div>`;
  const bonuses = [...pri.goals, ...pri.generic].flatMap((x) => x.sources.filter((s) => s.bonus));
  return `<div class="panel stack"><h3>${esc(seatName(round.household))}'s priorities</h3>
    <p class="hint">Items earn points once they're in a final spot. Goal points count only for their goal; the rest count for any goal.</p>
    ${pri.goals.map((g) => bar(g, `${goalSymbol(c.goals[g.id], 14)} ${esc(c.goals[g.id].name)}`, c.goals[g.id].color)).join('')}
    ${pri.generic.map((g) => bar(g, esc(g.name))).join('')}
    ${bonuses.length ? `<p class="small" style="margin:0"><b>Bonuses:</b> ${bonuses.map((b) => `${esc(b.label)} (+${b.pts})`).join('; ')}</p>` : ''}
    <details><summary class="small">Placement bonuses for these goals</summary><ul class="small">${hh.goals.flatMap((g) => c.goals[g].bonuses.map((b) => `<li>${esc(b.label)}: +${b.points} ${b.cat === 'goal' ? esc(c.goals[g].name) : esc(c.settings.priorityCategories.find((x) => x.id === b.cat)?.name ?? b.cat)}</li>`)).join('')}</ul></details>
  </div>`;
}

function liveChecks() {
  const st = G.state, c = G.content, round = st.round;
  const a = analyze({ room: round.room, items: st.items }, c);
  const rows = [runCheck(a, { type: 'clearPath' }, c), runCheck(a, { type: 'doorSwingsClear' }, c)];
  return `<div class="panel"><h3>Right now</h3><ul class="checks">${rows.map((x) => `<li><span class="mark ${x.pass ? 'pass' : 'fail'}">${x.pass ? '✓' : '✗'}</span><span>${esc(x.detail)}</span></li>`).join('')}</ul></div>`;
}

function consultantPanel() {
  const st = G.state, c = G.content, round = st.round;
  const target = G.ui.selected && round.room.placements[G.ui.selected] ? G.ui.selected : null;
  const card = c.consultant[G.ui.consultantCard] ?? c.consultantList[0];
  return `<div class="panel stack"><h3>Consultant cards</h3>
    <p class="hint">Bring what you know as a question, never a grade. Click an item in the room, pick the card that fits, and ask it out loud. ${esc(seatName(round.household))} decides and answers; their answer goes on their Porch Brief.</p>
    <select id="consultant-card" data-change="consultantPick" aria-label="Consultant card">${c.consultantList.map((k) => `<option value="${k.id}" ${k.id === card.id ? 'selected' : ''}>${esc(k.name)}</option>`).join('')}</select>
    <div class="small"><b>Play it when:</b> ${esc(card.playWhen)}<br><b>Ask:</b> "${esc(card.ask)}"</div>
    <button data-act="playConsultant" ${target ? '' : 'disabled'}>${target ? `Ask about ${esc(itemName(c, st.items[target]))}` : 'Click an item in the room first'}</button>
  </div>`;
}

function questionsForYou() {
  const st = G.state, c = G.content, round = st.round;
  const list = st.households[round.household].consultant.map((q, i) => [q, i]).filter(([q]) => q.round === round.index);
  if (!list.length) return '<div class="panel"><h3>Consultant questions</h3><p class="hint">When a helper asks a Consultant question about an item, it shows up here for you to answer.</p></div>';
  return `<div class="panel stack"><h3>Questions for you</h3>
    ${list.map(([q, i]) => { const k = c.consultant[q.cardId]; return `<div><b>${esc(k.name)}</b> <span class="small muted">on ${esc(itemName(c, st.items[q.itemUid]))}, from ${esc(q.seat === MOD ? 'the moderator' : seatName(q.seat))}</span>
      <p class="small" style="margin:.2rem 0">"${esc(k.ask)}"</p>
      <textarea data-change="answerNow" data-arg="${i}" placeholder="Move it, keep it and say why, or take it out…">${esc(q.answer)}</textarea></div>`; }).join('')}
  </div>`;
}

function winterPreview() {
  const c = G.content;
  return `<details class="panel"><summary><b>Winter is coming</b> <span class="hint">what it might bring</span></summary>
    <p class="hint" style="margin-top:.5rem">At the end, ${c.settings.winter.conditions} of these conditions will test every porch. Nobody knows which yet, so prepare for any of them.</p>
    ${c.winterList.map((w) => `<div style="margin-top:.4rem"><b>${esc(w.name)}</b> <span class="small muted">${esc(w.scene)}</span><ul class="small" style="padding-left:1rem;margin:.2rem 0">${w.checks.map((ch) => `<li>${esc(describeCheck(ch, c))}</li>`).join('')}</ul></div>`).join('')}
  </details>`;
}

function openQuestionPanel() {
  return `<details class="panel"><summary><b>Log an open question</b> <span class="hint">Disagreements are data</span></summary>
    <textarea id="open-q" placeholder="Something the table didn't agree on…" style="margin-top:.5rem"></textarea>
    <button class="small" data-act="openQuestion" style="margin-top:.4rem">Add to the Brief</button></details>`;
}

// ---------- drag and drop ----------
const planSvg = () => document.querySelector('svg.plan');
const elevSvg = () => document.querySelector('svg.elev');
const inside = (el, x, y) => { if (!el) return false; const b = el.getBoundingClientRect(); return x >= b.left && x <= b.right && y >= b.top && y <= b.bottom; };
function toLocal(svg, rootSel, x, y) {
  const root = svg.querySelector(rootSel);
  const p = svg.createSVGPoint(); p.x = x; p.y = y;
  const q = p.matrixTransform(root.getScreenCTM().inverse());
  return [q.x, q.y];
}

// Work out where the held thing would land for the pointer at (x, y).
function pendingAt(x, y) {
  const st = G.state, c = G.content, room = st.round.room, h = G.ui.holding;
  const wall = viewSeat();
  const m = elevMap(room, wall, c);
  let target, box = null, planRect = null;
  if (inside(planSvg(), x, y)) {
    const pt = toLocal(planSvg(), '#plan-root', x, y);
    if (h.kind === 'fixture') {
      target = fixtureTarget(room, c, h.fixtureId, pt, h.rot, wall);
    } else {
      const rec = st.items[h.uid], def = itemDef(c, rec);
      const mode = h.mode === 'auto' ? autoMode(room, def, pt, wall) : h.mode;
      target = itemTarget(room, c, st.items, h.uid, mode, pt, h.rot, wall);
    }
  } else if (inside(elevSvg(), x, y)) {
    const [ex, ey] = toLocal(elevSvg(), '#elev-root', x, y);
    const along = m.toAlong(ex), ft = m.toFt(ey);
    if (h.kind === 'fixture') {
      const def = c.fixtures[h.fixtureId];
      target = def.mount.includes('wall') ? fixtureTargetOnWall(room, c, h.fixtureId, wall, along)
        : fixtureTarget(room, c, h.fixtureId, frontPoint(room, wall, along, ftToCells(def.dims.d, c.settings) / 2 + 1), h.rot, wall);
    } else target = itemFromElevation(room, along, ft, wall);
  } else return null;
  if (!target) return null;
  planRect = target.rect;
  box = elevBox(room, target, wall);
  const type = h.kind === 'fixture' ? 'placeFixture' : 'placeItem';
  const payload = h.kind === 'fixture' ? { ...target, uid: h.uid } : { uid: h.uid, target };
  return { type, payload, planRect, box, m };
}

// A plan point just in front of a wall, `depth` cells out.
function frontPoint(room, wall, along, depth) {
  return [[along, depth], [room.W - depth, along], [along, room.D - depth], [depth, along]][wall];
}

function autoMode(room, def, pt, wall) {
  const cell = [Math.floor(pt[0]), Math.floor(pt[1])];
  const host = fixtureAt(room, cell);
  if (host) {
    const hd = G.content.fixtures[host.fixtureId];
    if ((hd.flags ?? []).includes('freezer') && def.placements.includes('container')) return 'container';
    if (hd.levels?.length && def.placements.includes('shelf')) return 'shelf';
  }
  const dist = [pt[1], room.W - pt[0], room.D - pt[1], pt[0]][wall];
  if (def.placements.includes('wall') && dist <= ftToCells(def.dims.d, G.content.settings) + 1) return 'wall';
  if (!def.placements.includes('floor') && def.placements.includes('overhead') && !def.placements.includes('wall')) return 'overhead';
  return 'floor';
}

function itemFromElevation(room, along, ft, wall) {
  const st = G.state, c = G.content, h = G.ui.holding, rec = st.items[h.uid], def = itemDef(c, rec);
  const s = c.settings;
  if (h.mode !== 'floor' && (ft >= s.heights.overheadBottomFt || h.mode === 'overhead') && def.placements.includes('overhead')) {
    const size = itemCells(c, rec, h.rot);
    const len = wall % 2 === 0 ? size.w : size.d;
    const offset = Math.max(0, Math.min((wall % 2 === 0 ? room.W : room.D) - len, Math.round(along - len / 2)));
    const r2 = wallSpanRect(room, wall, offset, len, wall % 2 === 0 ? size.d : size.w);
    return { mode: 'overhead', rot: h.rot, rect: r2 };
  }
  if (h.mode !== 'floor') {
    const host = room.fixtures.find((f) => f.mount === 'wall' && f.wall === wall && (() => { const g = hostGeom(f); return along >= g.start && along <= g.start + g.len; })());
    const hd = host && c.fixtures[host.fixtureId];
    if (host && hd.levels?.length && def.placements.includes('shelf') && ft <= hd.dims.h + 2) {
      let level = 0;
      hd.levels.forEach((l, i) => { if (ft >= l.heightFt) level = i; });
      return shelfTarget(room, c, rec, host.uid, level, along - hostGeom(host).start, h.rot);
    }
    if (def.placements.includes('wall')) return wallTarget(room, c, rec, wall, along, ft - def.dims.h / 2, h.rot);
  }
  const size = itemCells(c, rec, h.rot);
  return { mode: 'floor', rot: h.rot, rect: (() => {
    const len = wall % 2 === 0 ? size.w : size.d;
    const offset = Math.max(0, Math.min((wall % 2 === 0 ? room.W : room.D) - len, Math.round(along - len / 2)));
    return wallSpanRect(room, wall, offset, len, wall % 2 === 0 ? size.d : size.w);
  })() };
}

// The ghost's box on this wall's elevation, if the target shows there.
function elevBox(room, t, wall) {
  const c = G.content;
  if (t.fixtureId) {
    const def = c.fixtures[t.fixtureId];
    const a = alongWall(room, wall, t.rect);
    if (t.mount === 'wall' ? t.wall !== wall : a.dist > 6) return null;
    const b = def.mountHeightFt ?? 0;
    return { a0: a.a0, a1: a.a1, y0: b, y1: b + def.dims.h };
  }
  const rec = G.state.items[G.ui.holding.uid], def = itemDef(c, rec);
  if (t.mode === 'shelf') {
    const host = room.fixtures.find((f) => f.uid === t.host);
    if (!host || host.mount !== 'wall' || host.wall !== wall) return null;
    const g = hostGeom(host), sz = slotSize(c, rec, t.rot ?? 0);
    const lv = c.fixtures[host.fixtureId].levels[t.level].heightFt;
    return { a0: g.start + t.along, a1: g.start + t.along + sz.along, y0: lv, y1: lv + def.dims.h };
  }
  if (t.mode === 'wall') {
    if (t.wall !== wall) return null;
    const a = alongWall(room, wall, t.rect);
    return { a0: a.a0, a1: a.a1, y0: t.y, y1: t.y + def.dims.h };
  }
  if (!t.rect) return null;
  const a = alongWall(room, wall, t.rect);
  if (a.dist > 6) return null;
  if (t.mode === 'overhead') return { a0: a.a0, a1: a.a1, y0: Math.max(3.5, c.settings.units.wallHeightFt - def.dims.h), y1: c.settings.units.wallHeightFt };
  if (t.mode === 'floor') return { a0: a.a0, a1: a.a1, y0: 0, y1: def.dims.h };
  return null;
}

function updateGhost() {
  const pg = document.querySelector('#ghost'), eg = document.querySelector('#elev-ghost');
  const msg = document.getElementById('ghost-msg');
  if (!pg || !eg || !pointer || !G.ui.holding) return;
  const p = pendingAt(pointer.x, pointer.y);
  if (!p) { pg.innerHTML = ''; eg.innerHTML = ''; G.ui.pending = null; return; }
  const res = can(p.type, p.payload);
  let warn;
  if (res.ok && p.type === 'placeItem') warn = validateItem(G.state.round.room, G.content, G.state.items, p.payload.uid, p.payload.target).warn;
  G.ui.pending = { ...p, ok: res.ok, reason: res.reason };
  const pal = G.content.settings.palette;
  pg.innerHTML = p.planRect ? ghostMarkup(p.planRect, res.ok, warn, pal) : '';
  eg.innerHTML = elevGhost(p.m, p.box, res.ok, warn, pal);
  const t = p.payload.target;
  const where = t?.mode === 'shelf' ? ` on the ${G.content.fixtures[G.state.round.room.fixtures.find((f) => f.uid === t.host)?.fixtureId]?.levels?.[t.level]?.name ?? 'shelf'}`
    : t?.mode === 'wall' ? `, hung at ${ftIn(t.y)}` : t?.mode ? ` ${modeWord(t.mode)}` : '';
  msg.className = `ghost-msg ${!res.ok ? 'bad' : warn ? 'warn' : 'ok'}`;
  msg.textContent = !res.ok ? res.reason : warn ? `Fits${where}, but: ${warn}` : `Fits${where}. Release or click to place.`;
}

function place() {
  const p = G.ui.pending;
  if (!p) return false;
  if (!p.ok) { toast(p.reason); return false; }
  const held = G.ui.holding;
  const before = goalsMetCount();
  G.ui.holding = null; G.ui.pending = null;
  if (held.kind === 'item') { G.ui.justPlaced = held.uid; G.ui.selected = held.uid; }
  if (!dispatch(p.type, p.payload)) { G.ui.holding = held; return false; }
  const after = goalsMetCount();
  sound(after > before ? 'chime' : 'drop');
  if (after > before) toast('A goal is met: it has all the points it needs.');
  clearGhosts();
  return true;
}

function goalsMetCount() {
  const st = G.state;
  if (st.phase !== 'summer') return 0;
  return computePriorities({ room: st.round.room, items: st.items }, st.households[st.round.household], G.content, st.padding).goals.filter((g) => g.met).length;
}

function clearGhosts() {
  for (const s of ['#ghost', '#elev-ghost']) { const g = document.querySelector(s); if (g) g.innerHTML = ''; }
}

function hold(h, selected) {
  if (isMod()) { G.ui.selected = selected; G.render(); return; }
  G.ui.holding = { mode: 'auto', rot: 0, ...h };
  G.ui.selected = selected;
  sound('pick');
  G.render();
}

// Pick something up from the plan or the elevation.
function pickAt(x, y, target) {
  const st = G.state, room = st.round.room, seat = G.ui.seat;
  const hit = target?.closest?.('[data-uid]');
  if (hit && elevSvg()?.contains(hit)) return pickThing(hit.dataset.kind, hit.dataset.uid);
  if (!inside(planSvg(), x, y)) return false;
  const pt = toLocal(planSvg(), '#plan-root', x, y);
  const cell = [Math.floor(pt[0]), Math.floor(pt[1])];
  const inRect = (rc) => cell[0] >= rc.x && cell[0] < rc.x + rc.w && cell[1] >= rc.y && cell[1] < rc.y + rc.d;
  if (st.round.step === 'organize') {
    const order = { floor: 0, shelf: 1, wall: 2, overhead: 3 };
    const hits = Object.entries(room.placements).filter(([, p]) => order[p.mode] !== undefined && inRect(p.rect))
      .sort((a, b) => (ownerOf(room, a[1]) === seat ? -1 : 0) - (ownerOf(room, b[1]) === seat ? -1 : 0) || order[a[1].mode] - order[b[1].mode]);
    if (hits.length) return pickThing('item', hits[0][0]);
  }
  const f = fixtureAt(room, cell);
  if (f) return pickThing('fixture', f.uid);
  G.ui.selected = null; G.render();
  return false;
}

function pickThing(kind, uid) {
  const st = G.state, room = st.round.room, seat = G.ui.seat;
  if (kind === 'fixture') {
    const f = room.fixtures.find((x) => x.uid === uid);
    if (!f) return false;
    if (st.round.step !== 'layout') { G.ui.selected = f.uid; G.render(); return false; }
    if (f.mount === 'wall' && f.wall !== seat && !isMod()) { toast(`That's on ${seatName(f.wall)}'s wall`); return false; }
    hold({ kind: 'fixture', fixtureId: f.fixtureId, uid: f.uid, rot: f.rot }, f.uid);
    return true;
  }
  const p = room.placements[uid];
  if (!p || st.round.step !== 'organize') return false;
  const o = ownerOf(room, p);
  if (o >= 0 && o !== seat && !isMod()) { toast(`It's on ${seatName(o)}'s wall. Ask them to move it.`); G.ui.selected = uid; G.render(); return false; }
  hold({ kind: 'item', uid, mode: p.mode === 'floor' ? 'auto' : 'auto', rot: p.rot ?? 0, from: 'room' }, uid);
  return true;
}

document.addEventListener('pointerdown', (e) => {
  if (G.state?.phase !== 'summer' || G.ui.console) return;
  const card = e.target.closest('[data-drag]');
  const overView = inside(planSvg(), e.clientX, e.clientY) || inside(elevSvg(), e.clientX, e.clientY);
  pointer = { x: e.clientX, y: e.clientY };
  if (card) {
    if (card.disabled) return;
    const [kind, id] = card.dataset.drag.split(':');
    if (kind === 'fixture') hold({ kind: 'fixture', fixtureId: id }, null);
    else {
      const rec = G.state.items[id];
      const where = rec.loc === 'outside' ? 'outside' : 'pool';
      hold({ kind: 'item', uid: id, from: where }, id);
    }
    drag = { x0: e.clientX, y0: e.clientY, moved: false };
    e.preventDefault();
    return;
  }
  if (!overView) return;
  e.preventDefault();
  if (G.ui.holding && !drag) { updateGhost(); place(); return; }
  if (pickAt(e.clientX, e.clientY, e.target)) drag = { x0: e.clientX, y0: e.clientY, moved: false };
});

document.addEventListener('pointermove', (e) => {
  if (G.state?.phase !== 'summer' || !G.ui.holding) return;
  pointer = { x: e.clientX, y: e.clientY };
  if (drag && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 6) drag.moved = true;
  updateGhost();
});

document.addEventListener('pointerup', (e) => {
  if (!drag) return;
  const d = drag;
  drag = null;
  if (!d.moved || !G.ui.holding) return; // a click: keep holding, click again to place
  pointer = { x: e.clientX, y: e.clientY };
  if (inside(planSvg(), e.clientX, e.clientY) || inside(elevSvg(), e.clientX, e.clientY)) { updateGhost(); place(); }
});

// Clicks on draggable cards are handled on pointerdown.
export function swallowClick(el) { return !!el.closest?.('[data-drag]'); }

export function onKey(e) {
  if (e.key === 'Escape' && G.ui.holding) { G.ui.holding = null; G.ui.pending = null; clearGhosts(); G.render(); }
  if ((e.key === 'r' || e.key === 'R') && G.ui.holding) acts.rotate();
}

export const acts = {
  spin: () => { if (view) view.autoRotate = !view.autoRotate; },
  toggleTray: () => {
    G.ui.trayHidden = !G.ui.trayHidden;
    try { localStorage.setItem('ae-tray-hidden', G.ui.trayHidden ? '1' : '0'); } catch { /* per-viewer convenience only */ }
    G.render();
  },
  agree: () => dispatch('toggleAgree'),
  lockLayout: async () => { if (await confirmBox('Lock the layout for everyone and start Organization?', 'Lock layout')) dispatch('lockLayout'); },
  holdFixture: (a) => hold({ kind: 'fixture', fixtureId: a }, null),
  holdPool: (a) => hold({ kind: 'item', uid: a, from: G.state.items[a].loc }, a),
  mode: (a) => { G.ui.holding.mode = a; G.render(); },
  rotate: () => { if (G.ui.holding) { G.ui.holding.rot = (G.ui.holding.rot + 1) % 2; G.render(); updateGhost(); } },
  cancel: () => { G.ui.holding = null; G.ui.pending = null; clearGhosts(); G.render(); },
  removeFixture: () => { const uid = G.ui.holding.uid; G.ui.holding = null; G.ui.selected = null; if (!dispatch('removeFixture', { uid })) G.render(); },
  returnToPool: () => {
    const uid = G.ui.holding.uid;
    const name = itemName(G.content, G.state.items[uid]);
    G.ui.holding = null; G.ui.selected = null;
    if (dispatch('returnToPool', { uid })) { sound('pick'); toast(`${name} is back in the pool.`); } else G.render();
  },
  sendOutside: () => { const uid = G.ui.holding.uid; G.ui.holding = null; G.ui.selected = null; if (dispatch('sendOutside', { uid })) sound('drop'); else G.render(); },
  askBorrow: (a) => { if (dispatch('askBorrow', { uid: a })) toast(`Asked ${seatName(G.state.items[a].forHousehold)} to lend it.`); },
  lend: (a) => { const name = itemName(G.content, G.state.items[a]); if (dispatch('lendItem', { uid: a })) toast(`${name} is lent to ${seatName(G.state.round.household)}.`); },
  keep: (a) => dispatch('declineBorrow', { uid: a }),
  endStep: async () => {
    const left = Object.entries(G.state.round.room.placements).filter(([u, p]) => !isFinalSpot(G.content, G.state.items[u], p)).length;
    const msg = left ? `${left} item${left > 1 ? 's are' : ' is'} not in a final spot and will go outside for the next household. End this porch?` : 'End Organization and save this porch?';
    if (await confirmBox(msg, 'End this porch')) { G.ui.holding = null; G.ui.selected = null; dispatch('endStep'); }
  },
  consultantPick: (a, el) => { G.ui.consultantCard = el.value; G.render(); },
  answerNow: (a, el) => {
    const prev = G.render; G.render = () => {};
    dispatch('answerConsultant', { household: G.state.round.household, index: Number(a), answer: el.value });
    G.render = prev;
  },
  playConsultant: () => {
    const cardId = document.getElementById('consultant-card').value;
    G.ui.consultantCard = cardId;
    const card = G.content.consultant[cardId];
    if (dispatch('playConsultant', { cardId, itemUid: G.ui.selected })) toast(`${card.name}: "${card.ask}" Sent to the Household to answer.`);
  },
  openQuestion: () => {
    const t = document.getElementById('open-q').value;
    if (dispatch('addOpenQuestion', { text: t })) toast('Added to the Porch Brief as an open question.');
  },
};

