// The New Neighbor: Credits & contact. Shown from the toolbar and at the end of the game,
// and kept in one place so the landing page, the game and the offline file say the same thing.
// Anything in [SQUARE BRACKETS] is still to be filled in by the project team.
import { APA, BIBTEX } from './citation.js';
export const REPO_URL = 'https://github.com/ithomas25/arctic-entry-new-neighbor';
export const PROJECT_URL = 'https://akcollaboratory.org';

export const PEOPLE = [
  { name: 'Isabella Thomas', role: 'Design & development' },
  { name: 'Curtis Trueblood', role: 'Design & development' },
  { name: 'Todd Nicewonger', role: 'Project supervisor' },
];

export const FUNDING = 'This material is based upon work supported by the National Science Foundation under Award No. GR1172. Any opinions, findings, and conclusions or recommendations expressed in this material are those of the author(s) and do not necessarily reflect the views of the National Science Foundation.';

export const CONTACT_URL = 'https://www.akcollaboratory.org/about-us';

const link = (href, text) => `<a href="${href}" target="_blank" rel="noopener">${text}</a>`;

export function creditsHTML() {
  return `<h2>Credits &amp; contact</h2>
    <h3>Made by</h3>
    <ul class="credit-people">${PEOPLE.map((p) => `<li><b>${p.name}</b>: ${p.role}</li>`).join('')}</ul>
    <h3>The project</h3>
    <p>The New Neighbor is part of <b>Co-Designing Arctic Entryways</b>, a research project at the ${link(PROJECT_URL, 'AK Design Collaboratory')}.</p>
    <h3>AI assistance</h3>
    <p>Parts of the code were developed with the help of Anthropic's Claude.</p>
    <h3>Funding</h3>
    <p class="small">${FUNDING}</p>
    <h3>Contact</h3>
    <p>Reach the project team through the AK Design Collaboratory: ${link(CONTACT_URL, 'akcollaboratory.org/about-us')}.</p>
    <h3>Source</h3>
    <p>The game's code and content are on GitHub: ${link(REPO_URL, 'arctic-entry-new-neighbor')}.</p>
    <h3>How to cite</h3>
    <p>If you use this work in your research, please cite the following:</p>
    <p class="small"><b>APA</b> <button type="button" class="small" data-copy="apa">Copy</button></p>
    <pre class="cite"><code>${esc(APA)}</code></pre>
    <p class="small"><b>BibTeX</b> <button type="button" class="small" data-copy="bibtex">Copy</button></p>
    <pre class="cite"><code>${esc(BIBTEX)}</code></pre>`;
}
const esc = (t) => String(t).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

// Open Credits & contact in the page's dialog (from the game's toolbar, the score, or a footer).
export function showCredits() {
  const dlg = document.getElementById('dialog');
  dlg.innerHTML = `<form method="dialog" class="stack credits" data-raw>${creditsHTML()}<div class="row"><button class="primary" value="ok">Close</button></div></form>`;
  if (!dlg.open) dlg.showModal();
}

// The footer: in full on the landing page, folded into one small line during a game.
export function footerHTML({ fold = false } = {}) {
  const body = `<span>Isabella Thomas · Curtis Trueblood · Todd Nicewonger</span> · <span>Co-Designing Arctic Entryways, ${link(PROJECT_URL, 'AK Design Collaboratory')}</span> · <button type="button" class="linkish" data-credits>Credits</button> · ${link(REPO_URL, 'Source on GitHub')}`;
  return fold ? `<details class="site-foot-fold" data-raw><summary>About this game</summary><p>${body}</p></details>` : `<p data-raw>${body}</p>`;
}

// The Copy buttons and footer Credits links work wherever they appear.
document.addEventListener('click', (e) => {
  if (e.target.closest('[data-credits]')) { showCredits(); return; }
  const b = e.target.closest('[data-copy]');
  if (!b) return;
  const text = b.dataset.copy === 'apa' ? APA : BIBTEX;
  const done = (msg) => { b.textContent = msg; setTimeout(() => { b.textContent = 'Copy'; }, 2000); };
  navigator.clipboard?.writeText(text).then(() => done('Copied ✓'), () => done('Select and copy the text below'));
  if (!navigator.clipboard) done('Select and copy the text below');
});
