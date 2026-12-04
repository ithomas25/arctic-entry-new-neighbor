// The landing page: what the game is, how to play it, and the Play and Download buttons.
// Once a game starts, that's kept for this browser tab, so a refresh lands back in the game.
import { neighborHero } from './v2/art.js';
import { footerHTML } from './v2/credits.js';

const $ = (s) => document.querySelector(s);
const OFFLINE_FILE = 'offline/new-neighbor-offline.html';
const get = (k) => { try { return sessionStorage.getItem(k); } catch { return null; } };
const set = (k, v) => { try { sessionStorage.setItem(k, v); } catch { /* fine without it */ } };

const VERSIONS = {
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
  $('#screen').innerHTML = `<div class="home landing">
    <header class="landing-hero">
      <div>
        <p class="eyebrow">Arctic Entry · a co-design game</p>
        <h1>The New Neighbor</h1>
        <p class="lead">Co-design games about the arctic entryway: the cold porch between outside and inside where boots dry, meat stays frozen and gear waits for the season.</p>
        <p>A neighbor is moving up from the south and has never used an arctic entryway. Set goals with them, sort what comes in from outside and inside, design the room, fill it, and score how well the space fits.</p>
        <div class="landing-go"><button class="primary" data-v="v2">Play now →</button><button data-offline>⤓ Download the offline version</button></div>
        <p class="small hint offline-status" aria-live="polite"></p>
      </div>
      ${neighborHero('home-art landing-art')}
    </header>

    <section class="landing-facts">
      <div class="panel"><h3>Who it's for</h3><p>A group of 2 to 6 people around one laptop, tablet or big screen, or one person on their own. [PLACEHOLDER: the communities, groups and settings the game is made with and for]</p></div>
      <div class="panel"><h3>Time</h3><p>About 45 minutes. Short on time? Leave steps out at the start; the game fills them in.</p></div>
      <div class="panel"><h3>What you need</h3><p>One device with a web browser. No accounts and no sign-up. No internet either, with the offline file.</p></div>
    </section>

    <section class="landing-how">
      <h2>How to play: together, or on your own</h2>
      <p class="lead-in">Everyone plays on <b>one shared screen</b>. Nobody needs their own phone. After <b>Play now</b>, choose <b>Play together</b> or <b>Play on my own</b>.</p>
      <div class="landing-modes">
        <div class="panel">
          <h3>Together, around one screen</h3>
          <ul>
            <li><b>Choose who's who.</b> One person is the <b>new neighbor</b>, the one moving in. Everyone else (1 to 5 people) is a <b>community member</b>, who knows how entryways work here. Type everyone's name on the setup page.</li>
            <li><b>Tap your tab, then play.</b> Each player has a tab along the top of the screen. Before you do something, tap <b>your own tab</b>: the tab decides who is acting and what they're allowed to do. Pass the device around, or let one person hold it and tap for whoever is talking.</li>
            <li><b>Different jobs.</b> Anyone can add goals and items. Only the <b>new neighbor</b> edits a goal's wording, writes prompts for the group and suggests items. Only <b>community members</b> move items in the Sort step.</li>
            <li><b>Shared first, then your own.</b> Goals and sorting are shared by the whole group. From the Orient step on, every player sets up, designs and fills <b>their own</b> entryway: tap your tab to work on yours.</li>
            <li><b>Moving on.</b> Each player taps <b>I agree</b> on their own tab when they're ready. The new neighbor can tap <b>We all agree</b> to move everyone on.</li>
          </ul>
        </div>
        <div class="panel">
          <h3>On your own</h3>
          <ul>
            <li>You play a <b>community member</b>, helping a new neighbor who isn't at the table.</li>
            <li>There are <b>no tabs</b> to switch: every tool is on one screen.</li>
            <li>You design and fill <b>one</b> entryway, and press <b>Next step</b> instead of agreeing.</li>
            <li>The new neighbor's jobs (editing goal wording, writing prompts, suggesting items) are left out.</li>
          </ul>
        </div>
      </div>
      <p class="hint">Bruno, the helper bear in the corner, gives a short tip on every page. <b>? Help</b> at the top has the full guide for each step.</p>
    </section>

    <section>
      <h2>The six steps</h2>
      <ol class="landing-steps">
        <li class="landing-step"><figure><img src="docs/screenshots/step-1-goals.png" alt="Screenshot of step 1, Set goals" loading="lazy" width="1280" height="800"><figcaption><b>1. Set goals.</b> Choose and write goals for the entryway together: the new neighbor's, and the community's.</figcaption></figure></li>
        <li class="landing-step"><figure><img src="docs/screenshots/step-2-sort.png" alt="Screenshot of step 2, Sort what comes in" loading="lazy" width="1280" height="800"><figcaption><b>2. Sort what comes in.</b> Drag what belongs into the arctic entryway, from outside (yard, shed, truck) and from inside the house.</figcaption></figure></li>
        <li class="landing-step"><figure><img src="docs/screenshots/step-3-orient.png" alt="Screenshot of step 3, Orient" loading="lazy" width="1280" height="800"><figcaption><b>3. Orient.</b> Set where storms come from, turn the house, and slide the entryway along its walls to find calm air.</figcaption></figure></li>
        <li class="landing-step"><figure><img src="docs/screenshots/step-4-design.png" alt="Screenshot of step 4, Design" loading="lazy" width="1280" height="800"><figcaption><b>4. Design.</b> Each player sizes their own entryway and furnishes it with shelves, freezers, hooks and benches.</figcaption></figure></li>
        <li class="landing-step"><figure><img src="docs/screenshots/step-5-place.png" alt="Screenshot of step 5, Place" loading="lazy" width="1280" height="800"><figcaption><b>5. Place.</b> Each player puts everything into the room they designed, on the plan or on an unfolded wall.</figcaption></figure></li>
        <li class="landing-step"><figure><img src="docs/screenshots/step-6-score.png" alt="Screenshot of step 6, Score" loading="lazy" width="1280" height="800"><figcaption><b>6. Score.</b> Every room gets its own score: goals met, and how well the space fits what it holds.</figcaption></figure></li>
      </ol>
    </section>

    <section class="panel landing-offline">
      <h2>Playing with no internet</h2>
      <p>Download the offline version while you're connected: it's one file, about 1 MB. Copy it to the laptop or tablet you'll play on (a USB stick or an email works). Open it in any web browser and the whole game runs on that one device, with no internet and nothing to install.</p>
      <div class="landing-go"><button data-offline>⤓ Download the offline version</button></div>
      <p class="small hint offline-status" aria-live="polite"></p>
    </section>
  </div>`;
  $('#site-foot').innerHTML = footerHTML();
  $('#screen').onclick = (e) => {
    if (e.target.closest('[data-offline]')) { downloadOffline(); return; }
    const b = e.target.closest('[data-v]'); if (b) { $('#screen').onclick = null; start(b.dataset.v); }
  };
}

// Hand over the offline file: through the page's downloads permission on claude.ai, or as an
// ordinary download when the page runs elsewhere.
async function downloadOffline() {
  const say = (t) => document.querySelectorAll('.offline-status').forEach((el) => { el.textContent = t; });
  say('Preparing the file…');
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
    say('Downloaded: open it in a browser, no internet needed ✓');
  } catch (e) {
    say(e?.code === 'declined' ? '' : `${e?.message ?? "The download didn't work"}. Try again.`);
  }
}

// A newcomer on the step with a moving box, beside a front door with a porch light.
const saved = get('ae-version');
if (saved && VERSIONS[saved]) start(saved);
else home();
