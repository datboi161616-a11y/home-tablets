// Tom · Space & flight trivia (Trivia.dc.html in the design)
// Rounds of five questions from the local bank. Each new round takes the questions he has
// never been asked first (then the ones asked longest ago), so nothing repeats until the
// whole bank (or the whole chosen kind of question) has been through. One question a day
// is the "question of the day": it comes first, and the deck shows when it is waiting.
import { QUESTIONS, CATEGORIES, seeded, shuffle } from '../services/space-trivia.js';
import { FRAME_CSS, frame, tickFrame } from '../services/deckframe.js';

const PER_ROUND = 5;
// Rank grows with all the wings Tom has ever earned (4+ right in a round).
const RANKS = [[50, 'ASTRONAUT'], [25, 'ACE'], [10, 'CAPTAIN'], [3, 'PILOT'], [0, 'CADET']];
const rankFor = (wings) => RANKS.find(([n]) => wings >= n)[1];

// Next rank up and how many more wings it needs (null at the top rank).
function nextRank(wings) {
  const up = RANKS.filter(([n]) => n > wings).pop();
  return up ? { name: up[1], more: up[0] - wings } : null;
}

const STATS_KEY = 'trivia.stats.v1'; // { wings, rounds, right, asked, streak, lastWingsDay, run, bestRun }
const TODAY_KEY = 'trivia.today.v2'; // this round and today's tally, so leaving the screen doesn't lose it
const SEEN_KEY = 'trivia.seen.v1';   // { questionIndex: dayNum it was last shown }
const CAT_KEY = 'trivia.cat.v1';     // the kind of question he picked
const QOTD_KEY = 'trivia.qotd.v1';   // { day, idx, answered, right } (bridge.js reads it too)
const SKIPPED = -1;                  // "SHOW ANSWER" pressed instead of picking

let state;
let root;
let clockTimer = 0;

const dayKey = (d = new Date()) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
const dayNum = (d = new Date()) => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') || d; } catch (e) { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage full */ } };
const stats = () => Object.assign({ wings: 0, rounds: 0, right: 0, asked: 0, streak: 0, lastWingsDay: '', run: 0, bestRun: 0 }, read(STATS_KEY, {}));
const catOf = (id) => CATEGORIES.find((c) => c.id === id) || CATEGORIES[0];
const inCat = (k, cat) => cat === 'all' || QUESTIONS[k].c === cat;

function saveToday() {
  const s = state;
  write(TODAY_KEY, { day: s.day, cat: s.cat, qs: s.qs, i: s.i, score: s.score, chosen: s.chosen, done: s.done, marks: s.marks, tally: s.tally });
}
function markSeen(idx) {
  const seen = read(SEEN_KEY, {});
  seen[idx] = dayNum();
  write(SEEN_KEY, seen);
}

// Questions in the order he should meet them: never asked first, then asked longest ago
// (today's last of all), mixed up with a date-seeded shuffle inside each group.
function freshOrder(cat) {
  const today = dayNum();
  const seen = read(SEEN_KEY, {});
  const pool = QUESTIONS.map((_, k) => k).filter((k) => inCat(k, cat));
  return shuffle(pool, seeded(today * 3 + cat.length))
    .map((k, pos) => ({ k, pos, age: seen[k] || 0 }))
    .sort((x, y) => x.age - y.age || x.pos - y.pos) // pos tie-break: old WebViews sort unstably
    .map((x) => x.k);
}

/** Today's question of the day (picked once a day from the questions he's met least). */
function questionOfTheDay() {
  const q = read(QOTD_KEY, null);
  if (q && q.day === dayKey() && QUESTIONS[q.idx]) return q;
  const fresh = { day: dayKey(), idx: freshOrder('all')[0], answered: false, right: false };
  write(QOTD_KEY, fresh);
  return fresh;
}

/** The next five questions: the question of the day first if it's still waiting. */
function nextRoundQuestions(cat) {
  const qotd = questionOfTheDay();
  let order = freshOrder(cat);
  if (!qotd.answered) order = [qotd.idx].concat(order.filter((k) => k !== qotd.idx));
  return order.slice(0, PER_ROUND);
}

// One question as shown: its answers shuffled (seeded, so a resumed question looks the same).
function shown(k) {
  const q = QUESTIONS[k];
  const o = shuffle(q.o.map((_, j) => j), seeded(dayNum() * 7 + k));
  return { ...q, idx: k, o: o.map((j) => q.o[j]), a: o.indexOf(q.a) };
}

