// The New Neighbor: feedback and room results kept on this device, across games, until someone
// exports them. Offline (no internet, one shared device) this is the only copy, so it is saved
// after every answer and survives closing the browser. Online it keeps a copy on the host's device.
const KEY = 'nb-feedback-archive-v1';
const empty = () => ({ entries: [], results: [] });

export function loadArchive() {
  try { const a = JSON.parse(localStorage.getItem(KEY)); return a?.entries ? a : empty(); } catch { return empty(); }
}

// Add or replace this game's rows (one per player).
export function saveGame(game, entries, results) {
  if (!game) return false;
  const a = loadArchive();
  const keep = (list, rows) => [...list.filter((x) => x.game !== game || !rows.some((r) => r.seat === x.seat)), ...rows];
  a.entries = keep(a.entries, entries);
  a.results = keep(a.results, results);
  try { localStorage.setItem(KEY, JSON.stringify(a)); return true; } catch { return false; }
}

export function clearArchive() { try { localStorage.removeItem(KEY); } catch { /* nothing saved */ } }

export function archiveSummary() {
  const a = loadArchive();
  return { answers: a.entries.length, games: new Set([...a.entries, ...a.results].map((x) => x.game)).size, rooms: a.results.length };
}
