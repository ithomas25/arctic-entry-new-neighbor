// Multiplayer over the artifact's shared database.
//
// Every move is an action document appended to a log; every computer replays the log through
// the same pure reducer, in the same order, so all screens agree without a server. Moves that
// clash (two people dropping on one spot) resolve by order: the later one is refused on replay.
// At each phase change the moderator's computer writes a checkpoint and starts a fresh log
// "chapter", so no log grows large.
//
//   games/<code>                { host, chapter, base, baseKey, created }
//   games/<code>/seats/s<i>     { by, at }               who sits where (i = 0-3)
//   games/<code>/c<chapter>/<k> { k, type, seat, payload, at, by }
import { initialState as v1Initial, MOD } from '../core/state.js';
import { apply as v1Apply } from '../core/reducer.js';

// The game this page is running. Version 2 swaps in its own state, reducer and root path,
// so its games never mix with version 1's in the shared database.
const engine = {
  root: 'games', hostSeat: MOD, initialState: v1Initial, apply: v1Apply,
  chapterKey: (s) => `${s.phase}:${s.round?.index ?? ''}:${s.round?.step ?? ''}`,
  keepSeat: (seat) => seat !== MOD,
};
export function configureNet(e) { Object.assign(engine, e); }
const initialState = () => engine.initialState();
const apply = (s, a, c) => engine.apply(s, a, c);

export const net = {
  mode: 'local', // 'local' (one computer) or 'online'
  available: false,
  code: null, clientId: null, isHost: false, seat: null,
  game: null, seats: {}, connected: false, status: '',
};

let db = null;
let content = null;
let onChange = () => {};
let unsubGame = null, unsubSeats = null, unsubActions = null;
let chapter = null, base = null, applied = [], state = null, counter = 0, writingCheckpoint = false;

