// Shared UI context: the one game state, UI-only state, and small helpers.
// The UI never edits game state directly; it always goes through dispatch().
import { apply } from '../core/reducer.js';
import { canPerform } from '../core/permissions.js';
import { roleOf, ROLE_NAMES, MOD } from '../core/state.js';
import { net, send } from './net.js';
import { itemAxon, fixtureAxon } from './axon.js';
import { itemGoal } from '../rules/priorities.js';

export const G = {
  content: null,
  state: null,
  ui: {
    // seat: who this screen acts as (0-3, or MOD). view: whose wall the screen shows (0-3).
    seat: 0, view: 0, screen: 'landing', holding: null, selected: null, overlay: false, muted: false, justPlaced: null,
    winterPorch: 0, highlightCheck: null, lastFoldKey: null,
  },
  views: {},
  render: () => {},
};

export function dispatch(type, payload = {}, seat = G.ui.seat) {
  const action = { type, seat, payload, at: Date.now() };
  if (net.mode === 'online') {
    const check = canPerform(G.state, action, G.content);
    if (!check.ok) { toast(check.reason); return false; }
    send(action);
    return true;
  }
  const res = apply(G.state, action, G.content);
  if (res.error) { toast(res.error); return false; }
  G.state = res.state;
  G.render();
  return true;
}

export const can = (type, payload = {}, seat = G.ui.seat) => canPerform(G.state, { type, seat, payload }, G.content);
export const isMod = () => G.ui.seat === MOD;

// Runs fn(value) once when a dialog's form is submitted (value = the button's value)
// or when it's closed another way (Esc gives ''). Doesn't depend on the close event alone,
// which some browsers delay while the page is in the background.
export function onDialogDone(dlg, fn) {
  let done = false;
  const finish = (v) => { if (done) return; done = true; fn(v); };
  dlg.querySelector('form')?.addEventListener('submit', (e) => finish(e.submitter?.value ?? ''));
  dlg.onclose = () => finish(dlg.returnValue);
}

// In-page confirmation (embedded pages can't rely on window.confirm).
export function confirmBox(message, okLabel = 'Yes') {
  const dlg = document.getElementById('dialog');
  dlg.innerHTML = `<form method="dialog" class="stack"><p>${esc(message)}</p>
    <div class="row"><button class="primary" value="ok">${esc(okLabel)}</button><button value="cancel">Not yet</button></div></form>`;
  dlg.returnValue = '';
  dlg.showModal();
  return new Promise((resolve) => onDialogDone(dlg, (v) => resolve(v === 'ok')));
}

// True when the page runs inside a frame (as a published artifact), where printing is unavailable.
export const framed = (() => { try { return window.self !== window.top; } catch { return true; } })();

let toastTimer;
export function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
}

export const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const seatName = (i) => G.state.seats?.[i]?.name ?? G.content.settings.seatNames[i];
export const wallName = (i) => G.content.settings.seatNames[i];
export const roleName = (seat) => ROLE_NAMES[roleOf(G.state, seat)] ?? '';
export const goalColor = (gid) => G.content.goals[gid]?.color ?? null;

export function goalSymbol(g, size = 22) {
  const c = g.color;
  if (g.symbol === 'triangle') return `<svg class="sym" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true"><path d="M12 3 22 20H2z" fill="${c}" stroke="#1E1E1E" stroke-width="1.2"/></svg>`;
  if (g.symbol === 'circle') return `<svg class="sym" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="${c}" stroke="#1E1E1E" stroke-width="1.2"/></svg>`;
  return `<svg class="sym" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true"><path d="m12 2 3 7h7l-5.5 4.5 2 7.5-6.5-4.5L5.5 21l2-7.5L2 9h7z" fill="${c}" stroke="#1E1E1E" stroke-width="1.2"/></svg>`;
}

export function tagChips(tags) {
  const t = G.content.settings.tags;
  return tags.map((x) => `<span class="tag" title="${esc(t[x].label)}">${t[x].icon} ${esc(t[x].label)}</span>`).join('');
}

