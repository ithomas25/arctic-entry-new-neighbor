// npm run screenshots
// Plays a seeded demo game (a new neighbor and two community members around one screen)
// and saves a picture of each step to docs/screenshots/, for the landing page and README.
// Run it again whenever the game changes. No internet or web server needed.
const fs = require('fs');
const path = require('path');
const { open, playthrough, ROOT } = require('./lib/harness');

const OUT = path.join(ROOT, 'docs', 'screenshots');
const FILES = { goals: 'step-1-goals', sort: 'step-2-sort', orient: 'step-3-orient', design: 'step-4-design', place: 'step-5-place', score: 'step-6-score' };

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const g = await open('chromium', { scale: 2 });
  const shoot = async (name) => {
    await g.closeDialogs();
    // Tuck Bruno, the helper bear, into the corner so he doesn't cover the step.
    if (await g.page.locator('.bear:not(.mini) [data-bear="mini"]').count()) await g.page.click('.bear [data-bear="mini"]');
    await g.page.evaluate(() => window.scrollTo(0, 0));
    // The empty message box peeks up at the bottom of the page; keep it out of the pictures.
    await g.page.addStyleTag({ content: '#toast:not(.show) { visibility: hidden; }' });
    await g.page.waitForTimeout(800); // let the 3D view settle
    const file = path.join(OUT, `${name}.png`);
    await g.page.screenshot({ path: file });
    console.log(`saved docs/screenshots/${name}.png`);
  };
  try {
    await g.page.goto('http://game.test/');
    await g.page.waitForSelector('[data-v="v2"]');
    await shoot('landing');
    await playthrough(g, { players: 2, onStep: (step) => shoot(FILES[step]) });
    if (g.errors.length) throw new Error(`The game reported errors:\n${g.errors.join('\n')}`);
  } finally {
    await g.browser.close();
  }
})().catch((e) => { console.error(e.message); process.exit(1); });
