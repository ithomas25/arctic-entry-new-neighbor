// npm run test:play
// Plays the whole game, start to score, in Chrome (chromium), Firefox and Safari's engine
// (webkit): with a mouse and with a touch screen, on your own and with several people at one
// screen. Then plays the offline file, opened straight from disk with the internet cut off.
// Each run fails if a step can't be finished or the page reports an error.
//
// Needs the test browsers once: npx playwright install
//   node scripts/test-play.js [browser ...]     (default: chromium firefox webkit)
//
// Note: where a browser has no 3D graphics (WebGL), the game shows a short note in place of the
// turning 3D view and carries on; that path is tested here too (headless Firefox has none).
const path = require('path');
const { pathToFileURL } = require('url');
const { open, playthrough, ROOT } = require('./lib/harness');

const OFFLINE = pathToFileURL(path.join(ROOT, 'offline', 'new-neighbor-offline.html')).href;
const browsers = process.argv.slice(2).length ? process.argv.slice(2) : ['chromium', 'firefox', 'webkit'];
// players: 0 = on your own; otherwise everyone at the screen (the new neighbor + community members).
const RUNS = [
  { input: 'mouse', players: 0 },
  { input: 'mouse', players: 3 },
  { input: 'touch', players: 0 },
  { input: 'touch', players: 6 },
  { input: 'mouse', players: 2, offline: true },
];

(async () => {
  let failed = 0;
  for (const name of browsers) {
    for (const run of RUNS) {
      const label = `${name.padEnd(8)} ${run.input} ${run.players ? `${run.players} people` : 'solo    '}${run.offline ? ' offline file, no internet' : ''}`;
      const t0 = Date.now();
      const g = await open(name, { touch: run.input === 'touch' });
      const outside = [];
      g.page.on('request', (r) => { const u = r.url(); if (run.offline && !u.startsWith('file:') && !u.startsWith('data:') && !u.startsWith('blob:')) outside.push(u); });
      try {
        await playthrough(g, { players: run.players, ...(run.offline ? { url: OFFLINE } : {}) });
        // The score page's Credits & contact opens.
        await g.press('#screen [data-act="credits"]');
        if (!(await g.page.locator('#dialog[open] .credits').count())) throw new Error('Credits & contact did not open');
        if (g.errors.length) throw new Error(`page errors: ${g.errors.join(' | ')}`);
        if (outside.length) throw new Error(`the offline file asked the internet for: ${outside.join(', ')}`);
        console.log(`✓ ${label}  (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
      } catch (e) {
        failed++;
        console.log(`✗ ${label}\n    ${e.message.split('\n')[0]}`);
      } finally {
        await g.browser.close();
      }
    }
  }
  console.log(failed ? `\n${failed} run(s) failed.` : '\nAll runs reached the score.');
  process.exit(failed ? 1 : 0);
})();
