// Seeded RNG (mulberry32). The state lives in GameState so replays are exact.
export function rngNext(seedState) {
  let t = (seedState + 0x6d2b79f5) >>> 0;
  let r = Math.imul(t ^ (t >>> 15), 1 | t);
  r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
  return { value: ((r ^ (r >>> 14)) >>> 0) / 4294967296, state: t };
}

export function seedFromString(str) {
  let h = 2166136261 >>> 0;
  for (const ch of String(str)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h;
}

// Fisher-Yates shuffle that threads the RNG state through.
export function shuffle(list, seedState) {
  const out = list.slice();
  let s = seedState;
  for (let i = out.length - 1; i > 0; i--) {
    const n = rngNext(s); s = n.state;
    const j = Math.floor(n.value * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return { list: out, state: s };
}
