// npm run build:offline
// Rebuilds offline/new-neighbor-offline.html from the current source: one HTML file with
// everything inside it (styles, game code, content, item drawings and three.js), so it plays
// from a laptop or tablet with no internet at all. It's made the same way as the original
// hand-made file:
//   - styles.css goes into a <style> tag; the page body comes from index.html
//   - window.AE_OFFLINE = true, and the content (content/v2/neighbor.json,
//     content/fixtures.json) and item drawings (content/art/*.svg) as window.AE_CONTENT
//     and window.AE_ART
//   - three.js from node_modules (build/three.min.js) as a plain script, window.THREE
//   - the game's modules, starting from src/v2/app.js, each wrapped so they share one
//     <script>; src/ui/net.js (online play) is swapped for src/v2/net-offline.js
// Fonts aren't included: offline, the browser's own fonts are used.
//
//   node scripts/build-offline.js [sourceFolder] [outputFile]
// Both are optional (defaults: this repository, offline/new-neighbor-offline.html).
const fs = require('fs');
const path = require('path');

const REPO = path.resolve(__dirname, '..');
const SRC = path.resolve(process.argv[2] ?? REPO);
const OUT = path.resolve(process.argv[3] ?? path.join(REPO, 'offline', 'new-neighbor-offline.html'));
const read = (p) => fs.readFileSync(path.join(SRC, p), 'utf8');

// Online play is swapped for the offline stand-in; the game starts at app.js (no landing page).
const ENTRY = 'src/v2/app.js';
const SWAP = { 'src/ui/net.js': 'src/v2/net-offline.js' };
const CONTENT = ['content/v2/neighbor.json', 'content/fixtures.json'];

// JSON written with ", " and ": " between items, like the original file (Python's json.dumps).
function json(v) {
  if (Array.isArray(v)) return `[${v.map(json).join(', ')}]`;
  if (v && typeof v === 'object') return `{${Object.entries(v).map(([k, x]) => `${JSON.stringify(k)}: ${json(x)}`).join(', ')}}`;
  return JSON.stringify(v);
}

// ---------- the game's modules ----------
const IMPORT = /^import\s+(\*\s+as\s+(\w+)|\{[^}]*\})\s+from\s+['"]([^'"]+)['"];?/gm;
const varName = (p) => `__m_${p.replace(/[^A-Za-z0-9]/g, '_')}`;
const resolve = (from, spec) => {
  const p = path.posix.normalize(path.posix.join(path.posix.dirname(from), spec));
  return SWAP[p] ?? p;
};

// The names a module exports, in the original bundle's order: each "export const/function/
// class NAME" (only the first name on a line), then the names in any "export { ... }" lists.
function exportsOf(code) {
  const declared = [...code.matchAll(/^export\s+(?:default\s+)?(?:async\s+)?(?:function\*?|class|const|let|var)\s+([A-Za-z_$][\w$]*)/gm)].map((m) => m[1]);
  const listed = [...code.matchAll(/^export\s*\{([^}]*)\};?\s*$/gm)].flatMap((m) => m[1].split(',').map((x) => x.trim()).filter(Boolean));
  return [...declared, ...listed];
}

// Each module's imports, in order; modules are written after everything they import.
const order = [], seen = new Set();
function visit(p) {
  if (seen.has(p)) return;
  seen.add(p);
  for (const m of read(p).matchAll(IMPORT)) if (m[3].startsWith('.')) visit(resolve(p, m[3]));
  order.push(p);
}
visit(ENTRY);

// Safety check: stop if a module imports a name the bundle won't hand over (for example a
// second name in "export const A = 1, B = 2", which this way of bundling doesn't pick up).
for (const p of order) {
  for (const m of read(p).matchAll(IMPORT)) {
    if (!m[1].startsWith('{') || !m[3].startsWith('.')) continue;
    const from = resolve(p, m[3]), have = exportsOf(read(from));
    for (const name of m[1].slice(1, -1).split(',').map((x) => x.trim().split(/\s+as\s+/)[0]).filter(Boolean)) {
      if (!have.includes(name)) throw new Error(`${p} imports "${name}" from ${from}, but the offline bundle doesn't export it. Give it its own "export const" line, or add it to an "export { }" list.`);
    }
  }
}

function wrap(p) {
  const code = read(p)
    .replace(IMPORT, (all, what, star, spec) => {
      const from = spec === 'three' ? 'window.THREE' : varName(resolve(p, spec));
      return star ? `const ${star} = ${from};` : `const ${what} = ${from};`;
    })
    .replace(/^export\s*\{[^}]*\};?[ \t]*$/gm, '')
    .replace(/^export\s+(default\s+)?/gm, '');
  return `// ---- ${p}\nconst ${varName(p)} = (() => {\n${code}\nreturn { ${exportsOf(read(p)).join(', ')} };\n})();\n`;
}

// ---------- content and drawings ----------
const content = Object.fromEntries(CONTENT.map((p) => [p, JSON.parse(read(p))]));
const art = {};
for (const item of content['content/v2/neighbor.json'].items) {
  if (item.art && !art[item.art]) art[item.art] = `data:image/svg+xml;base64,${fs.readFileSync(path.join(SRC, 'content', item.art)).toString('base64')}`;
}

// ---------- three.js ----------
// The old plain-script build of three.js warns that it's deprecated each time it loads.
// That warning means nothing to players, so (as in the original file) it's replaced with a no-op.
const threeFile = [path.join(SRC, 'node_modules/three/build/three.min.js'), path.join(REPO, 'node_modules/three/build/three.min.js')].find((f) => fs.existsSync(f));
if (!threeFile) throw new Error('three.js is missing: run `npm install` first.');
const three = fs.readFileSync(threeFile, 'utf8').replace(/^console\.warn\('[^']*'\)/, 'void 0');

// ---------- the page ----------
const index = read('index.html');
const body = index.slice(index.indexOf('<div class="pinned">'), index.indexOf('<script type="module"'));

const html = `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>The New Neighbor (offline)</title>
<style>
${read('styles.css')}
</style>
</head><body>
${body}<script>
window.AE_OFFLINE = true;
window.AE_CONTENT = ${json(content)};
window.AE_ART = ${json(art)};
</script>
<script>
${three}
</script>
<script type="module">
${order.map(wrap).join('')}</script>
</body></html>
`;

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, html);
console.log(`wrote ${path.relative(process.cwd(), OUT)} (${(html.length / 1024 / 1024).toFixed(2)} MB, ${order.length} modules: ${order.join(', ')})`);
