// The New Neighbor: the helper bear for demo mode. It sits in the bottom-left corner and says,
// in plain words, what to do on the page in front of you. If you go quiet for a while it offers
// a tip. Everything here is per screen and per role; nothing touches the game state.
const IDLE_MS = 40000; // long enough to read and think, short enough to catch someone stuck

// [what this page is for, ...tips for when someone seems stuck]
const TALK = {
  landing: ['Hi, I\'m Bruno! A new neighbor is moving in from the south, and they\'ve never had an arctic entry. Let\'s help them get settled. To start, pick how you\'ll play.',
    'Playing together in one room? "One computer" is the easiest way to begin.', ...(window.claude ? ['If everyone has a phone, the new neighbor hosts and everyone else joins with a code.'] : [])],
  landingOffline: ['Hi, I\'m Bruno! A new neighbor is moving in from the south, and they\'ve never had an arctic entry. Let\'s help them get settled. Press "Start a game" and pass this device around.',
    'Everything you need is in this one file. No internet needed!', 'Feedback answers are saved on this device. Download them before you clear anything.'],
  host: ['You\'re the new neighbor, so you host. Press "Make a game code", then share the four letters with your community so they can come over.',
    'Type your name first, so everyone knows who just moved in.'],
  join: ['Your new neighbor has a four-letter code. Type it in with your name, and you\'ll be at their door.',
    'No code yet? Ask the new neighbor to press "Make a game code".'],
  waiting: ['You\'re in! While everyone arrives, think about what you keep in your own entry. The game starts when the new neighbor is ready.',
    'Waiting is part of moving day. Hang tight!'],
  setup: ['Let\'s plan the moving day. Choose which steps to play: each one is an exercise. Leave one out and I\'ll fill it in for you.',
    'Short on time? Untick a step or two. The game fills in what you skip.', 'The feedback form at the end helps the people who made this game.'],
  'goals:neighbor': ['Welcome to the neighborhood! First, what do you want your entry to do for you? Click a suggested goal to add it, or write your own.',
    'Try a personal goal too: something only your household would need.', 'You can click any of your goals to change its wording after your neighbors weigh in.',
    'Add a prompt at the bottom of the page to get your neighbors thinking.', 'When the goals feel right, press "I agree" in the bar at the top.'],
  'goals:community': ['Your new neighbor doesn\'t know winters here yet. Help them choose goals: add a suggested one, or write a community goal from your own experience.',
    'What does everyone on your street need an entry for? Write it as a community goal.', 'Read the new neighbor\'s prompts beside the goal box for ideas.',
    'Happy with the goals? Press "I agree" in the bar at the top.'],
  'sort:neighbor': ['The moving truck is here! Your neighbors decide what goes into the entry. Press items in Suggestions to point out what you\'ll need: they turn gold.',
    'Missing something you own? Add an item in the box at the bottom.', 'When the entry holds what you want, press "I agree" at the top.'],
  'sort:community': ['The moving truck is here! Drag the new neighbor\'s things into the arctic entry, or tap one and then tap where it goes. Gold items are what they asked for.',
    'Not sure about something? "Not applicable" at the bottom is for things that don\'t belong anywhere.', 'Think about what comes in wet, cold or dirty: that\'s what the entry is for.',
    'All sorted? Press "I agree" at the top.'],
  orient: ['Storms here come from somewhere! Pick their direction, then turn the house and slide the entry along its walls. See the calm patch behind the house? That\'s the lee.',
    'Put the entry in the lee and its door stays clear of drifting snow.', 'Drag the coral handle at the house corner to turn it.', 'Try the entry on a corner too: the wind slides past corners differently.'],
  design: ['Now everyone builds an entry of their own. Drag the coral arrows to resize the room, drag the doors and windows, and drag shelves and hooks in from the toolbar.',
    'Watch the projected score beside the 3D view: a room that\'s too big wastes space.', 'Check where the wind comes from before you move the outside door. A door facing the storm loses points.', 'The pink strip at the bottom is the house. That wall stays put.',
    'Try the Insulated switch to make the entry warm like the house.', 'Stuck? "Lay out my room for me" makes a starting point you can change.',
    'Ready? Press "I agree" at the top.'],
  place: ['Time to unpack! Pick a wall to unfold it above the plan. Then drag each thing from the toolbar onto the floor, a shelf, the hooks or the freezer.',
    'Coats go on the hooks, wet gear on the drying rack, boots on the boot rack, and frozen food in the freezer.', 'Tap the little ? on the drawing if the plan and the wall view are confusing.',
    'Anything left in the toolbar counts against your score.', 'Done unpacking? Press "I agree" at the top.'],
  score: ['Moving day is done! Every room gets its own score. Goals in their own colours show what each room did for the new neighbor.',
    'Pick a row to see someone else\'s room in 3D.', 'Talk it over: who made a small room work? What would you do differently?'],
  feedback: ['Thanks for helping your new neighbor settle in! Please fill out this short form. Skip any question you like.',
    'There are no wrong answers. Short ones are fine.'],
};

