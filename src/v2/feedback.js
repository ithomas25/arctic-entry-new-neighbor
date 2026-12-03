// The New Neighbor: the feedback form (a web version of "The New Neighbor — Feedback Sheet")
// and the .xlsx export of everyone's answers.
//   one  — pick one          many — pick any         text — a written answer
//   grid — one choice per row, from the same columns
// An option ending in ':' opens a box for the rest of the answer ("Something like one: …").
import { makeXLSX } from './xlsx.js';

export const SECTIONS = [
  { title: 'About you (optional)', qs: [
    { id: 'q1', n: 1, type: 'one', text: 'Which role did you play?', options: ['New neighbor', 'Community member', 'I watched'] },
    { id: 'q2', n: 2, type: 'one', text: 'How did you play?', options: ['On my own phone or tablet', 'On a shared screen'] },
    { id: 'q3', n: 3, type: 'one', text: 'Does your home have an Arctic entry?', options: ['Yes', 'No', 'Something like one:'] },
  ] },
  { title: 'The game overall', qs: [
    { id: 'q4', n: 4, type: 'grid', text: 'Check one box for each line.', cols: ['Yes', 'Somewhat', 'No'], rows: [
      'The game was easy to understand', 'The game was fun or interesting', 'The game felt like it was about my community', 'My ideas were heard',
      'The drawings (plan, wall view, 3D view) made sense', 'The game was the right length', 'I would play it again or share it'] },
    { id: 'q5', n: 5, type: 'text', text: 'What was the most confusing part?' },
  ] },
  { title: 'Each step', qs: [
    { id: 'q6', n: 6, type: 'grid', text: 'For each step, check one box.', cols: ['Liked it', 'It was OK', "Didn't work for me", "Didn't play"], rows: ['1. Set goals', '2. Sort what comes in', '3. Orient your entry', '4. Design your entry', '5. Place everything', '6. Score'] },
    { id: 'q7', n: 7, type: 'text', text: 'Which step was the most useful for talking about real entries? Why?' },
    { id: 'q8', n: 8, type: 'text', text: "Was anything in the goals or items wrong, or not how it's done here?" },
    { id: 'q9', n: 9, type: 'one', text: 'Did the score match what you think makes a good entry?', options: ['Yes', 'Partly', 'No'] },
    { id: 'q9b', n: null, type: 'text', text: 'What does a good entry need that the score missed?' },
  ] },
  { title: 'Your entry', qs: [
    { id: 'q10', n: 10, type: 'text', text: 'What does your own entry (or one you know) have that the game was missing?' },
    { id: 'q11', n: 11, type: 'many', text: 'What do you wish worked better in your entry? Check any that apply.', options: ['Staying warm / keeping heat in the house', 'Storage space', 'Drying wet gear', 'Keeping food frozen or cool', 'Lighting', 'Flooring', 'The doors', 'Room for visitors', 'Something else:'] },
    { id: 'q12', n: 12, type: 'text', text: 'If you could tell a real new neighbor one thing about entries here, what would it be?' },
  ] },
  { title: 'Anything else', qs: [
    { id: 'q13', n: 13, type: 'text', text: 'What is one thing we should change before we play this with more people?' },
    { id: 'q14', n: 14, type: 'one', text: 'Would you like to help test the next version?', options: ['Yes. The best way to reach me:', 'No thanks'] },
  ] },
];
const QUESTIONS = SECTIONS.flatMap((s) => s.qs);

const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const opens = (o) => o.endsWith(':');

// The form, filled with any answers already given.
export function formHTML(answers = {}, prefill = {}) {
  const a = { ...prefill, ...answers };
  const q = (x) => {
    const name = x.id;
    const label = `<legend><b>${x.n ? `${x.n}. ` : ''}${esc(x.text)}</b></legend>`;
    if (x.type === 'text') return `<fieldset class="fb-q"><label class="fb-text">${label.replace('legend', 'span').replace('/legend', '/span')}<textarea name="${name}" rows="2" maxlength="600">${esc(a[name] ?? '')}</textarea></label></fieldset>`;
    if (x.type === 'one' || x.type === 'many') {
      const sel = x.type === 'one' ? [a[name]] : a[name] ?? [];
      return `<fieldset class="fb-q">${label}<div class="fb-opts">${x.options.map((o, i) => `<label class="fb-opt"><input type="${x.type === 'one' ? 'radio' : 'checkbox'}" name="${name}" value="${esc(o)}" ${sel.includes(o) ? 'checked' : ''}><span>${esc(o.replace(/:$/, ''))}</span>${opens(o) ? `<input type="text" class="fb-more" name="${name}_more_${i}" maxlength="200" value="${esc(a[`${name}_more_${i}`] ?? '')}" aria-label="${esc(o)}">` : ''}</label>`).join('')}</div></fieldset>`;
    }
    return `<fieldset class="fb-q">${label}<div class="table-wrap"><table class="fb-grid"><thead><tr><th></th>${x.cols.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead>
      <tbody>${x.rows.map((r, i) => `<tr><th scope="row">${esc(r)}</th>${x.cols.map((c) => `<td><input type="radio" name="${name}_${i}" value="${esc(c)}" aria-label="${esc(`${r}: ${c}`)}" ${a[`${name}_${i}`] === c ? 'checked' : ''}></td>`).join('')}</tr>`).join('')}</tbody></table></div></fieldset>`;
  };
  return SECTIONS.map((s) => `<section class="fb-sec"><h3>${esc(s.title)}</h3>${s.qs.map(q).join('')}</section>`).join('');
}