// Points an item earns once it's in a final spot, as short chips: "+3 Hunting", "+1 Storage".
export function pointChips(def, rec = null) {
  const c = G.content;
  const p = def.points ?? {};
  const goal = rec ? itemGoal(c, rec) : (c.goals[def.kit] ? def.kit : null);
  const out = [];
  if (goal && p.goal) out.push(`<span class="pts" style="--c:${c.goals[goal].color}">+${p.goal} ${esc(c.goals[goal].name)}</span>`);
  for (const [k, n] of Object.entries(p.generic ?? {})) out.push(`<span class="pts">+${n} ${esc(c.settings.priorityCategories.find((x) => x.id === k)?.name ?? k)}</span>`);
  return out.join('');
}

// An item card: its axon drawing at true scale, goal colour, size and points.
// Cards can be dragged onto the plan or elevation (data-drag) or clicked (data-act).
export function itemCard({ itemId, rec, act, arg, extra = '', held = false, disabled = false, note = '', compact = false, drag = null }) {
  const c = G.content;
  const def = c.items[itemId ?? rec.itemId];
  const name = rec?.label || def.name;
  const goal = rec ? itemGoal(c, rec) : (c.goals[def.kit] ? def.kit : null);
  const color = goal ? c.goals[goal].color : null;
  const art = itemAxon(def, { accent: color, art: def.art ? `content/${def.art}` : null, maxH: compact ? 52 : 84, scale: compact ? 9 : 12 });
  return `<button class="item-card ${compact ? 'compact' : ''} ${held ? 'held' : ''}" data-act="${act}" data-arg="${esc(arg)}" ${drag ? `data-drag="${esc(drag)}"` : ''} ${disabled ? 'disabled' : ''} style="${color ? `--goal:${color}` : ''}">
    <span class="art">${art}</span>
    <span class="nm">${goal ? goalSymbol(c.goals[goal], 14) : ''}${esc(name)} <span class="size">${def.size}</span></span>
    <span class="meta">${def.dims.w}×${def.dims.d}×${def.dims.h} ft${compact ? '' : ` · ${def.placements.map(placeWord).join(', ')}`}<br>${pointChips(def, rec)}${compact ? '' : tagChips(rec?.tags ?? def.tags)}${note ? `<br>${note}` : ''}${extra}</span>
  </button>`;
}
const placeWord = (m) => ({ floor: 'floor', shelf: 'shelf', wall: 'wall', overhead: 'overhead', container: 'freezer' }[m]);

// A fixture tile for the ribbon: its axon line model and size.
export function fixtureCard(def, { held = false, note = '' } = {}) {
  return `<button class="fixture-card ${held ? 'held' : ''}" data-act="holdFixture" data-arg="${def.id}" data-drag="fixture:${def.id}" title="${esc(def.name)}: ${def.dims.w} × ${def.dims.d} × ${def.dims.h} ft">
    <span class="art">${fixtureAxon(def, { maxH: 54 })}</span><span class="nm">${esc(def.name)}</span><span class="meta">${def.dims.w}×${def.dims.d}×${def.dims.h} ft${note ? ` · ${note}` : ''}</span></button>`;
}

let audio;
export function sound(kind = 'drop') {
  if (G.ui.muted) return;
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    const t = audio.currentTime;
    if (kind === 'chime') {
      for (const [f, d] of [[880, 0], [1318, 0.09]]) {
        const o = audio.createOscillator(), g = audio.createGain();
        o.frequency.value = f; o.type = 'sine';
        g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(0.08, t + d + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.5);
        o.connect(g).connect(audio.destination); o.start(t + d); o.stop(t + d + 0.55);
      }
      return;
    }
    // A soft paper tap: filtered noise burst.
    const len = 0.07, buf = audio.createBuffer(1, audio.sampleRate * len, audio.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 3);
    const src = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain();
    src.buffer = buf; f.type = 'lowpass'; f.frequency.value = kind === 'pick' ? 2200 : 1200; g.gain.value = 0.35;
    src.connect(f).connect(g).connect(audio.destination); src.start(t);
  } catch { /* sound is optional */ }
}
