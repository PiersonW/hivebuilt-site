// Screens, buttons, and the loop that ties everything together.
import { S, save, addKid, dropKid, today, progress } from './save.js?v=416cbde'; import { LEVELS, WORLDS, level, parts, spoken, isOpen as openTo, worldDone } from './math.js?v=416cbde'; import * as A from './art.js?v=416cbde'; import { Game } from './game.js?v=416cbde'; import { Lesson } from './help.js?v=416cbde'; import * as snd from './audio.js?v=416cbde';
// The real-looking view needs the graphics card. Without one (or with ?flat) the game draws itself flat, the old way.
let world = null, ready = false; const flat = new URLSearchParams(location.search).has('flat');
const $ = (q, e = document) => e.querySelector(q), $$ = (q, e = document) => [...e.querySelectorAll(q)], dev = new URLSearchParams(location.search).has('dev');
const cv = $('#c'), c = cv.getContext('2d'), ui = $('#ui'), esc = (s) => String(s).replace(/[&<>"]/g, (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[x]));
let kid = null, screen = '', drawn = null, lesson = null, back = null, t = 0, look = LEVELS[0], hints = 0;

const svg = (d, v = '0 0 24 24') => `<svg viewBox="${v}" aria-hidden="true">${d}</svg>`;
const STAR = svg('<path d="M12 1.8l3.1 6.6 7.1.9-5.2 5 1.3 7.2L12 18l-6.3 3.5L7 14.3l-5.2-5 7.1-.9z"/>'), BOLT = svg('<path d="M14.5 1L4 13.5h6L8.500 23 20 9.800h-6.500z"/>'), LOCK = svg('<path d="M6 10V7.500a6 6 0 0112 0V10h1a1.500 1.500 0 011.500 1.500v9A1.500 1.500 0 0119 22H5a1.500 1.500 0 01-1.500-1.500v-9A1.500 1.500 0 015 10zm3 0h6V7.500a3 3 0 00-6 0z"/>');
const SUN = svg('<g fill="#ffd84d"><circle cx="32" cy="32" r="15"/><g stroke="#ffd84d" stroke-width="5" stroke-linecap="round"><path d="M32 5v6M32 53v6M5 32h6M53 32h6M13 13l4 4M47 47l4 4M51 13l-4 4M17 47l-4 4"/></g></g>', '0 0 64 64'), MOON = svg('<path fill="#fff3cf" d="M40 6a27 27 0 1018 38A23 23 0 0140 6z"/><path fill="#ffd84d" d="M50 10l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/>', '0 0 64 64'), CLOUD = svg('<path fill="#8ea6bb" d="M16 46a12 12 0 01-1-24 17 17 0 0132-3 13.500 13.500 0 013 27z"/><path fill="#ffc93c" d="M34 38l-10 13h7l-3 11 12-15h-7l4-9z"/>', '0 0 64 64');
// Fractions are drawn stacked, everywhere a problem shows
const rich = (s) => esc(s).replace(/([\d?]+)\/(\d+)/g, '<span class="fr"><span>$1</span><span>$2</span></span>');
const picture = (p) => (p.pic === 'bar' ? `<svg class="pic bar" viewBox="-1 -1 202 52" aria-hidden="true">${Array.from({ length: p.d }, (_, i) => `<rect x="${i * 200 / p.d}" width="${200 / p.d}" height="50" fill="${i < p.n ? '#f2653f' : '#fff'}" stroke="#17324a" stroke-width="3"/>`).join('')}</svg>`
  : `<svg class="pic grid" viewBox="0 0 101 101" aria-hidden="true"><rect width="101" height="101" fill="#17324a"/>${Array.from({ length: 100 }, (_, i) => `<rect x="${Math.floor(i / 10) * 10 + 1 + (i >= 50 ? .6 : 0)}" y="${i % 10 * 10 + 1 + (i % 10 >= 5 ? .6 : 0)}" width="8.6" height="8.6" fill="${i < p.k ? '#f2653f' : '#fff'}"/>`).join('')}</svg>`);
const signHtml = (p, solved) => { const [a, q, b] = parts(p, solved); return p.ask ? (solved ? `<b>${rich(q)}</b> <span>is the biggest</span>` : `<span>${p.ask}</span>`) : `${p.pic ? picture(p) : `<span>${rich(a)}</span>`} <b>${rich(q)}</b>${b ? ` <span>${b}</span>` : ''}`; };
// The nine secret pictures
const PICS = [['Sun', '<circle cx="24" cy="24" r="11" fill="#ffb92e"/><path stroke="#ffb92e" stroke-width="4" stroke-linecap="round" d="M24 4v4M24 40v4M4 24h4M40 24h4M10 10l3 3M35 35l3 3M38 10l-3 3M13 35l-3 3"/>'], ['Heart', '<path fill="#ee4f5f" d="M24 42C6 29 4 20 7 13c4-8 13-7 17 1 4-8 13-9 17-1 3 7 1 16-17 29z"/>'], ['Fish', '<path fill="#2f9fd0" d="M4 24c8-14 22-14 30-3l10-8v22l-10-8c-8 11-22 11-30-3z"/><circle cx="14" cy="22" r="2.500" fill="#fff"/>'], ['Tree', '<path fill="#8a5a3a" d="M21 32h6v12h-6z"/><circle cx="24" cy="18" r="14" fill="#4fae5a"/>'], ['House', '<path fill="#ffd9a0" d="M10 22h28v20H10z"/><path fill="#d9503f" d="M4 24L24 6l20 18z"/><path fill="#7a4a2f" d="M20 30h8v12h-8z"/>'], ['Boat', '<path fill="#7a4a2f" d="M6 32h36l-6 10H12z"/><path fill="#f2653f" d="M23 5v24H8z"/><path fill="#ffb92e" d="M27 10v19h12z"/>'], ['Key', '<path fill="none" stroke="#c98a12" stroke-width="6" stroke-linecap="round" d="M22 26L40 8M34 14l6 6"/><circle cx="16" cy="32" r="8" fill="none" stroke="#c98a12" stroke-width="6"/>'], ['Flower', '<g fill="#b06be0"><circle cx="24" cy="12" r="8"/><circle cx="35" cy="21" r="8"/><circle cx="31" cy="34" r="8"/><circle cx="17" cy="34" r="8"/><circle cx="13" cy="21" r="8"/></g><circle cx="24" cy="24" r="7" fill="#ffd84d"/>'], ['Apple', '<path fill="#5cb04a" d="M25 12c1-7 6-9 11-8-1 6-5 9-11 8z"/><path fill="#e2433f" d="M24 14c8-5 18 0 17 11-1 10-8 20-17 16-9 4-16-6-17-16C6 14 16 9 24 14z"/>']];
const pics = () => `<div class="pics">${PICS.map(([n, d], i) => `<button data-pic="${i}" aria-label="${n}">${svg(d, '0 0 48 48')}</button>`).join('')}</div>`;
const stars = (n) => `<span class="stars" aria-label="${n} of 3 stars">${[0, 1, 2].map((i) => `<i class="${i < n ? 'on' : ''}">${STAR}</i>`).join('')}</span>`;
const face = (id, n = 110) => `<canvas class="face" data-head="${id}" width="${n * 2}" height="${n * 2}"></canvas>`;
const bolts = () => `<span class="bolts">${BOLT}<b>${kid.bolts}</b></span>`;
const name = (k) => esc(k.name || A.PILOTS.find((p) => p[0] === k.pilot)[1]);

function show(id, html, wire = {}) {
  screen = id; document.body.dataset.screen = id; ui.className = id; ui.innerHTML = html; ui.scrollTop = 0; ui.hidden = !html;
  // 3D portraits take a moment the first time, so they come in one per frame
  const jobs = [], hulls = [];
  for (const f of $$('[data-head]', ui)) { const q = f.getContext('2d'), w = f.width, id = f.dataset.head; if (world) jobs.push([id, () => q.drawImage(world.face(id), 0, 0, w, w)]); else A.head(q, id, w / 2, w * .6, w / 150); }
  for (const f of $$('[data-hull]', ui)) { const q = f.getContext('2d'), w = f.width, h = f.height, n = +f.dataset.hull; if (world) hulls.push([world.hullKey(kid, n), () => q.drawImage(world.hull(kid, n), 0, 40, 256, 170, 0, 0, w, h)]); else A.ship(q, w * .5, h * .62, w / 290, { pilot: kid.pilot, gear: { ...kid.gear, ship: n, wings: 0, blaster: 0 } }, 1); }
  const now = drawn = {}, later = [...hulls, ...jobs].filter(([id, f]) => (world.faces?.[id] ? f() : true)), next = () => { if (now !== drawn || !later.length) return; later.shift()[1](); requestAnimationFrame(next); }; if (later.length) next();
  ui.onclick = (e) => { const b = e.target.closest('button'); if (!b || b.disabled) return; snd.wake(); snd.play('tap'); for (const [k, f] of Object.entries(wire)) { const d = b.dataset[k]; if (d !== undefined) { f(d, b); return; } } };
  if (pad.on) $('button:not(:disabled)', ui)?.focus();
}
const sounds = () => `<button class="plain" data-sound>Sound ${S.sound ? 'on' : 'off'}</button><button class="plain" data-music>Music ${S.music ? 'on' : 'off'}</button>`;
const soundWires = (again) => ({ sound: () => { S.sound ^= 1; save(); snd.levels(); again(); }, music: () => { S.music ^= 1; save(); snd.levels(); again(); } });

/* ---------- who is flying ---------- */
function who() {
  kid = null; look = LEVELS[0]; game.phase = 'off'; snd.setCombo(0);
  show('who', `<header><h1>Sum Storm</h1><p>Blast the right answer. Clear the sky.</p></header>
    <h2>${S.kids.length ? 'Who’s flying?' : 'Every pilot gets their own ship'}</h2>
    <ul class="crew">${S.kids.map((k, i) => `<li><button data-kid="${i}">${face(k.pilot)}<b>${name(k)}</b></button></li>`).join('')}<li><button data-new class="new"><span class="plus">+</span><b>New pilot</b></button></li></ul>
    <footer>${sounds()}${S.kids.length ? '<button class="plain" data-grown>Grown-ups</button>' : ''}</footer>`,
  { kid: (i) => { const k = S.kids[i]; if (k.pin) askPin(k); else enter(k); }, new: () => make(), grown: () => gate(grown), ...soundWires(who) });
}
const enter = (k) => { kid = k; S.last = k.id; save(); map(); };
function make(o = { pilot: null, name: '' }) {
  show('make', `<section class="sheet"><h2>Pick your pilot</h2><div class="pilots">${A.PILOTS.filter((p) => !p[2]).map(([id, n]) => `<button data-pilot="${id}" aria-pressed="${o.pilot === id}">${face(id, 80)}<b>${n}</b></button>`).join('')}</div>
    <p class="hint">There are more pilots to earn in the ship shop.</p>
    <label>Your name <input maxlength="12" autocomplete="off" spellcheck="false" value="${esc(o.name)}" placeholder="You can leave this blank"></label><div class="row"><button class="go" data-ok ${o.pilot ? '' : 'disabled'}>Next</button><button data-back>Back</button></div></section>`,
  { pilot: (id, b) => { o.pilot = id; $$('[data-pilot]', ui).forEach((x) => x.setAttribute('aria-pressed', x === b)); $('[data-ok]', ui).disabled = false; }, ok: () => { o.name = $('input', ui).value.trim(); setPin(o); }, back: who });
}
const dots = (n) => `<div class="dots" aria-label="${n} of 3 picked">${[0, 1, 2].map((i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</div>`;
function setPin(o) {
  const got = []; show('pin', `<section class="sheet"><h2>Pick 3 secret pictures</h2><p>They keep other people out of your game. Remember the order!</p>${dots(0)}${pics()}<div class="row"><button data-skip>No secret, just play</button></div></section>`,
  { pic: (i) => { got.push(+i); $('.dots', ui).outerHTML = dots(got.length); if (got.length === 3) show('pin', `<section class="sheet"><h2>Your secret pictures</h2><div class="mine">${got.map((g) => svg(PICS[g][1], '0 0 48 48')).join('')}</div><p>Say them out loud: ${got.map((g) => PICS[g][0].toLowerCase()).join(', ')}.</p><div class="row"><button class="go" data-ok>Got it</button><button data-redo>Pick again</button></div></section>`, { ok: () => enter(addKid({ ...o, pin: got })), redo: () => setPin(o) }); }, skip: () => enter(addKid(o)) });
}
function askPin(k) {
  let got = []; show('pin', `<section class="sheet">${face(k.pilot, 90)}<h2>Hi, ${name(k)}!</h2><p id="note" role="status">Tap your 3 secret pictures.</p>${dots(0)}${pics()}<div class="row"><button data-back>Back</button><button class="plain" data-forgot>I forgot</button></div></section>`,
  { pic: (i) => { got.push(+i); $('.dots', ui).outerHTML = dots(got.length); if (got.length === 3) { if (got.every((g, j) => g === k.pin[j])) enter(k); else { got = []; $('#note').textContent = 'Not quite. Try again!'; $('.dots', ui).outerHTML = dots(0); $('.sheet', ui).classList.remove('no'); void ui.offsetWidth; $('.sheet', ui).classList.add('no'); } } }, back: who, forgot: () => gate(grown) });
}

/* ---------- the map ---------- */
const isOpen = (l) => openTo(kid, l), worldOf = (id) => WORLDS.find((w) => w.id === id);
const SPEEDS = ['Wait for me', 'Slow', 'Medium', 'Fast'];
function map(tab) {
  const w = worldOf(typeof tab === 'string' ? tab : kid.world) || WORLDS[0], mine = LEVELS.filter((l) => l.world === w), up = mine.find((l) => isOpen(l) && !kid.levels[l.id]), shut = !isOpen(mine[0]), prize = w.night ? MOON : SUN;
  kid.world = w.id; save(); game.phase = 'off'; snd.setCombo(0); look = up || mine[0];
  show('map', `<header>${face(kid.pilot, 60)}<b>${name(kid)}</b>${bolts()}<span class="gap"></span><button data-hangar>Ship shop</button><button data-who>Switch pilot</button></header>
    <nav class="tabs" aria-label="Subjects">${WORLDS.map((x) => { const n = x.levels.filter((l) => kid.levels[l.id]).length, ok = isOpen(LEVELS.find((l) => l.world === x)); return `<button data-tab="${x.id}" aria-pressed="${x === w}"><b>${x.name}</b><small>${ok ? `${n} of ${x.levels.length}` : `<i>${LOCK}</i>Locked`}</small></button>`; }).join('')}</nav>
    <div class="worlds"><section class="${w.id}"><h2>${w.name}</h2>${shut ? `<p>Finish every ${worldOf(w.after).name.toLowerCase()} level to open this one.</p>` : mine.some((l) => l.all) ? '<p>Get all 12 right to pass a level and open the next one.</p>' : ''}<ol>${mine.map((l) => { const g = kid.levels[l.id], ok = isOpen(l); return `<li><button data-level="${l.id}" ${ok ? '' : 'disabled'} class="${g ? 'done' : ''} ${l === up ? 'next' : ''}"><span class="pic">${g ? prize : CLOUD}${ok ? '' : `<em>${LOCK}</em>`}</span><b>${l.name}</b>${g ? stars(g.stars) : `<small>${ok ? 'Stormy' : 'Locked'}</small>`}</button></li>`; }).join('')}</ol></section></div>
    <footer><fieldset class="seg"><legend>How fast should the clouds come?</legend>${SPEEDS.map((n, i) => `<button data-speed="${i}" aria-pressed="${kid.speed === i}">${n}</button>`).join('')}</fieldset>${snd.canTalk() ? `<button data-read aria-pressed="${!!kid.read}">Read problems out loud: ${kid.read ? 'on' : 'off'}</button>` : ''}</footer>`,
  { level: (id) => begin(level(id)), tab: (id) => { map(id); $(`[data-tab="${id}"]`, ui).focus({ preventScroll: true }); }, hangar, who, speed: (i, b) => { kid.speed = +i; save(); $$('[data-speed]', ui).forEach((x) => x.setAttribute('aria-pressed', x === b)); }, read: (_, b) => { kid.read ^= 1; save(); b.setAttribute('aria-pressed', !!kid.read); b.textContent = `Read problems out loud: ${kid.read ? 'on' : 'off'}`; if (kid.read) snd.say('Okay! I will read them to you.'); } });
}
// Before a table test, the kid can look the whole table over
const begin = (l) => (l.all ? study(l) : fly(l));
function study(l) {
  show('study', `<section class="sheet"><h2>${l.op === '×' ? `The ${l.name}` : `Dividing by ${l.name.slice(2)}`}</h2><p>Look it over as long as you like. Then get all 12 right to pass.</p><ul>${l.pool.map((p) => `<li><span>${p.before}</span> <b>${p.ans}</b></li>`).join('')}</ul><div class="row"><button class="go" data-fly>I’m ready</button><button data-map>Back</button></div></section>`, { fly: () => fly(l), map: () => map() }); $('.go', ui).focus({ preventScroll: true });
}
function hangar() {
  const has = (g, i) => !A.GEAR[g].cost[i] || kid.own[g + i], got = (p) => !p[2] || kid.own[`pilot-${p[0]}`], tag = (on, own, cost, now) => `<small>${on ? now : own ? 'Yours' : `${BOLT}${cost}`}</small>`;
  const pilots = `<h3>Pilots</h3><div class="shelf pilot">${A.PILOTS.map((p) => { const on = kid.pilot === p[0], own = got(p); return `<button data-crew="${p[0]}" aria-pressed="${on}" ${!own && kid.bolts < p[2] ? 'disabled' : ''}>${face(p[0], 64)}<b>${p[1]}</b>${tag(on, own, p[2], 'Flying')}</button>`; }).join('')}</div>`;
  const again = (q) => { const y = ui.scrollTop, z = $('.sheet', ui).scrollTop; save(); hangar(); ui.scrollTop = y; $('.sheet', ui).scrollTop = z; $(q, ui).focus({ preventScroll: true }); };
  show('hangar', `<section class="stage"><canvas id="ship"></canvas></section><section class="sheet"><header><h2>Ship shop</h2>${bolts()}</header>${Object.entries(A.GEAR).map(([g, d]) => `${g === 'blaster' ? pilots : ''}<h3>${d.name}</h3><div class="shelf ${g}">${d.items.map((n, i) => { const on = kid.gear[g] === i, own = has(g, i), poor = !own && kid.bolts < d.cost[i]; return `<button data-buy="${g},${i}" aria-pressed="${on}" ${poor ? 'disabled' : ''}>${g === 'paint' ? `<i style="background:${A.PAINT[i][0]}"></i>` : g === 'ship' ? `<canvas class="hull" data-hull="${i}" width="256" height="170"></canvas>` : ''}<b>${n}</b>${tag(on, own, d.cost[i], g === 'ship' ? 'Flying' : 'On your ship')}</button>`; }).join('')}</div>`).join('')}<div class="row"><button class="go" data-map>Back to the map</button></div></section>`,
  { buy: (v) => { const [g, i] = v.split(','), n = +i; if (!has(g, n)) { kid.bolts -= A.GEAR[g].cost[n]; kid.own[g + n] = 1; snd.play('buy'); } kid.gear[g] = n; again(`[data-buy="${v}"]`); }, crew: (id) => { const p = A.PILOTS.find((x) => x[0] === id); if (!got(p)) { kid.bolts -= p[2]; kid.own[`pilot-${id}`] = 1; snd.play('buy'); } kid.pilot = id; again(`[data-crew="${id}"]`); }, map: () => map() });
}

/* ---------- playing ---------- */
const sign = $('#sign'), banner = $('#banner'), hud = $('#hud');
const game = new Game({
  hud: (g) => { $('#way i').style.width = `${g.done / g.lv.need * 100}%`; $('#way').setAttribute('aria-label', `${g.done} of ${g.lv.need} solved`); $('#count').textContent = `${g.done} of ${g.lv.need}`; $('#gold b').textContent = g.kid.bolts; $('#combo').textContent = g.combo > 1 ? `${g.combo} in a row` : ''; $('#combo').style.setProperty('--k', Math.min(g.combo / 10, 1)); },
  sign: (p, solved, oops) => { sign.hidden = !p; if (!p) return; sign.className = `${solved ? (oops ? 'oops' : 'yes') : ''} ${p.pic ? 'has-pic' : ''} ${p.ask || p.before.length > 12 ? 'long' : ''}`; sign.innerHTML = signHtml(p, solved); sign.setAttribute('aria-label', spoken(p, solved)); if (oops && kid.read) snd.say(spoken(p, true)); },
  boom: (x, y, r, n) => { if (world && !matchMedia('(prefers-reduced-motion: reduce)').matches) for (let i = 0; i < 3 + Math.min(n, 6); i++) { const a = Math.random() * 6.28, d = r * (1.6 + Math.random() * 1.6); world.zap(x, y, x + Math.cos(a) * d, y + Math.sin(a) * d, 2.2, .26); } }, asked: (p) => { if (kid.read) snd.say(spoken(p)); }, banner: (s, d) => { banner.textContent = s; banner.style.setProperty('--d', `${d}s`); banner.classList.remove('run'); void banner.offsetWidth; banner.classList.add('run'); },
  missed: (row) => { hints += 1; if (row >= 2 || hints === 2) $('#helpb').classList.add('nudge'); }, saved: save, won,
});
function fly(lv) { hints = 0; today(kid).plays++; save(); $('#helpb').classList.remove('nudge'); show('play', ''); game.size(innerWidth, innerHeight); game.start(lv, kid); cv.focus(); }
function won(r) {
  const i = LEVELS.indexOf(r.lv), nx = LEVELS[i + 1]?.world === r.lv.world && isOpen(LEVELS[i + 1]) ? LEVELS[i + 1] : null, end = r.lv.boss, opened = WORLDS.find((w) => w.after === r.lv.world.id && r.first && worldDone(kid, w.after));
  show('won', `<section class="sheet"><h2>${end ? 'You beat the big storm!' : 'Storm cleared!'}</h2>${stars(r.stars).replace('stars', 'stars big')}<p>${r.misses ? `${r.lv.all ? 'You know all 12' : `${r.lv.need} solved`}. ${r.misses === 1 ? 'One tricky one' : `${r.misses} tricky ones`} came back, and you got ${r.misses === 1 ? 'it' : 'them'}.` : 'Every single one right the first time.'}</p><p class="earn">${BOLT}<b>${r.earned}</b> bolts for your ship</p>${opened ? `<p class="opened">${opened.name} is open now!</p>` : ''}<div class="row">${nx ? '<button class="go" data-next>Next level</button>' : '<button class="go" data-map>Back to the map</button>'}<button data-shop>Ship shop</button><button data-again>Play again</button>${nx ? '<button data-map>Map</button>' : ''}</div></section>`,
  { next: () => begin(nx), again: () => fly(r.lv), map: () => map(opened?.id), shop: hangar }); $('.go', ui).focus({ preventScroll: true });
}
function pause() {
  if (screen !== 'play') return; snd.hush(true); snd.quiet(); const go = () => { snd.hush(false); show('play', ''); cv.focus(); };
  show('pause', `<section class="sheet"><h2>Paused</h2><div class="col"><button class="go" data-go>Keep flying</button><button data-map>Leave this level</button></div><p class="keys">Tap or click a cloud to blast it. Keys: up and down arrows to aim, Space to blast, H for Help.</p><footer>${sounds()}</footer></section>`, { go, map: () => { snd.hush(false); save(); map(); }, ...soundWires(() => { show('play', ''); pause(); }) });
}
function help() {
  if (screen !== 'play' || !game.prob || !['ask', 'reveal'].includes(game.phase)) return; $('#helpb').classList.remove('nudge'); hints = -99; today(kid).help++; save(); snd.hush(true); const p = game.prob;
  show('help', `<section class="sheet"><h2>${signHtml(p, false)}</h2><canvas id="lesson"></canvas><p id="cap" role="status"></p><div class="row"><button class="go" data-next>Next</button><button data-say>Say it again</button><button data-done>Back to the game</button></div></section>`,
  { next: () => { if (lesson.last) done(); else { lesson.next(); cap(); } }, say: () => snd.say(lesson.text), done: () => done() });
  const cap = () => { $('#cap').innerHTML = rich(lesson.text); $('[data-next]', ui).textContent = lesson.last ? 'Now I get it!' : 'Next'; $('[data-done]', ui).hidden = lesson.last; snd.say(lesson.text); };
  const done = () => { lesson = null; snd.quiet(); snd.hush(false); game.rested(); show('play', ''); cv.focus(); }; lesson = new Lesson($('#lesson'), p); cap();
}

/* ---------- grown-ups ---------- */
function gate(then) { const a = 6 + Math.floor(Math.random() * 4), b = 12 + Math.floor(Math.random() * 8); show('gate', `<section class="sheet"><h2>For grown-ups</h2><p id="note" role="status">What is ${a} × ${b}?</p><form><input inputmode="numeric" autocomplete="off" aria-label="Answer"><div class="row"><button class="go" data-ok type="submit">Open</button><button type="button" data-back>Back</button></div></form></section>`, { back: who }); $('form', ui).onsubmit = (e) => { e.preventDefault(); if (+$('input', ui).value === a * b) then(); else { $('#note').textContent = `Not quite. What is ${a} × ${b}?`; $('input', ui).value = ''; } }; $('input', ui).focus(); }
function grown() {
  show('grown', `<section class="sheet"><h2>How it’s going</h2><p>Saved on this device only. Clearing the browser’s data erases it.</p>${S.kids.map((k, i) => { const d = Object.entries(k.days).sort(), sum = (f) => d.reduce((x, [, v]) => x + v[f], 0), n = sum('n'), p = progress(k), f = (v) => v.toFixed(1); return `<article>${face(k.pilot, 60)}<h3>${name(k)}</h3><table><tr><th>Days played</th><td>${d.length}${d.length ? ` (last ${new Date(`${d.at(-1)[0]}T12:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })})` : ''}</td></tr><tr><th>Right on the first try</th><td>${n ? `${sum('right')} of ${n}` : 'Nothing yet'}</td></tr><tr><th>Time on the same problems</th><td>${p.facts ? `${f(p.first)} seconds at first, ${f(p.now)} now (${p.facts} problem${p.facts === 1 ? '' : 's'})` : 'Shows after a problem is solved 4 times'}</td></tr><tr><th>Help opened</th><td>${sum('help')}</td></tr><tr><th>Still tricky</th><td>${p.hard.length ? esc(p.hard.join(', ')) : 'Nothing right now'}</td></tr></table><div class="row"><button data-open="${i}" aria-pressed="${!!k.open}">All levels open: ${k.open ? 'yes' : 'no'}</button>${k.pin ? `<button data-unpin="${i}">Remove secret pictures</button>` : ''}<button data-drop="${i}">Delete pilot</button></div></article>`; }).join('')}<div class="row"><button class="go" data-back>Done</button></div></section>`,
  { back: who, open: (i) => { S.kids[i].open = !S.kids[i].open; save(); grown(); }, unpin: (i) => { S.kids[i].pin = null; save(); grown(); }, drop: (i, b) => { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Delete everything? Tap again'; b.classList.add('bad'); } else { dropKid(S.kids[i]); if (S.kids.length) grown(); else who(); } } });
}

/* ---------- controls ---------- */
const held = {}, pad = { on: false, was: {} };
addEventListener('keydown', (e) => { if (e.target.tagName === 'INPUT' || e.metaKey || e.ctrlKey || e.altKey) return; snd.wake(); if (screen === 'play') { if (/^(Arrow|Space|Enter)/.test(e.code)) { if (e.target.closest?.('button') && /^(Space|Enter)/.test(e.code)) return; e.preventDefault(); } held[e.code] = 1; if (e.repeat) return; if (e.code === 'ArrowUp' || e.code === 'KeyW') game.steer(-1); if (e.code === 'ArrowDown' || e.code === 'KeyS') game.steer(1); if (e.code === 'Space' || e.code === 'Enter') game.fire(); if (e.code === 'KeyH') help(); if (e.code === 'Escape' || e.code === 'KeyP') pause(); } else if (e.code === 'Escape' && screen === 'pause') $('[data-go]', ui).click(); else if (/^Arrow/.test(e.code)) { e.preventDefault(); nav({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.code]); } });
addEventListener('keyup', (e) => { held[e.code] = 0; }); addEventListener('blur', () => { for (const k in held) held[k] = 0; });
cv.addEventListener('pointermove', (e) => { if (screen === 'play') game.point(e.clientY); }); cv.addEventListener('pointerdown', (e) => { snd.wake(); if (screen === 'play') { cv.focus(); game.tap(e.clientX, e.clientY); } });
$('#helpb').onclick = () => { snd.wake(); help(); }; $('#pauseb').onclick = () => { snd.wake(); pause(); };
document.addEventListener('visibilitychange', () => { if (document.hidden) { save(); if (!dev) pause(); } });
// Arrow keys and the controller move between buttons by where they are on the screen
function nav([dx, dy]) { const all = $$('button:not(:disabled), input', ui).filter((b) => b.offsetParent), at = document.activeElement; if (!all.includes(at)) { all[0]?.focus(); return; } const m = (b) => { const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, [x, y] = m(at); let best = null, sc = Infinity; for (const b of all) { if (b === at) continue; const [u, v] = m(b), f = (u - x) * dx + (v - y) * dy, s = Math.abs((u - x) * dy) + Math.abs((v - y) * dx); if (f > 6 && f + s * 2.2 < sc) { sc = f + s * 2.2; best = b; } } best?.focus(); }
function padRead() { const g = [...(navigator.getGamepads?.() || [])].find((p) => p?.connected && p.mapping === 'standard'); if (!g) return 0; const y = g.axes[1], x = g.axes[0], b = (i) => g.buttons[i]?.pressed, now = { up: b(12) || y < -.55, down: b(13) || y > .55, left: b(14) || x < -.55, right: b(15) || x > .55, a: b(0) || g.buttons[7]?.value > .4, help: b(3), menu: b(9), back: b(1) }, hit = (k) => now[k] && !pad.was[k]; if (Object.values(now).some(Boolean)) pad.on = true; if (screen === 'play') { if (hit('up')) game.steer(-1); if (hit('down')) game.steer(1); if (hit('a')) game.fire(); if (hit('help')) help(); if (hit('menu')) pause(); } else { if (hit('up')) nav([0, -1]); if (hit('down')) nav([0, 1]); if (hit('left')) nav([-1, 0]); if (hit('right')) nav([1, 0]); if (hit('a')) document.activeElement?.click?.(); if (hit('back')) $('[data-back],[data-map],[data-go],[data-done]', ui)?.click(); } pad.was = now; return now.up ? -1 : now.down ? 1 : 0; }

/* ---------- the loop ---------- */
function fit() { const d = Math.min(2, devicePixelRatio || 1), w = Math.round(innerWidth * d), h = Math.round(innerHeight * d); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; game.size(innerWidth, innerHeight); } c.setTransform(d, 0, 0, d, 0, 0); }
function frame(dt) {
  fit(); t += dt; const p = padRead(), hold = p || (held.ArrowDown || held.KeyS ? 1 : 0) - (held.ArrowUp || held.KeyW ? 1 : 0), W = innerWidth, H = innerHeight;
  if (!ready) return; world?.size(W, H); if (screen === 'play') game.step(dt, hold);
  if (['play', 'pause', 'help', 'won'].includes(screen) && game.phase !== 'off') { game.draw(c, world, screen === 'pause' || screen === 'help' ? 0 : dt); if (screen === 'won') { game.fx.step(dt); game.t += dt; game.scroll += dt * 90; } }
  else if (world) menuSky(dt, W, H);
  else { A.sky(c, W, H, t, look, look.world.night ? .95 : 1, { scroll: t * 60 }); if (screen === 'who' && W > 700) { const k = S.kids.find((x) => x.id === S.last) || { pilot: 'fox', gear: { wings: 0, blaster: 0, trail: 0, paint: 0 } }; A.ship(c, W * .5 + Math.sin(t * .4) * W * .3, H * .13 + Math.sin(t * 1.3) * 12, Math.min(1, H / 1000) * .8, k, t, { rot: Math.sin(t * 1.3 + 1.4) * .06 }); } }
  if (lesson && $('#lesson')) lesson.step(dt);
  const sh = $('#ship'); if (sh && !world && screen === 'hangar') { const d = Math.min(2, devicePixelRatio || 1), w = sh.clientWidth, h = sh.clientHeight; if (sh.width !== Math.round(w * d) || sh.height !== Math.round(h * d)) { sh.width = Math.round(w * d); sh.height = Math.round(h * d); } const q = sh.getContext('2d'); q.setTransform(d, 0, 0, d, 0, 0); q.clearRect(0, 0, w, h); A.ship(q, w * .5, h * .58 + Math.sin(t * 1.6) * 6, Math.min(w / 270, h / 200), kid, t, { rot: Math.sin(t * 1.1) * .04 }); }
}
const STOCK = { pilot: 'fox', gear: { ship: 0, wings: 0, blaster: 0, trail: 0, paint: 0 } };
function menuSky(dt, W, H) {
  c.clearRect(0, 0, W, H); world.frame(dt, { scroll: t * 60, clear: 1, lv: look, calm: true });
  if (screen === 'who') { const k = S.kids.find((x) => x.id === S.last) || STOCK, s = Math.min(1.25, H / 760, W / 620); world.fly(W * .5 + Math.sin(t * .4) * W * .26, H * .13 + Math.sin(t * 1.3) * 10, s * .85, k, dt, { rot: Math.sin(t * 1.3 + 1.4) * .05 }); }
  const sh = $('#ship'); if (sh && screen === 'hangar') { const b = sh.getBoundingClientRect(); const long = kid.gear.ship > 3; world.fly(b.left + b.width * (long ? .56 : .5), b.top + b.height * .5 + Math.sin(t * 1.6) * 5, Math.min(b.width / (long ? 310 : 260), b.height / 170), kid, dt, { yaw: -.3 + Math.sin(t * .45) * .55, roll: Math.sin(t * .6) * .16 }); }
  world.render();
}
let was = performance.now(); function loop(now) { const dt = Math.min(.05, (now - was) / 1000); world?.pace((now - last) / 1000); last = now; was = now; frame(dt); requestAnimationFrame(loop); }
let last = was;
(async () => { if (!flat) try { world = await (await import('./world.js?v=416cbde')).World.make($('#gl')); } catch (e) { console.warn('Drawing flat:', e); world = null; } if (!world) $('#gl').remove(); ready = true; document.body.classList.remove('loading'); who(); requestAnimationFrame(loop); })();
if (dev) window.dev = { S, game, frame, fly: (id) => fly(level(id)), kid: () => kid, LEVELS, Lesson, help, study: (id) => study(level(id)), pause, map, hangar, run: (s) => { for (let i = 0; i < s * 60; i++) frame(1 / 60); }, get world() { return world; }, get screen() { return screen; }, get lesson() { return lesson; } };