// Read the form back into a flat answers object.
export function readForm(form) {
  const fd = new FormData(form), out = {};
  for (const x of QUESTIONS) {
    if (x.type === 'text') { const v = String(fd.get(x.id) ?? '').trim(); if (v) out[x.id] = v; }
    if (x.type === 'one') { const v = fd.get(x.id); if (v) out[x.id] = String(v); }
    if (x.type === 'many') { const v = fd.getAll(x.id).map(String); if (v.length) out[x.id] = v; }
    if (x.type === 'grid') x.rows.forEach((_, i) => { const v = fd.get(`${x.id}_${i}`); if (v) out[`${x.id}_${i}`] = String(v); });
    if (x.options) x.options.forEach((o, i) => { if (!opens(o)) return; const v = String(fd.get(`${x.id}_more_${i}`) ?? '').trim(); if (v) out[`${x.id}_more_${i}`] = v; });
  }
  return out;
}

// One row per player, one column per question (grid questions get a column per line).
export function sheetRows(entries) {
  const head = ['Game', 'Place', 'Player', 'Seat', 'Role in the game', 'Sent'];
  const cols = [];
  for (const x of QUESTIONS) {
    const tag = x.n ? `Q${x.n}` : 'Q9';
    if (x.type === 'grid') x.rows.forEach((r, i) => cols.push({ h: `${tag} ${r}`, get: (a) => a[`${x.id}_${i}`] ?? '' }));
    else if (x.type === 'text') cols.push({ h: `${tag} ${x.text}`, get: (a) => a[x.id] ?? '' });
    else {
      const more = (a) => (x.options ?? []).map((o, i) => (opens(o) && a[`${x.id}_more_${i}`] ? `${o} ${a[`${x.id}_more_${i}`]}` : null)).filter(Boolean);
      cols.push({ h: `${tag} ${x.text}`, get: (a) => { const v = x.type === 'many' ? a[x.id] ?? [] : a[x.id] ? [a[x.id]] : []; return v.map((o) => (opens(o) ? more(a).find((m) => m.startsWith(o)) ?? o : o)).join('; '); } });
    }
  }
  return [[...head, ...cols.map((c) => c.h)], ...entries.map((e) => [e.game ?? '', e.place ?? '', e.name, e.seat, e.role, e.at ? new Date(e.at).toLocaleString() : '', ...cols.map((c) => c.get(e.answers))])];
}

// One row per room: the score each player's entry earned in that game.
export function resultRows(results) {
  return [['Game', 'Place', 'Date', 'Player', 'Role in the game', 'Room (ft)', 'Insulated', 'Volume score (ft³)', 'Goals met', 'Goals set', 'Points', 'Points possible', 'Things that did not fit'],
    ...results.map((r) => [r.game, r.place ?? '', r.date ?? '', r.name, r.role, r.room, r.insulated ? 'Yes' : 'No', r.volumeScore, r.goalsMet, r.goals, r.points, r.max, r.unplaced ?? ''])];
}

// The workbook: answers, room results and the question list.
export function feedbackWorkbook(entries, results = []) {
  const rows = sheetRows(entries);
  const sheets = [{ name: 'Feedback', rows, widths: rows[0].map((h, i) => (i < 6 ? 16 : Math.min(48, Math.max(14, Math.round(String(h).length * 0.6))))) }];
  if (results.length) sheets.push({ name: 'Game results', rows: resultRows(results), widths: [12, 16, 18, 16, 16, 12, 10, 14, 10, 10, 8, 10, 30] });
  sheets.push({ name: 'Questions', rows: [['Question', 'Text'], ...QUESTIONS.map((x) => [x.n ? `Q${x.n}` : 'Q9 (follow-up)', x.text])], widths: [16, 90] });
  return makeXLSX(sheets);
}

// Hand a file to the viewer: through the page's downloads permission on claude.ai, or as an
// ordinary browser download anywhere else (including the offline file, with no internet).
export async function saveFile(data, filename, type = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') {
  const downloads = window.AE_OFFLINE ? null : await window.claude?.use?.('downloads').catch(() => null);
  if (downloads) { await downloads.save({ filename, data }); return; }
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