const BEAR_SVG = `<svg viewBox="0 0 120 120" aria-hidden="true">
  <circle cx="30" cy="30" r="17" fill="#8A4B2A"/><circle cx="30" cy="30" r="9" fill="#D9A27A"/>
  <circle cx="90" cy="30" r="17" fill="#8A4B2A"/><circle cx="90" cy="30" r="9" fill="#D9A27A"/>
  <ellipse cx="60" cy="64" rx="44" ry="40" fill="#A55E34"/>
  <ellipse cx="60" cy="80" rx="23" ry="17" fill="#E8C29C"/>
  <ellipse cx="60" cy="71" rx="9" ry="6.5" fill="#3B2216"/>
  <path d="M60 77v6M50 85q10 8 20 0" fill="none" stroke="#3B2216" stroke-width="3" stroke-linecap="round"/>
  <circle cx="43" cy="56" r="5.5" fill="#2B1A12"/><circle cx="77" cy="56" r="5.5" fill="#2B1A12"/>
  <circle cx="45" cy="54" r="1.8" fill="#fff"/><circle cx="79" cy="54" r="1.8" fill="#fff"/>
  <path d="M36 46q7-5 14-1M70 45q7-4 14 1" fill="none" stroke="#5E331C" stroke-width="2.5" stroke-linecap="round"/>
  <ellipse cx="36" cy="72" rx="6" ry="3.5" fill="#E8836F" opacity=".55"/><ellipse cx="84" cy="72" rx="6" ry="3.5" fill="#E8836F" opacity=".55"/>
  <path d="M22 100q38 18 76 0l-4 12q-34 12-68 0z" fill="#00AEB3"/><path d="M78 104l8 14 8-3-6-13z" fill="#2D5856"/>
</svg>`;

let el = null, key = null, tipIndex = 0, idleTimer = null, hidden = false, mini = false;

function ensure() {
  if (el) return el;
  el = document.createElement('div');
  el.className = 'bear';
  el.setAttribute('role', 'complementary');
  el.setAttribute('aria-label', 'Helper bear');
  el.innerHTML = `<div class="bear-bubble" aria-live="polite"><p class="bear-text"></p>
      <div class="bear-tools"><button class="small ghost" data-bear="tip">Another tip</button><button class="small ghost" data-bear="mini">Hide</button></div></div>
    <button class="bear-face" data-bear="face" title="Bruno the helper bear">${BEAR_SVG}</button>`;
  document.body.appendChild(el);
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-bear]');
    if (!b) return;
    e.stopPropagation();
    if (b.dataset.bear === 'mini') { mini = true; draw(); }
    else if (b.dataset.bear === 'face') { mini = !mini; draw(); }
    else nextTip();
  });
  for (const ev of ['pointerdown', 'keydown', 'wheel', 'touchstart']) window.addEventListener(ev, resetIdle, { passive: true, capture: true });
  return el;
}

const MORE = 'Want every detail? Press "? Help" at the top for the full guide to this step.';
function lines() {
  const k = window.AE_OFFLINE && key?.startsWith('landing') ? 'landingOffline' : key;
  const l = TALK[k] ?? TALK[k?.split(':')[0]] ?? null;
  // Bruno gives the short version; the full guide is one tap away.
  return l && !['landing', 'landingOffline', 'host', 'join', 'waiting'].includes(k?.split(':')[0]) ? [...l, MORE] : l;
}

function say(text) {
  ensure();
  el.querySelector('.bear-text').textContent = text;
  el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
}

function draw() {
  if (!el) return;
  el.hidden = hidden;
  el.classList.toggle('mini', mini);
  document.body.classList.toggle('has-bear', !hidden); // leaves room so the bear never covers a button
}

function nextTip() {
  const l = lines();
  if (!l) return;
  const tips = l.slice(1);
  if (!tips.length) return say(l[0]);
  say(tips[tipIndex % tips.length]);
  tipIndex++;
}

function resetIdle() {
  clearTimeout(idleTimer);
  if (hidden) return;
  idleTimer = setTimeout(() => {
    // A gentle nudge: open the bubble and give the next tip.
    mini = false; draw(); nextTip(); resetIdle();
  }, IDLE_MS);
}

// Show the bear for this page (or hide it, when demo mode is off).
export function bearFor(pageKey, on) {
  hidden = !on;
  if (!on) { if (el) draw(); clearTimeout(idleTimer); return; }
  ensure();
  if (pageKey !== key) { key = pageKey; tipIndex = 0; mini = false; const l = lines(); if (l) say(l[0]); }
  draw();
  resetIdle();
}