function newRound(cat) {
  const s = state;
  if (s.day !== dayKey()) { s.day = dayKey(); s.tally = { rounds: 0, right: 0, asked: 0 }; } // a new day's tally
  s.cat = cat;
  s.qs = nextRoundQuestions(cat);
  s.i = 0; s.score = 0; s.chosen = null; s.done = false; s.marks = [];
}

function finishRound() {
  const st = stats();
  st.rounds += 1;
  state.tally.rounds += 1;
  if (state.score >= 4) {
    st.wings += 1;
    const today = dayKey();
    if (st.lastWingsDay !== today) {
      const yesterday = dayKey(new Date(Date.now() - 86400000));
      st.streak = st.lastWingsDay === yesterday ? st.streak + 1 : 1;
      st.lastWingsDay = today;
    }
  }
  write(STATS_KEY, st);
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function seenCount(cat) {
  const seen = read(SEEN_KEY, {});
  let n = 0, all = 0;
  QUESTIONS.forEach((_, k) => { if (inCat(k, cat)) { all += 1; if (seen[k]) n += 1; } });
  return { n, all };
}

function render() {
  const s = state;
  const cur = shown(s.qs[s.i]);
  const right = s.chosen === cur.a;
  const last = s.i === s.qs.length - 1;

  const answered = s.chosen !== null;
  const letter = (k) => String.fromCharCode(65 + k);
  const opts = cur.o.map((label, k) => {
    let cls = '', mark = '';
    // A tick or cross as well as the colour, so it reads at a glance.
    if (answered && k === cur.a) { cls = ' tv-right'; mark = '✓'; }
    else if (s.chosen === k) { cls = ' tv-wrong'; mark = '✗'; }
    else if (answered) cls = ' tv-dim';
    return `<button data-pick="${k}" class="tv-opt${cls}">
      <span class="tv-letter">${letter(k)}</span><span>${esc(label)}</span>${mark ? `<span class="tv-mark">${mark}</span>` : ''}</button>`;
  }).join('');

  // Progress pips for this round: green right, red wrong, grey shown, amber = now.
  root.querySelector('[data-pips]').innerHTML = s.qs.map((_, k) => {
    const m = k < s.i || (k === s.i && answered) ? s.marks[k] : k === s.i ? 'now' : '';
    const bg = { r: '#7CF29A', w: '#FF6B57', s: '#6F8FA0', now: '#FFB547' }[m];
    return `<span class="tv-pip"${bg ? ` style="background:${bg}"` : ''}></span>`;
  }).join('');

  // The kind of question: the chosen one lit up.
  root.querySelectorAll('[data-cat]').forEach((b) => b.classList.toggle('tv-on', b.dataset.cat === s.cat));

  const st = stats();

  // End of round: a short summary above the question.
  const sum = root.querySelector('[data-summary]');
  const done = last && answered;
  if (done) {
    const got = s.score >= 4;
    const up = nextRank(st.wings);
    const toRank = up ? `${up.more} MORE WING${up.more > 1 ? 'S' : ''} TO MAKE ${up.name}` : 'TOP RANK REACHED';
    const pct = st.asked ? Math.round((100 * st.right) / st.asked) : 0;
    const t = s.tally;
    const seen = seenCount(s.cat);
    sum.innerHTML = `
      <div class="tv-sum-big" style="color:${got ? '#FFB547' : '#D7E6F0'}">${got ? '★ WINGS EARNED' : 'ROUND COMPLETE'} <b>${s.score}/${s.qs.length}</b></div>
      <div class="tv-sum-small">${toRank} · TODAY ${t.right}/${t.asked} · BEST RUN ${st.bestRun} · ALL-TIME ${pct}% · ${Math.min(seen.n, seen.all)}/${seen.all} MET</div>`;
    sum.style.display = 'block';
  } else {
    sum.style.display = 'none';
  }
  const qotd = read(QOTD_KEY, {});
  const isQotd = qotd.day === dayKey() && qotd.idx === cur.idx && s.i === 0;
  const num = root.querySelector('[data-num]');
  num.textContent = isQotd ? '★ QUESTION OF THE DAY' : `QUESTION ${s.i + 1} OF ${s.qs.length}`;
  num.style.color = isQotd ? '#FFB547' : '#5CE1E6';
  const qEl = root.querySelector('[data-q]');
  qEl.textContent = cur.q;
  qEl.style.fontSize = done ? '38px' : cur.q.length > 60 ? '54px' : '62px';
  root.querySelector('[data-opts]').innerHTML = opts;

  // Under the answers: the "why" once answered; before that, just his rank, quietly.
  const fb = root.querySelector('[data-feedback]');
  if (answered) {
    const head = right ? 'CORRECT' : s.chosen === SKIPPED ? `THE ANSWER IS ${letter(cur.a)}` : `NOT QUITE · IT’S ${letter(cur.a)}`;
    const color = right ? '#7CF29A' : s.chosen === SKIPPED ? '#5CE1E6' : '#FF9A8C';
    fb.innerHTML = `<b style="color:${color}">${head}</b><span>${esc(cur.why)}</span>`;
  } else {
    const alive = st.lastWingsDay === dayKey() || st.lastWingsDay === dayKey(new Date(Date.now() - 86400000));
    const streak = alive && st.streak > 1 ? ` · ${st.streak} DAYS RUNNING` : '';
    fb.innerHTML = `<i>${rankFor(st.wings)} · ★ ${st.wings}${streak}</i>`;
  }
  // Before answering, the button only reveals the answer (no skipping past by accident).
  const next = root.querySelector('[data-next]');
  next.textContent = !answered ? 'SHOW ANSWER' : last ? 'NEXT ROUND' : 'NEXT';
  next.classList.toggle('tv-reveal', !answered);
}

// k = the option picked, or SKIPPED for "SHOW ANSWER" (counts as not right).
function answer(k) {
  const s = state;
  const cur = shown(s.qs[s.i]);
  const ok = k === cur.a;
  s.chosen = k;
  s.marks[s.i] = ok ? 'r' : k === SKIPPED ? 's' : 'w';
  if (ok) s.score += 1;
  s.tally.asked += 1;
  if (ok) s.tally.right += 1;
  const st = stats();
  st.asked += 1;
  if (ok) st.right += 1;
  st.run = ok ? st.run + 1 : 0;
  st.bestRun = Math.max(st.bestRun, st.run);
  write(STATS_KEY, st);
  markSeen(cur.idx);
  const qotd = read(QOTD_KEY, {});
  if (qotd.day === dayKey() && qotd.idx === cur.idx && !qotd.answered) write(QOTD_KEY, Object.assign(qotd, { answered: true, right: ok }));
  if (s.i === s.qs.length - 1 && !s.done) { s.done = true; finishRound(); }
  saveToday();
  render();
}

function onClick(e) {
  const s = state;
  const cat = e.target.closest('[data-cat]');
  if (cat) {
    if (cat.dataset.cat === s.cat) return;
    try { localStorage.setItem(CAT_KEY, cat.dataset.cat); } catch (err) { /* storage off */ }
    newRound(cat.dataset.cat); // a fresh round of that kind (answers so far still count)
    saveToday();
    render();
    return;
  }
  const pick = e.target.closest('[data-pick]');
  if (pick && s.chosen === null) { answer(Number(pick.dataset.pick)); return; }
  if (e.target.closest('[data-next]')) {
    if (s.chosen === null) { answer(SKIPPED); return; }
    if (s.i < s.qs.length - 1) {
      s.i += 1;
      s.chosen = null;
    } else {
      newRound(s.cat); // five more, the least-met first (and after midnight, a new day's tally)
    }
    saveToday();
    render();
  }
}

export function mount(el) {
  const t = read(TODAY_KEY, null);
  let cat = 'all';
  try { cat = catOf(localStorage.getItem(CAT_KEY) || 'all').id; } catch (e) { /* storage off */ }
  // Pick up where he left off today; otherwise a fresh round.
  const resume = t && t.day === dayKey() && Array.isArray(t.qs) && t.qs.length && t.qs.every((k) => QUESTIONS[k]);
  state = { day: dayKey(), cat, qs: [], i: 0, chosen: null, score: 0, done: false, marks: [], tally: { rounds: 0, right: 0, asked: 0 } };
  if (resume) {
    Object.assign(state, {
      cat: catOf(t.cat).id, qs: t.qs, i: Math.min(t.i || 0, t.qs.length - 1), score: t.score || 0,
      chosen: t.chosen == null ? null : t.chosen, done: !!t.done, marks: t.marks || [],
      tally: Object.assign({ rounds: 0, right: 0, asked: 0 }, t.tally),
    });
  } else {
    newRound(cat);
    saveToday();
  }
  el.innerHTML = `
  <link rel="stylesheet" crossorigin href="https://fonts.googleapis.com/css2?family=Oxanium:wght@300;500;700&family=JetBrains+Mono:wght@400;600&display=swap">
  <style>${FRAME_CSS}
    .tv-root{position:absolute;left:112px;top:64px;width:1126px;height:672px;display:flex;flex-direction:column}
    .tv-root button{cursor:pointer;border:none;font-family:Oxanium,system-ui,sans-serif}
    .tv-top{flex:none;height:44px;display:flex;align-items:center}
    .tv-num{font-size:17px;letter-spacing:5px;white-space:nowrap;margin-right:10px}
    .tv-pip{width:26px;height:10px;border-radius:5px;background:#1C2A35;margin-left:8px}
    .tv-cats{margin-left:auto;display:flex}
    .tv-cat{height:44px;padding:0 18px;margin-left:8px;border-radius:22px;background:#131C24;color:#8FB0C0;font-size:14px;font-weight:700;letter-spacing:2px;white-space:nowrap}
    .tv-cat.tv-on{background:#5CE1E6;color:#000}
    .tv-mid{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:center;padding:0 6px}
    .tv-q{font-weight:500;line-height:1.08;color:#fff}
    .tv-sum{margin-bottom:18px}
    .tv-sum-big{font-size:50px;line-height:1;font-weight:700;letter-spacing:2px}
    .tv-sum-big b{color:#fff;margin-left:14px}
    .tv-sum-small{margin-top:10px;font-size:15px;letter-spacing:3px;color:#6F8FA0}
    .tv-opts{flex:none;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));grid-gap:12px}
    .tv-opt{min-height:112px;padding:8px 30px;text-align:left;font-size:30px;font-weight:700;line-height:1.1;color:#000;display:flex;align-items:center}
    .tv-opt:nth-child(odd){border-radius:56px 0 0 56px;padding-left:46px}
    .tv-opt:nth-child(even){border-radius:0 56px 56px 0;padding-right:46px}
    .tv-opt:nth-child(1){background:#FFB547}
    .tv-opt:nth-child(2){background:#B8A1FF}
    .tv-opt:nth-child(3){background:#6FA8FF}
    .tv-opt:nth-child(4){background:#F2A07B}
    .tv-opt:active{opacity:.8}
    .tv-opt.tv-right{background:#7CF29A}
    .tv-opt.tv-wrong{background:#FF6B57}
    .tv-root .tv-opt.tv-dim{background:#131C24;color:#6F8FA0}
    .tv-letter{flex:none;margin-right:20px;font-size:20px;letter-spacing:2px;opacity:.55}
    .tv-mark{flex:none;margin-left:auto;padding-left:16px;font-size:44px;line-height:1}
    .tv-foot{flex:none;height:104px;margin-top:8px;display:flex;align-items:center}
    .tv-fb{flex:1;min-width:0;margin-right:28px;padding-left:6px}
    .tv-fb b{display:block;margin-bottom:6px;font-size:17px;letter-spacing:5px}
    .tv-fb span{font-size:27px;line-height:1.2;color:#D7E6F0}
    .tv-fb i{font-style:normal;font-size:17px;letter-spacing:5px;color:#6F8FA0}
    .tv-next{flex:none;height:72px;padding:0 42px 0 30px;border-radius:0 36px 36px 0;background:#FFB547;color:#000;font-size:22px;font-weight:700;letter-spacing:4px}
    .tv-next:active{background:#FFD08A}
    .tv-next.tv-reveal{height:56px;padding:0 26px;border-radius:28px;background:#131C24;color:#8FB0C0;font-size:15px;letter-spacing:3px}
  </style>
  <div class="dk">
    ${frame('trivia', 'TRIVIA')}
    <div class="tv-root">
      <div class="tv-top">
        <div class="tv-num" data-num></div>
        <div data-pips style="display:flex;align-items:center"></div>
        <div class="tv-cats">${CATEGORIES.map((c) => `<button class="tv-cat" data-cat="${c.id}">${c.label}</button>`).join('')}</div>
      </div>
      <div class="tv-mid">
        <div class="tv-sum" data-summary style="display:none"></div>
        <div class="tv-q" data-q></div>
      </div>
      <div class="tv-opts" data-opts></div>
      <div class="tv-foot">
        <div class="tv-fb" data-feedback></div>
        <button data-next class="tv-next">NEXT</button>
      </div>
    </div>
  </div>`;
  root = el.querySelector('.tv-root');
  root.addEventListener('click', onClick);
  render();
  clockTimer = setInterval(() => tickFrame(el), 30 * 1000);
}

export function unmount() {
  clearInterval(clockTimer);
  root?.removeEventListener('click', onClick);
  root = null;
}
