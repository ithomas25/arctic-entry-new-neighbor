// The home page: choose which version of the game to play. The choice is kept for this
// browser tab, so a refresh (or rejoining an online game) lands back in the same version.
import { neighborHero, offlineHero, householdsHero } from './v2/art.js';

const $ = (s) => document.querySelector(s);
const OFFLINE_FILE = 'offline/new-neighbor-offline.html';
const get = (k) => { try { return sessionStorage.getItem(k); } catch { return null; } };
const set = (k, v) => { try { sessionStorage.setItem(k, v); } catch { /* fine without it */ } };

const VERSIONS = {
  v1: () => import('./ui/app.js'),
  v2: () => import('./v2/app.js'),
};

function start(v) {
  document.body.classList.remove('home-page');
  set('ae-version', v);
  $('#screen').innerHTML = '<p class="loading">Unfolding the room…</p>';
  VERSIONS[v]().catch((e) => {
    $('#screen').innerHTML = `<div class="panel"><h2>That version didn't load</h2><p class="mono small">${String(e.message).replace(/</g, '&lt;')}</p></div>`;
  });
}

function home() {
  document.body.classList.add('home-page');
  $('#top').innerHTML = `<div class="brand"><svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"><path d="M4 12 16 6l12 6-12 6z"/><path d="M4 12v10l12 6V18M28 12v10l-12 6"/><path d="M19 19.5v6" stroke-dasharray="1.5 1.5"/></svg><span>Arctic Entry</span></div>`;
  $('#screen').innerHTML = `<div class="home">
    <header class="home-head">
      <h1>Arctic Entry</h1>
      <p>Co-design games about the arctic entryway: the cold porch between outside and inside where boots dry, meat stays frozen and gear waits for the season. Pick a version to play.</p>
    </header>
    <div class="home-cards">
      <button class="home-card" data-v="v2">
        ${neighborHero()}
        <span class="tag-new">New</span>
        <h2>The New Neighbor</h2>
        <p>A neighbor is moving up from the south and has never used an arctic entryway. Set goals with them, sort what comes in from outside and inside, design the room, fill it, and score how well the space fits.</p>
        <span class="home-meta">2–6 players · online on everyone's own phone, or on one computer · about 45 minutes</span>
        <span class="home-go">Play online →</span>
      </button>
      <button class="home-card" data-offline>
        ${offlineHero()}
        <h2>The New Neighbor, offline</h2>
        <p>The same game in one file for places with no internet. Download it while you're connected, copy it to a laptop or tablet, and open it in the browser. Everyone plays on that one device, and feedback is saved on it until you export it.</p>
        <span class="home-meta">2–6 players on one shared device · no internet needed · about 1 MB</span>
        <span class="home-go">Download the offline file ⤓</span>
      </button>
      <button class="home-card" data-v="v1">
        ${householdsHero()}
        <h2>Four Households</h2>
        <p>The first version. Four players at the four walls set Household goals, draft supplies onto one barge, lay out and organize each Household's porch together, and then winter tests every porch.</p>
        <span class="home-meta">4 players plus a moderator · about 90 minutes</span>
        <span class="home-go">Play the first version →</span>
      </button>
    </div>
  </div>`;
  $('#screen').onclick = (e) => {
    if (e.target.closest('[data-offline]')) { downloadOffline(); return; }
    const b = e.target.closest('[data-v]'); if (b) { $('#screen').onclick = null; start(b.dataset.v); }
  };
}

// Hand over the offline file: through the page's downloads permission on claude.ai, or as an
// ordinary download when the page runs elsewhere.
async function downloadOffline() {
  const card = $('[data-offline] .home-go');
  const was = card.textContent;
  card.textContent = 'Preparing the file…';
  try {
    const res = await fetch(OFFLINE_FILE, { cache: 'no-cache' });
    if (!res.ok) throw new Error(`The offline file didn't load (${res.status})`);
    const text = await res.text();
    const downloads = await window.claude?.use?.('downloads').catch(() => null);
    if (downloads) await downloads.save({ filename: 'new-neighbor-offline.html', data: text });
    else {
      const url = URL.createObjectURL(new Blob([text], { type: 'text/html' }));
      const a = Object.assign(document.createElement('a'), { href: url, download: 'new-neighbor-offline.html' });
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
    }
    card.textContent = 'Downloaded: open it in a browser, no internet needed ✓';
  } catch (e) {
    card.textContent = e?.code === 'declined' ? was : `${e?.message ?? "The download didn't work"}. Try again.`;
  }
}

// A newcomer on the step with a moving box, beside a front door with a porch light.
const saved = get('ae-version');
if (saved && VERSIONS[saved]) start(saved);
else home();