const sessionGet = (k) => { try { return sessionStorage.getItem(k); } catch { return null; } };
const sessionSet = (k, v) => { try { if (v == null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch { /* fine without it */ } };

export async function initNet(c, changed) {
  content = c;
  onChange = changed;
  const claude = window.claude;
  if (!claude?.use) return false;
  const [d, user] = await Promise.all([claude.use('db'), claude.use('user')]);
  if (!d) return false;
  db = d;
  const uid = (await user?.id?.()) ?? 'anon';
  let tab = sessionGet('ae-tab');
  if (!tab) { tab = Math.random().toString(36).slice(2, 8); sessionSet('ae-tab', tab); }
  net.clientId = `${uid}.${tab}`.replace(/[^A-Za-z0-9_.~:@+-]/g, '-');
  net.available = true;
  return true;
}

// A previous seat in this browser tab, to rejoin after a refresh.
export function savedSession() {
  const raw = sessionGet(`ae-${engine.root}`);
  try { return raw ? JSON.parse(raw) : null; } catch { return null; }
}

const CODE_CHARS = 'ACDEFGHJKMNPQRTUVWXY';
const newCode = () => Array.from({ length: 4 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');

export async function hostGame() {
  for (let i = 0; i < 5; i++) {
    const code = newCode();
    const ref = db.doc(`${engine.root}/${code}`);
    if ((await ref.get()).exists) continue;
    await ref.set({ host: net.clientId, chapter: 0, base: null, baseKey: null, created: Date.now() });
    await openGame(code, engine.hostSeat, true);
    return code;
  }
  throw new Error('Could not make a game code. Try again.');
}

export async function lookupGame(code) {
  const snap = await db.doc(`${engine.root}/${code}`).get();
  return snap.exists ? snap.data() : null;
}

export async function seatStatus(code) {
  const snap = await db.collection(`${engine.root}/${code}/seats`).get();
  return Object.fromEntries(snap.docs.map((d) => [Number(d.id.slice(1)), d.data().by]));
}

export async function joinGame(code, seat) {
  const g = await lookupGame(code);
  if (!g) throw new Error(`No game with the code ${code}`);
  await openGame(code, seat, g.host === net.clientId);
}

// Claim a seat: lease the seat document, then write the claim only if it's free.
export async function claimSeat(code, i, { takeOver = false } = {}) {
  const ref = db.doc(`${engine.root}/${code}/seats/s${i}`);
  const lease = await ref.acquire({ holder: net.clientId, ttlMs: 2000 });
  if (!lease.acquired) return { ok: false, reason: 'Someone is taking that seat right now' };
  const snap = await ref.get();
  const by = snap.exists ? snap.data().by : null;
  if (by && by !== net.clientId && !takeOver) return { ok: false, taken: true, reason: 'That seat is taken' };
  await ref.set({ by: net.clientId, at: Date.now() });
  return { ok: true };
}

export async function leaveSeat() {
  if (net.code && net.seat != null && engine.keepSeat(net.seat)) {
    const ref = db.doc(`${engine.root}/${net.code}/seats/s${net.seat}`);
    const snap = await ref.get();
    if (snap.exists && snap.data().by === net.clientId) await ref.set({ by: null, at: Date.now() });
  }
  closeGame();
}

async function openGame(code, seat, isHost) {
  closeGame();
  Object.assign(net, { mode: 'online', code, seat, isHost, status: 'Connecting…' });
  sessionSet(`ae-${engine.root}`, JSON.stringify({ code, seat }));
  const loading = setTimeout(() => { if (!net.connected) { net.status = "Can't reach the game yet. Still trying…"; onChange(state); } }, 10000);
  unsubSeats = db.collection(`${engine.root}/${code}/seats`).onSnapshot((snap) => {
    net.seats = Object.fromEntries(snap.docs.map((d) => [Number(d.id.slice(1)), d.data().by]));
    onChange(state);
  }, (e) => { net.status = `Seat list stopped: ${e.message}`; onChange(state); });
  unsubGame = db.doc(`${engine.root}/${code}`).onSnapshot((snap) => {
    if (!snap.exists) { net.status = 'This game was closed.'; onChange(state); return; }
    const g = snap.data();
    net.game = g;
    if (!snap.metadata.fromCache) { net.connected = true; net.status = ''; clearTimeout(loading); }
    if (g.chapter !== chapter) subscribeChapter(code, g.chapter, g.base);
  }, (e) => { net.status = `Connection stopped: ${e.message}. Reload to reconnect.`; onChange(state); });
}

export function closeGame() {
  for (const u of [unsubGame, unsubSeats, unsubActions]) u?.();
  unsubGame = unsubSeats = unsubActions = null;
  chapter = null; base = null; applied = []; state = null;
  Object.assign(net, { mode: 'local', code: null, seat: null, isHost: false, game: null, seats: {}, connected: false, status: '' });
  sessionSet(`ae-${engine.root}`, null);
}

function subscribeChapter(code, ch, baseState) {
  unsubActions?.();
  chapter = ch;
  base = baseState ?? null;
  applied = [];
  state = base ?? initialState();
  onChange(state);
  unsubActions = db.collection(`${engine.root}/${code}/c${ch}`).orderBy('k').limit(1000).onSnapshot((snap) => {
    replay(snap.docs.map((d) => d.data()));
  }, (e) => { net.status = `Moves stopped syncing: ${e.message}. Reload to reconnect.`; onChange(state); });
}

// Replay the log. When new moves only add to the end, apply just those; otherwise start over.
function replay(actions) {
  const keys = actions.map((a) => a.k);
  const prefix = applied.length <= keys.length && applied.every((k, i) => keys[i] === k);
  let s = prefix ? state : base ?? initialState();
  for (const a of actions.slice(prefix ? applied.length : 0)) {
    const res = apply(s, a, content);
    if (!res.error) s = res.state;
  }
  applied = keys;
  state = s;
  onChange(state);
  maybeCheckpoint();
}

const chapterKey = (s) => engine.chapterKey(s);

// The host starts a new chapter at each phase change, with the current state as its base.
async function maybeCheckpoint() {
  if (!net.isHost || writingCheckpoint || !state || state.phase === 'setup' || !net.game) return;
  const key = chapterKey(state);
  if (net.game.baseKey === key || net.game.chapter !== chapter) return;
  const body = JSON.parse(JSON.stringify(state));
  if (JSON.stringify(body).length > 240000) return; // too big for one document: keep the long log instead
  writingCheckpoint = true;
  try { await db.doc(`${engine.root}/${net.code}`).update({ chapter: chapter + 1, base: body, baseKey: key }); }
  catch (e) { net.status = `Couldn't save a checkpoint (${e.code ?? e.message}); the game continues.`; }
  finally { writingCheckpoint = false; }
}

// Send one move. The caller checks canPerform first; the replay decides for everyone.
export async function send(action) {
  const at = Date.now();
  const k = `${String(at).padStart(15, '0')}.${net.clientId}.${String(counter++).padStart(5, '0')}`;
  const doc = JSON.parse(JSON.stringify({ ...action, at, k, by: net.clientId }));
  try { await db.collection(`${engine.root}/${net.code}/c${chapter}`).doc(k).set(doc); }
  catch (e) { net.status = e.code === 'invalid_argument' ? 'Your access to this game is read-only.' : `That move didn't send (${e.code ?? e.message}).`; onChange(state); }
}
