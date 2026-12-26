// Daily challenges: three new jobs every day (an easy one, a medium one and a hard one), the same for everyone
// on that date. Each one earns stars (⭐ 1 / 2 / 3, and 3 more for doing all three), and stars unlock special
// paint at the paint shop. They swap out at midnight (local time), which gives players a reason to come back
// tomorrow. Saved in this browser.
//
// Progress comes in as events from main.js and the game modules (hooks.event): 'robber' when you catch a
// getaway car, 'vehicle' with the kind of vehicle you got into, 'dist' with metres driven, and so on.

const KEY = 'carworld:daily';
export const STARS = { easy: 1, medium: 2, hard: 3 };
export const ALL_BONUS = 3;
// special paint, unlocked by stars (main.js adds these to the paint shop)
export const STAR_PAINTS = [
  { stars: 4, hex: 0xd4af37, name: 'Gold' },
  { stars: 10, hex: 0xc0c7cf, name: 'Chrome' },
  { stars: 18, hex: 0x39ff14, name: 'Neon Green' },
  { stars: 28, hex: 0xff2bd6, name: 'Hot Pink' },
  { stars: 40, hex: 0x00e5ff, name: 'Electric Blue' },
];

// ev: the event that counts; n: how many; set: count different ones (the event's value is which); unit: a distance
const POOL = {
  easy: [
    { id: 'e_kinds', ev: 'vehicle', n: 3, set: true, text: 'Drive 3 different kinds of vehicles' },
    { id: 'e_wash', ev: 'wash', n: 1, text: 'Drive through the car wash' },
    { id: 'e_paint', ev: 'paint', n: 1, text: 'Paint a car at the paint shop' },
    { id: 'e_heli', ev: 'heli', n: 1, text: 'Get in a helicopter' },
    { id: 'e_plane', ev: 'plane', n: 1, text: 'Get in a plane at the airport' },
    { id: 'e_lap', ev: 'lap', n: 1, text: 'Drive a timed lap at the Speedway' },
    { id: 'e_crush', ev: 'crush', n: 1, text: 'Crush a car in the junkyard crusher' },
    { id: 'e_dist', ev: 'dist', n: 3000, unit: 'km', text: 'Drive 3 km' },
  ],
  medium: [
    { id: 'm_robber', ev: 'robber', n: 1, text: 'Catch a getaway car (police car, siren on)' },
    { id: 'm_fire', ev: 'fire', n: 1, text: 'Put out a house fire with a fire truck' },
    { id: 'm_race', ev: 'race_finish', n: 1, text: 'Finish a 3-lap race at the Speedway' },
    { id: 'm_drag', ev: 'drag_win', n: 1, text: 'Win a drag race' },
    { id: 'm_air', ev: 'air', n: 3, text: 'Get big air 3 times in the Monster Arena' },
    { id: 'm_pallet', ev: 'pallet', n: 2, text: 'Deliver 2 pallets with a forklift' },
    { id: 'm_mcrush', ev: 'mcrush', n: 3, text: 'Crush 3 junk cars with a monster truck' },
    { id: 'm_kinds', ev: 'vehicle', n: 6, set: true, text: 'Drive 6 different kinds of vehicles' },
  ],
  hard: [
    { id: 'h_race', ev: 'race_win', n: 1, text: 'Win a 3-lap race at the Speedway' },
    { id: 'h_derby', ev: 'derby_win', n: 1, text: 'Win a demolition derby' },
    { id: 'h_robbers', ev: 'robber', n: 2, text: 'Catch 2 getaway cars' },
    { id: 'h_fires', ev: 'fire', n: 2, text: 'Put out 2 house fires' },
    { id: 'h_flip', ev: 'flip', n: 1, text: 'Land a flip in the Monster Arena' },
    { id: 'h_bunker', ev: 'bunker', n: 1, text: 'Ride out a tornado in a bunker (Y calls one)' },
    { id: 'h_dist', ev: 'dist', n: 12000, unit: 'km', text: 'Drive 12 km' },
  ],
};
const TIERS = ['easy', 'medium', 'hard'];
const BY_ID = Object.fromEntries(TIERS.flatMap(t => POOL[t].map(c => [c.id, { ...c, tier: t }])));

