// npm run cite
// Reads CITATION.cff and writes the APA and BibTeX citations into:
//   - src/v2/citation.js (shown on the Credits screen in the game)
//   - README.md, between the <!-- cite:start --> and <!-- cite:end --> lines
// CITATION.cff is the only place to edit; run this afterwards. build:offline runs it too.
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');

// A small reader for the parts of CITATION.cff used here: top-level "key: value" lines
// and the list of authors. (Enough for this file; not a general YAML reader.)
function readCff(text) {
  const out = { authors: [] };
  let inAuthors = false, author = null;
  for (const raw of text.split('\n')) {
    const line = raw.replace(/\s+#.*$/, '').replace(/^#.*$/, '');
    if (!line.trim()) continue;
    const top = line.match(/^([a-z-]+):\s*(.*)$/);
    if (top) {
      inAuthors = top[1] === 'authors';
      if (!inAuthors && top[2]) out[top[1]] = unquote(top[2]);
      continue;
    }
    if (!inAuthors) continue;
    const item = line.match(/^\s*-\s+([a-z-]+):\s*(.*)$/);
    const more = line.match(/^\s+([a-z-]+):\s*(.*)$/);
    if (item) { author = { [item[1]]: unquote(item[2]) }; out.authors.push(author); }
    else if (more && author) author[more[1]] = unquote(more[2]);
  }
  return out;
}
const unquote = (v) => v.trim().replace(/^"(.*)"$/, '$1').replace(/^'(.*)'$/, '$1');

function apa(c) {
  const names = c.authors.map((a) => `${a['family-names']}, ${a['given-names'].split(/\s+/).map((g) => `${g[0]}.`).join(' ')}`);
  const who = names.length === 1 ? names[0] : names.length === 2 ? `${names[0]}, & ${names[1]}` : `${names.slice(0, -1).join(', ')}, & ${names.at(-1)}`;
  const year = (c['date-released'] ?? '').slice(0, 4) || 'n.d.';
  const doi = c.doi ? ` https://doi.org/${c.doi}` : '';
  return `${who} (${year}). ${c.title} (Version ${c.version}) [Computer software].${doi || ` ${c['repository-code']}`}`;
}

function bibtex(c) {
  const year = (c['date-released'] ?? '').slice(0, 4);
  const key = `${c.authors[0]['family-names'].toLowerCase()}_${year}_${c.title.toLowerCase().replace(/^the\s+/, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')}`;
  const fields = [
    ['author', c.authors.map((a) => `${a['family-names']}, ${a['given-names']}`).join(' and ')],
    ['title', c.title],
    ['version', c.version],
    ['year', year],
    ['url', c['repository-code']],
    ...(c.doi ? [['doi', c.doi]] : []),
  ];
  return `@software{${key},\n${fields.map(([k, v]) => `  ${k.padEnd(7)} = {${v}}`).join(',\n')}\n}`;
}

const cff = readCff(fs.readFileSync(path.join(ROOT, 'CITATION.cff'), 'utf8'));
const APA = apa(cff), BIBTEX = bibtex(cff);

fs.writeFileSync(path.join(ROOT, 'src', 'v2', 'citation.js'),
  `// Made by scripts/cite.js from CITATION.cff. Don't edit by hand: edit CITATION.cff, then run \`npm run cite\`.\nexport const APA = ${JSON.stringify(APA)};\nexport const BIBTEX = ${JSON.stringify(BIBTEX)};\n`);
console.log('wrote src/v2/citation.js');

const readme = path.join(ROOT, 'README.md');
if (fs.existsSync(readme)) {
  const text = fs.readFileSync(readme, 'utf8');
  const block = `<!-- cite:start (made by scripts/cite.js from CITATION.cff) -->\nIf you use this work in your research, please cite the following:\n\n**APA**\n\n\`\`\`text\n${APA}\n\`\`\`\n\n**BibTeX**\n\n\`\`\`bibtex\n${BIBTEX}\n\`\`\`\n<!-- cite:end -->`;
  const next = text.replace(/<!-- cite:start[\s\S]*?<!-- cite:end -->/, block);
  if (next !== text) { fs.writeFileSync(readme, next); console.log('updated README.md'); }
}
