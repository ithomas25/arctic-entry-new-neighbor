// The New Neighbor: Credits & contact. Shown from the toolbar and at the end of the game,
// and kept in one place so the landing page, the game and the offline file say the same thing.
// Anything in [SQUARE BRACKETS] is still to be filled in by the project team.
export const REPO_URL = 'https://github.com/ithomas25/arctic-entry-new-neighbor';
export const PROJECT_URL = 'https://akcollaboratory.org';

export const PEOPLE = [
  { name: 'Isabella Thomas', role: 'Design & development', note: '[title / affiliation]' },
  { name: 'Curtis Trueblood', role: 'Design & development', note: '[title / affiliation]' },
  { name: 'Todd Nicewonger', role: 'Project supervisor', note: '[title / affiliation]' },
];

export const FUNDING = 'This material is based upon work supported by the National Science Foundation under Award No. [NSF AWARD #]. Any opinions, findings, and conclusions or recommendations expressed in this material are those of the author(s) and do not necessarily reflect the views of the National Science Foundation.';

export const CONTACT = '[PROJECT CONTACT]';

const link = (href, text) => `<a href="${href}" target="_blank" rel="noopener">${text}</a>`;

export function creditsHTML() {
  return `<h2>Credits &amp; contact</h2>
    <h3>Made by</h3>
    <ul class="credit-people">${PEOPLE.map((p) => `<li><b>${p.name}</b>: ${p.role}, ${p.note}</li>`).join('')}</ul>
    <h3>Community partners and collaborators</h3>
    <p>[TO BE WRITTEN WITH TODD]</p>
    <h3>The project</h3>
    <p>The New Neighbor is part of <b>Co-Designing Arctic Entryways</b>, a research project at the ${link(PROJECT_URL, 'AK Design Collaboratory')}.</p>
    <h3>Funding</h3>
    <p class="small">${FUNDING}</p>
    <h3>Contact</h3>
    <p>${CONTACT}</p>
    <h3>Source</h3>
    <p>The game's code and content are on GitHub: ${link(REPO_URL, 'arctic-entry-new-neighbor')}.</p>`;
}