export function dayKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function rng(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  return () => { h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
}
export function pickFor(day) {
  const r = rng('cw' + day), used = new Set(), out = [];
  for (const t of TIERS) {
    const opts = POOL[t].filter(c => !used.has(c.ev));
    const c = opts[Math.floor(r() * opts.length)];
    used.add(c.ev); out.push(c.id);
  }
  return out;
}
export function timeLeft(now = new Date()) {
  const mid = new Date(now); mid.setHours(24, 0, 0, 0);
  const m = Math.max(1, Math.ceil((mid - now) / 60000));
  return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`;
}
const valOf = (data, c) => c.set ? (data.sets[c.id] || []).length : (data.prog[c.id] || 0);
const fmtN = (c, v) => c.unit === 'km' ? `${(Math.floor(v / 100) / 10).toFixed(1)} km` : `${Math.floor(v)}`;
const stars = (n) => '⭐'.repeat(n);

export class Daily {
  constructor() {
    try { this.data = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { this.data = {}; }
    if (!this.data || typeof this.data !== 'object') this.data = {};
    this.dirty = false;
    this._roll();
    const mk = (id) => { const d = document.createElement('div'); d.id = id; d.className = 'hidden'; document.body.appendChild(d); return d; };
    this.progEl = mk('daily-prog'); this.toastEl = mk('daily-toast');
    this.progT = 0; this.toastT = 0; this.queue = [];
    setInterval(() => { if (this.dirty) this._save(); }, 2000);
  }

  _roll() {
    const day = dayKey(), D = this.data;
    // (a damaged save, or one with a challenge that no longer exists, starts the day again; the stars stay)
    if (D.day === day && (this._ok === D || (Array.isArray(D.ids) && D.ids.length && D.ids.every((id) => BY_ID[id]) && Array.isArray(D.done) && D.prog && D.sets))) { this._ok = D; return false; }
    this.data = { day, ids: pickFor(day), prog: {}, sets: {}, done: [], bonus: false, stars: +this.data.stars || 0,
      streak: this.data.streak || 0, lastAll: this.data.lastAll || null };
    this._save();
    return true;
  }
  _save() { this.dirty = false; try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch {} }

  get stars() { return this.data.stars || 0; }
  get list() { this._roll(); return this.data.ids.map(id => { const c = BY_ID[id]; return { ...c, v: Math.min(valOf(this.data, c), c.n), done: this.data.done.includes(id) }; }); }
  get doneCount() { this._roll(); return this.data.done.length; }
  get allDone() { return this.data.done.length >= this.data.ids.length; }
  get streak() {
    const y = new Date(); y.setDate(y.getDate() - 1);
    return this.data.lastAll === dayKey() || this.data.lastAll === dayKey(y) ? this.data.streak : 0;
  }
  paints() { return STAR_PAINTS.filter(p => this.stars >= p.stars); }

  event(ev, val = 1) {
    if (this._roll() && this.onChange) this.onChange();
    for (const id of this.data.ids) {
      const c = BY_ID[id];
      if (c.ev !== ev || this.data.done.includes(id)) continue;
      const before = valOf(this.data, c);
      if (c.set) { const s = this.data.sets[id] || (this.data.sets[id] = []); if (s.includes(val)) continue; s.push(val); }
      else this.data.prog[id] = before + val;
      const now = valOf(this.data, c);
      this.dirty = true;
      if (now >= c.n) this._complete(c);
      else if (!c.unit || Math.floor(now / 500) !== Math.floor(before / 500)) this._showProg(c, now);
    }
  }

  _complete(c) {
    this.data.done.push(c.id);
    const before = this.stars, got = STARS[c.tier];
    this.data.stars = before + got;
    this._toast(`📅 Daily challenge done! <b>${stars(got)}</b>`, `${c.text} · ${this.data.done.length} of 3 today`);
    if (this.allDone && !this.data.bonus) {
      this.data.bonus = true;
      const y = new Date(); y.setDate(y.getDate() - 1);
      this.data.streak = this.data.lastAll === dayKey(y) ? (this.data.streak || 0) + 1 : 1;
      this.data.lastAll = dayKey();
      this.data.stars += ALL_BONUS;
      this._toast(`🌟 All 3 done! <b>+${ALL_BONUS} bonus ⭐</b>`, `New challenges in ${timeLeft()}. Come back tomorrow!`);
    }
    for (const p of STAR_PAINTS) if (before < p.stars && this.stars >= p.stars) this._toast(`🎨 New paint unlocked: <b>${p.name}</b>`, 'Drive onto the paint shop pad at Car Care Corner');
    this._save();
    if (this.onChange) this.onChange();
  }

  _toast(title, sub) { this.queue.push({ title, sub }); }
  _showProg(c, v) {
    this.progEl.innerHTML = `📅 ${c.text}${c.n > 1 ? ` <b>${fmtN(c, Math.min(v, c.n))} / ${fmtN(c, c.n)}</b>` : ''}`;
    this.progEl.classList.remove('hidden');
    this.progT = 2.4;
  }
  remind() {
    const next = this.list.find(c => !c.done);
    if (!next) return;
    this._showProg(next, next.v);
    this.progT = 5;
  }
  update(dt) {
    if (this.progT > 0 && (this.progT -= dt) <= 0) this.progEl.classList.add('hidden');
    if (this.toastT > 0) { if ((this.toastT -= dt) <= 0) this.toastEl.classList.add('hidden'); return; }
    const t = this.queue.shift();
    if (!t) return;
    this.toastEl.innerHTML = `<div class="t">${t.title}</div><div class="s">${t.sub}</div>`;
    this.toastEl.classList.remove('hidden');
    this.toastT = 3.6;
  }

  // the challenge card (start screen and the 📅 panel)
  render(el, withPaints = false) {
    const L = this.list, st = this.streak;
    let h = `<div class="dc-head"><span>📅 Today's challenges</span><small>⭐ ${this.stars}</small></div>`;
    for (const c of L) {
      const pct = Math.round(100 * c.v / c.n);
      h += `<div class="dc-row${c.done ? ' done' : ''}"><span class="dc-tick">${c.done ? '✅' : '⬜'}</span><span class="dc-tx">${c.text}` +
        (c.done || c.n === 1 ? '' : `<span class="dc-bar"><i style="width:${pct}%"></i></span><em>${fmtN(c, c.v)} / ${fmtN(c, c.n)}</em>`) +
        `</span><span class="dc-pz">${stars(STARS[c.tier])}</span></div>`;
    }
    h += this.allDone
      ? `<div class="dc-foot all">🌟 All done! New challenges in ${timeLeft()}${st > 1 ? ` · 🔥 ${st} days in a row` : ''}</div>`
      : `<div class="dc-foot">All 3: +${ALL_BONUS} bonus ⭐ · new ones in ${timeLeft()}${st > 1 ? ` · 🔥 ${st}-day streak` : ''}</div>`;
    const next = STAR_PAINTS.find(p => this.stars < p.stars);
    h += next ? `<div class="dc-foot">Next: <b>${next.name}</b> paint at ⭐ ${next.stars}</div>` : '<div class="dc-foot">Every special paint unlocked!</div>';
    if (withPaints) h += `<div class="dc-paints">${STAR_PAINTS.map(p => `<span class="${this.stars >= p.stars ? 'on' : ''}" title="${p.name}"><i style="background:#${p.hex.toString(16).padStart(6, '0')}"></i>${this.stars >= p.stars ? p.name : '🔒 ⭐' + p.stars}</span>`).join('')}</div>`;
    if (el.innerHTML !== h) el.innerHTML = h;
  }
}
