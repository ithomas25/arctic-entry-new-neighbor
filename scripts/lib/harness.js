// Shared helpers for the screenshot and playthrough scripts.
//
// The game is opened at http://game.test/, an address that only exists inside the test
// browser: every request to it is answered straight from the files in this folder, so no
// web server is needed. three.js (normally fetched from a CDN) comes from node_modules, and
// every other outside request (Google Fonts) is blocked, so the scripts run with no internet.
const fs = require('fs');
const path = require('path');
const { chromium, firefox, webkit } = require('playwright');

const ROOT = path.resolve(__dirname, '..', '..');
const THREE = path.join(ROOT, 'node_modules', 'three', 'build', 'three.module.js');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const BROWSERS = { chromium, firefox, webkit };
const SITE = 'http://game.test/';

// A repeatable Math.random, so a "seeded" game looks the same every run.
const SEED_SCRIPT = `(() => { let s = 20261204; Math.random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; })();`;

async function open(browserName = 'chromium', { touch = false, scale = 1, seed = true, viewport = { width: 1280, height: 800 } } = {}) {
  const browser = await BROWSERS[browserName].launch();
  const context = await browser.newContext({ viewport, deviceScaleFactor: scale, hasTouch: touch });
  if (seed) await context.addInitScript(SEED_SCRIPT);
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === 'file:') return route.continue();
    if (url.host === 'game.test') {
      const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname));
      if (!file.startsWith(ROOT) || !fs.existsSync(file)) return route.fulfill({ status: 404, body: 'Not found' });
      return route.fulfill({ body: fs.readFileSync(file), contentType: TYPES[path.extname(file)] ?? 'application/octet-stream' });
    }
    if (url.host === 'cdn.jsdelivr.net' && url.pathname.endsWith('/three.module.js')) return route.fulfill({ body: fs.readFileSync(THREE), contentType: 'text/javascript' });
    return route.abort();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return { browser, context, page, errors, ...helpers(page, touch) };
}

function helpers(page, touch) {
  const closeDialogs = () => page.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
  // Press a button the way a player would (a tap on touch screens), then let the help pop up.
  const press = async (selector) => {
    await closeDialogs();
    if (touch) await page.tap(selector); else await page.click(selector);
    await page.waitForTimeout(200);
  };
  // Drag from one element to a point inside another, in small steps like a real hand.
  const drag = async (from, to, fx = 0.5, fy = 0.5) => {
    await closeDialogs();
    await page.evaluate(() => window.scrollTo(0, 0));
    const a = await page.locator(from).first().boundingBox();
    const b = await page.locator(to).first().boundingBox();
    const x0 = a.x + a.width / 2, y0 = a.y + a.height / 2, x1 = b.x + b.width * fx, y1 = b.y + b.height * fy;
    await page.mouse.move(x0, y0); await page.mouse.down();
    for (let k = 1; k <= 10; k++) await page.mouse.move(x0 + ((x1 - x0) * k) / 10, y0 + ((y1 - y0) * k) / 10);
    await page.mouse.up();
    await page.waitForTimeout(250);
  };
  const state = () => page.evaluate(() => window.newNeighbor?.state);
  const phase = async () => (await state())?.phase;
  const seat = (n) => press(`[data-act="seat"][data-arg="${n}"]`);
  // "We all agree" (together) or "Next step" (solo), then wait for the next step.
  const nextStep = async (solo) => {
    const before = await phase();
    await press(solo ? '[data-act="agree"]' : '[data-act="agreeAll"]');
    await page.waitForFunction((p) => window.newNeighbor.state.phase !== p, before);
    await page.waitForTimeout(500);
  };
  return { press, drag, closeDialogs, state, phase, seat, nextStep };
}

// Play one whole game. `players` is how many community members sit at the shared screen
// (0 = playing solo). `onStep(name)` runs once each step is set up, for screenshots.
// `url` defaults to the landing page; the offline file opens straight into the game.
async function playthrough(g, { players = 2, onStep = async () => {}, url = SITE } = {}) {
  const { page, press, drag, seat, nextStep, state } = g;
  const solo = players === 0;
  const me = 1; // the community seat that does the hands-on work (the only seat when solo)
  await page.goto(url);
  if (url === SITE) await press('[data-v="v2"]');
  await page.waitForSelector('[data-act="localSetup"]');
  await press(solo ? '[data-act="localSolo"]' : '[data-act="localSetup"]');
  if (!solo) for (let n = 2; n < players; n++) await press('[data-act="localCount"][data-arg="1"]');
  await press('#start-btn');
  await page.waitForFunction(() => window.newNeighbor.state.phase === 'goals');

  // 1. Goals: the new neighbor picks two, a community member adds one.
  for (let k = 0; k < 2; k++) await press('[data-act="pickGoal"]');
  if (!solo) { await seat(me); await press('[data-act="pickGoal"]'); await seat(0); }
  await onStep('goals');
  await nextStep(solo);

  // 2. Sort: the community drags things into the entry; the neighbor suggests one.
  if (!solo) { await press('[data-act="suggest"]'); await seat(me); }
  for (let k = 0; k < 6; k++) await drag('[data-drop="outside"] [data-drag="item"]', '[data-drop="entry"] .col-body', 0.5, 0.3);
  await drag('[data-drop="inside"] [data-drag="item"]', '[data-drop="entry"] .col-body', 0.5, 0.3);
  const inEntry = Object.values((await state()).items).filter((i) => i.where === 'entry').length;
  if (!inEntry) throw new Error('Sort: nothing reached the entry');
  await onStep('sort');
  if (!solo) await seat(0);
  await nextStep(solo);

  // 3. Orient: storms from the north-west; turn the house a little.
  await press('[data-act="storm"][data-arg="315"]');
  if (!solo) await seat(me);
  await press('[data-act="turn"][data-arg="15"]');
  await onStep('orient');
  if (!solo) await seat(0);
  await nextStep(solo);

  // 4. Design: drag a piece in by hand, then let the game lay out the rest.
  if (!solo) await seat(me);
  await drag('#ribbon [data-drag="newfix"]', '#plan-host svg', 0.5, 0.35);
  await press('[data-act="autoDesign"]');
  if (await page.locator('#dialog[open] button[value="ok"]').count()) await page.click('#dialog[open] button[value="ok"]');
  await page.waitForTimeout(300);
  if (!(await state()).rooms[me].fixtures.length) throw new Error('Design: the room has no fixtures');
  await onStep('design');
  if (!solo) await seat(0);
  await nextStep(solo);

  // 5. Place: unfold a wall, let the game fill the room.
  if (!solo) await seat(me);
  await press('[data-act="wall"][data-arg="1"]');
  await press('[data-act="autoPlace"]');
  if (await page.locator('#dialog[open] button[value="ok"]').count()) await page.click('#dialog[open] button[value="ok"]');
  await page.waitForTimeout(600);
  if (!Object.keys((await state()).placed[me]).length) throw new Error('Place: nothing was placed');
  await onStep('place');
  if (!solo) await seat(0);
  await nextStep(solo);

  // 6. Score.
  if (await page.evaluate(() => window.newNeighbor.state.phase) !== 'score') throw new Error('Did not reach the score');
  await onStep('score');
}

module.exports = { open, playthrough, ROOT, SITE };
