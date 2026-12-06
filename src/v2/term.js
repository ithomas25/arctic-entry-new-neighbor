// The New Neighbor: what the players call the room. The game's text says "arctic entry",
// "entryway" or "porch"; once a game picks "arctic entryway", "arctic porch" or a word of its
// own, every one of those on screen is rewritten to match, keeping capitals and plurals.
// It watches the page, so new text (dialogs, Bruno, toasts) follows too. Text players type,
// and anything marked data-raw, is left alone.
const WORD = /\b(an?\s+)?(arctic\s+)?(entryways|entryway|entries|entry|porches|porch)\b/gi;
let words = null, key = '', own = null;

const plural = (w) => (/(s|x|ch|sh)$/i.test(w) ? `${w}es` : /[^aeiou]y$/i.test(w) ? `${w.slice(0, -1)}ies` : `${w}s`);
function wordsFor(term) {
  if (term?.key === 'porch') return { full: 'arctic porch', short: 'porch' };
  if (term?.key === 'custom' && term.word) return { full: term.word, short: term.word };
  return { full: 'arctic entryway', short: 'entryway' };
}

function fit(src, out) {
  // Title Case in, Title Case out; a capital first letter in, a capital first letter out.
  if (/^[A-Z][a-z]*\s+[A-Z]/.test(src)) return out.replace(/\b\w/g, (c) => c.toUpperCase());
  if (/^[A-Z]/.test(src)) return out[0].toUpperCase() + out.slice(1);
  return out;
}

export function T(text) {
  if (!words || !text) return text;
  // A word of the players' own can contain "entry" or "porch" ("cold porch"). Leave it as it is
  // wherever it's already written, or each rewrite would grow it again ("cold cold porch"…).
  const kept = [];
  if (own) text = text.replace(own, (m) => `\u0001${kept.push(m) - 1}\u0002`);
  return text.replace(WORD, (m, article, arctic, w) => {
    const many = /ways$|ies$|ches$/i.test(w);
    let out = arctic ? words.full : words.short;
    if (many) out = arctic ? plural(words.full) : plural(words.short);
    const word = fit(arctic ? m.slice(article?.length ?? 0) : w, out);
    if (!article) return word;
    // "an entry" becomes "a porch": the article follows the new word
    const a = /^[aeiou]/i.test(word) ? 'an' : 'a';
    const space = article.match(/\s+$/)[0];
    return `${article[0] === 'A' ? a[0].toUpperCase() + a.slice(1) : a}${space}${word}`;
  }).replace(/\u0001(\d+)\u0002/g, (m, i) => kept[i]);
}

const written = new WeakMap();
const skip = (el) => !el || el.closest('svg, script, style, textarea, [data-raw]');
function fixText(node) {
  if (skip(node.parentElement) || written.get(node) === node.data) return;
  const next = T(node.data);
  if (next !== node.data) node.data = next;
  written.set(node, node.data);
}
function fixAttrs(el) {
  if (skip(el)) return;
  for (const a of ['title', 'placeholder', 'aria-label']) {
    const v = el.getAttribute?.(a);
    if (v) { const n = T(v); if (n !== v) el.setAttribute(a, n); }
  }
}
function walk(root) {
  if (root.nodeType === 3) { fixText(root); return; }
  if (root.nodeType !== 1 || skip(root)) return;
  fixAttrs(root);
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let n = tw.nextNode(); n; n = tw.nextNode()) n.nodeType === 3 ? fixText(n) : fixAttrs(n);
}

let observer = null;
// Set the game's word; returns true when it changed (the caller then redraws its screens,
// since text already rewritten can't be rewritten back).
export function setTerm(term) {
  const k = JSON.stringify(term ?? null);
  if (k === key) return false;
  key = k;
  words = wordsFor(term);
  own = term?.key === 'custom' ? new RegExp(`\\b(?:${[...new Set([plural(words.full), words.full])].map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\b`, 'gi') : null;
  if (!observer) {
    observer = new MutationObserver((list) => {
      for (const m of list) {
        if (m.type === 'characterData') fixText(m.target);
        else if (m.type === 'attributes') fixAttrs(m.target);
        else m.addedNodes.forEach(walk);
      }
    });
    observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['title', 'placeholder', 'aria-label'] });
  }
  walk(document.body);
  return true;
}
// The room's name for headings built in code ("Design your porch").
export const termWord = (full = false) => (full ? (words ?? wordsFor(null)).full : (words ?? wordsFor(null)).short);
