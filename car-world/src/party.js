// Playing with friends: a party (4-letter room code, see net.js) where everyone drives the same city.
//
// Each player sends what they're doing ~12 times a second: on foot, driving vehicle #k, flying
// helicopter #k or in the wingsuit, where, which way and how fast. Everyone has the same parked vehicles
// (same list, same order), so a friend driving #k just moves our copy of #k (it's not simulated here,
// and our cars bump off it as if it were very heavy). When they park it, everyone's copy stays there.
//
// Games are run by the host (the first to join): Tag and Cops & Robbers. Players report touches
// ("I tagged X", "I caught X") and the host decides and sends the game state to everyone.
import * as THREE from 'three';
import { Net, newCode, MAX_PLAYERS } from './net.js?v=569453b';
import { Person } from './person.js?v=569453b';

export const PLAYER_COLORS = ['#e5383b', '#3a86ff', '#2ec4b6', '#ffbe0b', '#8338ec', '#fb5607', '#06d6a0', '#ff006e'];
const SEND_EVERY = 1 / 12;
const TAG_TIME = 180, COPS_TIME = 300, HEAD_START = 10, TAG_HEAD_START = 5, NO_TAG_BACK = 3;
const DERBY_TIME = 150, DERBY_COUNT = 7, STUNT_TIME = 120, STUNT_COUNT = 5;
const RACE_TIME = 600, RACE_LIGHTS = 9, AFTER_WINNER = 45, DRAG_GREEN = 7, DRAG_HEAT_MAX = 16, DRAG_PAUSE = 5;
const ord = (n) => n + (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th');

function nameSprite() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, sizeAttenuation: false, depthTest: false, transparent: true }));
  s.scale.set(0.16, 0.04, 1); s.renderOrder = 10;
  s.userData = { canvas: c, tex: t, text: '' };
  return s;
}
function drawName(s, text, bg) {
  if (s.userData.text === text + bg) return;
  s.userData.text = text + bg;
  const g = s.userData.canvas.getContext('2d');
  g.clearRect(0, 0, 256, 64);
  g.font = '800 30px system-ui, sans-serif';
  const w = Math.min(250, g.measureText(text).width + 28);
  g.fillStyle = bg; g.beginPath(); g.roundRect(128 - w / 2, 8, w, 46, 14); g.fill();
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 128, 32, 240);
  s.userData.tex.needsUpdate = true;
}

export class Party {
  /** hooks: { onGameStart(game, myRole, myIndex), onCaught(), onKicked(vehicle) , flash(text) } */
  constructor({ scene, vehicles, helis, hooks }) {
    this.scene = scene; this.vehicles = vehicles; this.helis = helis; this.hooks = hooks;
    this.net = new Net();
    this.remotes = new Map();
    this.game = null;            // the host's game state (see _hostTick)
    this.sendT = 0; this.gameSendT = 0; this.touchT = 0;
    this.moved = new Map();      // vehicles I've parked somewhere new: k -> { x, z, h }
    this.lastGid = null; this.lastSeq = 0;
    this.net.on = (ev, p) => this._on(ev, p);
    this.net.onPlayers = (list) => this._players(list);
    this.onChange = null;        // (party) => void: redraw the party panel
  }

  get active() { return !!this.net.code; }
  get code() { return this.net.code; }
  get isHost() { return this.net.isHost; }
  get id() { return this.net.id; }
  get players() { return this.net.players; }
  _order(id) { const i = this.net.players.findIndex((p) => p.id === id); return i < 0 ? 99 : i; }
  colorOf(id) { const i = this.net.players.findIndex((p) => p.id === id); return PLAYER_COLORS[(i < 0 ? 0 : i) % PLAYER_COLORS.length]; }
  nameOf(id) { return this.net.players.find((p) => p.id === id)?.name || 'Friend'; }

  async create(name, look = null) { await this.join(newCode(), name, look); }
  /** look: your plaza character's look (shared so family see you as yourself), or null. */
  async join(code, name, look = null) {
    await this.net.join(code.toUpperCase(), { name, look });
    if (this.net.players.length > MAX_PLAYERS) { await this.leave(); throw new Error('That party is full'); }
    this.onChange?.(this);
  }
  async leave() {
    if (this.net.code) this.net.send('left', { id: this.id });
    await this.net.leave();
    for (const r of [...this.remotes.values()]) this._drop(r);
    this.game = null;
    this.onChange?.(this);
  }

  // ---------------- what I send
  /** me: { m, v, h, x, y, z, hd, sp, si, a, th, ch, g, b, rpm } from main.js */
  tick(dt, me) {
    if (!this.active) return;
    this.sendT -= dt;
    if (this.sendT <= 0) { this.sendT = SEND_EVERY; this.net.send('st', { id: this.id, ...me }); }
    if (this.isHost) this._hostTick(dt);
    else if (this.game) this.game.left = Math.max(0, this.game.left - dt), this.game.hold = Math.max(0, (this.game.hold || 0) - dt);
    for (const r of this.remotes.values()) this._apply(r, dt);
  }

  /** I parked vehicle k (got out): everyone puts their copy there. */
  parked(k, v) {
    const p = { k, x: v.pos.x, z: v.pos.z, h: v.heading };
    this.moved.set(k, p);
    if (this.active) this.net.send('park', p);
  }

  // ---------------- what I hear
  _on(ev, p) {
    if (ev === 'st') {
      let r = this.remotes.get(p.id);
      if (!r) r = this._add(p.id);
      r.prev = r.cur; r.cur = p; r.age = 0;
      if (typeof p.dn === 'number' && this.net.players[0]?.id === p.id) this.hooks.dayClock?.(p.dn);
    } else if (ev === 'park') {
      const v = this.vehicles[p.k];
      if (v && !v.driven && !v.remote) { v.resetTo(p.x, p.z, p.h); v.asleep = true; v.sync(0); }
    } else if (ev === 'parks') {
      for (const q of p.list) this._on('park', q);
    } else if (ev === 'left') {
      const r = this.remotes.get(p.id); if (r) this._drop(r);
    } else if (ev === 'game') {
      this._gotGame(p);
    } else if (ev === 'touch' && this.isHost) {
      this._touch(p.by, p.to);
    } else if ((ev === 'fin' || ev === 'drag' || ev === 'out') && this.isHost) {
      this._result(ev, p);
    }
  }

  _players(list) {
    // someone new: tell them where we've parked things, and (host) the game
    const ids = new Set(list.map((p) => p.id));
    if (this.knownIds && list.some((p) => !this.knownIds.has(p.id))) {
      if (this.moved.size) this.net.send('parks', { list: [...this.moved.values()] });
      if (this.isHost && this.game) this._sendGame();
    }
    this.knownIds = ids;
    for (const r of [...this.remotes.values()]) if (!ids.has(r.id)) this._drop(r);
    for (const r of this.remotes.values()) this._dressRemote(r);
    if (this.isHost && this.game) this._fixGame(list);
    this.onChange?.(this);
  }

  _add(id) {
    const r = { id, cur: null, prev: null, age: 0, vehicle: null, heli: null, person: null, tag: nameSprite(), pos: new THREE.Vector3(), heading: 0 };
    r.person = new Person(this.scene, { shirt: new THREE.Color(this.colorOf(id)).getHex() });
    r.person.show(false);
    this.scene.add(r.tag);
    this.remotes.set(id, r);
    this._dressRemote(r);
    return r;
  }

  /** A friend from your family plaza walks around as their own plaza character (built from the look they share). */
  _dressRemote(r) {
    if (r.looked || !this.hooks.lookModel) return;
    const look = this.net.players.find((p) => p.id === r.id)?.look;
    if (!look) return;
    r.looked = true;
    this.hooks.lookModel(look).then((url) => { if (url && this.remotes.get(r.id) === r) r.person.useModel(url); });
  }

  _drop(r) {
    this._unbind(r);
    if (r.person.mode === 'ride') r.person.unseat();
    this.scene.remove(r.person.group); this.scene.remove(r.tag);
    this.remotes.delete(r.id);
  }

  _unbind(r) {
    if (r.vehicle) { const v = r.vehicle; v.remote = null; v.vx = v.vz = v.yaw = 0; v.speed = 0; v.siren = 0; v.signal = 0; v.asleep = true; v.dead = false; v.derby = false; v.hp = 100; r.vehicle = null; }
    if (r.heli) { const h = r.heli; h.remote = null; r.heli = null; h.state = h.landed ? 'parked' : 'auto'; }
    if (r.plane) { const q = r.plane; q.remote = null; r.plane = null; if (q.landed) q.state = 'parked'; else { q.state = 'away'; q.awayT = 0; } }
  }

  /** Move a friend's person / vehicle / helicopter toward where they said they are. */
  _apply(r, dt) {
    const s = r.cur; if (!s) return;
    r.age += dt;
    // smooth toward their position, running a little ahead at their speed (they send 12 times a second)
    const fx = Math.sin(s.hd), fz = Math.cos(s.hd);
    const lead = Math.min(r.age, 0.25) * (s.sp || 0);
    const tx = s.x + fx * lead, tz = s.z + fz * lead;
    const k = Math.min(1, dt * 12);
    if (r.pos.distanceTo(new THREE.Vector3(tx, s.y, tz)) > 30) r.pos.set(tx, s.y, tz);
    r.pos.x += (tx - r.pos.x) * k; r.pos.y += (s.y - r.pos.y) * k; r.pos.z += (tz - r.pos.z) * k;
    let dh = s.hd - r.heading; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); r.heading += dh * k;

    // vehicle
    const want = s.v >= 0 ? this.vehicles[s.v] : null;
    if (r.vehicle !== want) {
      if (r.vehicle) { const old = r.vehicle; this._unbind(r); if (r.person.mode === 'ride') r.person.unseat(); old.sync(0); }
      // we both jumped in the same one: whoever joined the party first keeps it, the other hops out
      const iKeep = want && want.driven && this._order(this.id) < this._order(r.id);
      if (want && want.driven && !iKeep) this.hooks.onKicked?.(want, r.id);
      if (want && !iKeep) {
        want.remote = r.id; want.asleep = false; r.vehicle = want;
        if (want.parts.seat) r.person.sitOn(want);
      }
    }
    if (r.vehicle) {
      const v = r.vehicle;
      v.pos.x = r.pos.x; v.pos.y = r.pos.y; v.pos.z = r.pos.z; v.heading = r.heading;
      if (typeof s.pc === 'number' && v.paintHex !== s.pc) v.setPaint(s.pc);
      // a friend's tow truck drags its car here too
      const tw = typeof s.tw === 'number' ? this.vehicles[s.tw] : null;
      if (v.towing && v.towing !== tw) { v.towing.towedBy = null; v.towing = null; }
      if (tw && !tw.driven) { v.towing = tw; tw.towedBy = v; tw.towRear = !!s.tr; v._pullTow(); }
      if (typeof s.hp === 'number') { v.hp = s.hp; v.dead = s.hp <= 0; v.derby = true; } else v.derby = false;
      v.speed = s.sp || 0; v.vx = fx * v.speed; v.vz = fz * v.speed;
      v.siren = s.si || 0; if ((s.sg || 0) !== v.signal) { v.signal = s.sg || 0; v.sigT = 0; } v.action = !!s.a; v.braking = !!s.br;
      if (v.type === 'moto') v.roll = s.rl || 0;
      if (v.trailer && typeof s.th === 'number') { const h = v.hitch(); v.trailer.heading = s.th; v.trailer.x = h.x - Math.sin(s.th) * v.trailer.len; v.trailer.z = h.z - Math.cos(s.th) * v.trailer.len; }
    }
    // helicopter
    const wantH = s.h >= 0 ? this.helis[s.h] : null;
    if (r.heli !== wantH) { this._unbind(r); if (wantH) { wantH.remote = r.id; r.heli = wantH; } }
    if (r.heli) {
      const h = r.heli; h.pos.copy(r.pos); h.heading = r.heading; h.rpm = s.rpm ?? 1; h.landed = !!s.ld; h.speed = s.sp || 0;
      h.bank = s.b || 0; h.pitch = Math.max(-0.12, Math.min(0.25, h.speed * 0.006)); h.state = 'pilot';
    }
    // a plane
    const wantP = s.m === 'plane' && s.pl >= 0 && this.planes ? this.planes[s.pl] : null;
    if (r.plane !== wantP) {
      if (r.plane) { const q = r.plane; q.remote = null; if (q.landed) q.state = 'parked'; else { q.state = 'away'; q.awayT = 0; } }
      if (wantP) { wantP.remote = r.id; wantP.state = 'pilot'; }
      r.plane = wantP;
    }
    if (r.plane) { const q = r.plane; q.pos.copy(r.pos); q.heading = r.heading; q.pitch = s.pt || 0; q.bank = s.b || 0; q.speed = s.sp || 0; q.throttle = 1; q.landed = !!s.ld; q.sync(dt); }
    // the person
    const p = r.person;
    if (s.m === 'foot') {
      if (p.mode !== 'walk') { if (p.mode === 'ride') p.unseat(); p.mode = 'walk'; p.setPose('walk'); }
      p.show(true); p.pos.copy(r.pos); p.facing = r.heading; p.speed = s.sp || 0; p.sync(dt);
    } else if (s.m === 'fly') {
      if (p.mode === 'ride') p.unseat();
      p.show(true); p.mode = 'fly';
      if (!!s.ch !== !!p.chute || p.pose === 'walk') { p.chute = !!s.ch; p.setPose(s.ch ? 'chute' : 'fly'); if (p.canopy) p.canopy.scale.set(1, 1, 1); }
      p.pos.copy(r.pos); p.flyYaw = r.heading; p.flyBank = s.b || 0; p.flyGamma = s.g || 0.4;
      p._orient();
    } else if (!(r.vehicle && r.vehicle.parts.seat)) p.show(false);

    // name tag above them (IT / cop / robber colours in games)
    const g = this.game;
    let label = this.nameOf(r.id), bg = this.colorOf(r.id);
    if (g && g.kind === 'tag' && g.it === r.id) { label = '🏷️ IT · ' + label; bg = '#d62828'; }
    if (g && g.kind === 'cops') { const role = g.roles[r.id]; label = (role === 'cop' ? '🚓 ' : g.caught[r.id] ? '🔒 ' : '💰 ') + label; bg = role === 'cop' ? '#1d4ed8' : '#f59e0b'; }
    drawName(r.tag, label, bg);
    const top = r.vehicle ? (r.vehicle.type === 'bus' || r.vehicle.type === 'fire' || r.vehicle.type === 'semi' || r.vehicle.type === 'dump' ? 4.6 : 3) : r.heli ? 4.5 : 2.6;
    r.tag.position.set(r.pos.x, r.pos.y + top, r.pos.z);
  }

  // ---------------- touching friends (tag, catching robbers)
  /** Call every frame with where I am: { m, x, z, circles (if driving) }. Reports touches to the host. */
  checkTouches(dt, me) {
    const g = this.game;
    this.touchT -= dt;
    if (!g || g.over || this.touchT > 0 || (g.hold || 0) > 0) return;
    const mine = g.kind === 'tag' ? g.it === this.id : g.roles[this.id] === 'cop';
    if (!mine) return;
    for (const r of this.remotes.values()) {
      if (!r.cur || r.cur.m === 'heli' || r.cur.m === 'fly' || me.m === 'heli' || me.m === 'fly') continue;
      if (g.kind === 'cops' && (g.roles[r.id] === 'cop' || g.caught[r.id])) continue;
      if (g.kind === 'tag' && r.id === g.noTagBack) continue;
      if (this._touching(me, r)) { this.touchT = 0.5; this.send('touch', { by: this.id, to: r.id }); return; }
    }
  }
  send(ev, p) { if (ev === 'touch' && this.isHost) this._touch(p.by, p.to); else this.net.send(ev, p); }
  /** Races: tell the host my result ('fin': finished the race; 'drag': my drag run). */
  report(ev, p) { if (this.isHost) this._result(ev, p); else this.net.send(ev, p); }

  _result(ev, p) {
    const g = this.game; if (!g || g.over) return;
    if (ev === 'fin' && g.kind === 'race' && g.fin[p.id] == null) {
      g.fin[p.id] = p.t;
      const place = Object.keys(g.fin).length;
      if (place === 1) g.left = Math.min(g.left, AFTER_WINNER);
      g.msg = place === 1 ? `🏆 ${this.nameOf(p.id)} wins the race!` : `🏁 ${this.nameOf(p.id)} finished ${ord(place)}`;
      g.seq++;
      if (this.net.players.every((q) => g.fin[q.id] != null)) return this._finish();
      this._sendGame(); this._gotGame(g, true);
    } else if (ev === 'out' && g.kind === 'derby' && !g.out[p.id]) {
      g.out[p.id] = true; g.outOrder.push(p.id);
      g.msg = `💀 ${this.nameOf(p.id)} is out!`; g.seq++;
      const alive = this.net.players.filter((q) => !g.out[q.id]);
      if (alive.length <= 1) return this._finish();
      this._sendGame(); this._gotGame(g, true);
    } else if (ev === 'drag' && g.kind === 'drag' && !g.res[p.id]) {
      g.res[p.id] = { rt: p.rt, et: p.et, mph: p.mph, red: p.red, tot: p.tot, heat: g.heat };
      this._sendGame();
    }
  }

  _touching(me, r) {
    const mineC = me.circles || [{ x: me.x, z: me.z, r: 0.5 }];
    const theirs = r.vehicle ? r.vehicle.circles([]) : [{ x: r.pos.x, z: r.pos.z, r: 0.5 }];
    for (const a of mineC) for (const b of theirs) if (Math.hypot(a.x - b.x, a.z - b.z) < a.r + b.r + 0.6) return true;
    return false;
  }

  // ---------------- the game (host)
  /** Host: start a game ('tag' | 'cops') or stop (null). */
  startGame(kind) {
    if (!this.isHost) return;
    if (!kind) { this.game = null; this._sendGame(); return; }
    const ids = this.net.players.map((p) => p.id);
    const g = { gid: Math.random().toString(36).slice(2, 8), kind, seq: 1, left: kind === 'tag' ? TAG_TIME : COPS_TIME, roles: {}, caught: {}, itTime: {}, tags: {}, msg: '', over: null };
    if (kind === 'derby') {
      Object.assign(g, { left: DERBY_TIME + DERBY_COUNT, hold: DERBY_COUNT, out: {}, outOrder: [] });
      g.msg = '💥 Demolition derby! Last car running wins';
    } else if (kind === 'stunts') {
      Object.assign(g, { left: STUNT_TIME + STUNT_COUNT, hold: STUNT_COUNT });
      g.msg = '🔥 Monster truck stunts! Big air and crushed cars score points';
    } else if (kind === 'race') {
      Object.assign(g, { left: RACE_TIME, hold: RACE_LIGHTS, fin: {} });
      g.msg = '🏁 Race! Everybody to the grid…';
    } else if (kind === 'drag') {
      const heats = [];
      for (let k = 0; k < ids.length; k += 2) heats.push([ids[k], ids[k + 1] || null]);
      Object.assign(g, { left: 9999, heats, heat: 0, hold: DRAG_GREEN, heatT: 0, wait: 0, res: {} });
      g.msg = `🚦 Drag race! Heat 1: ${this._heatName(heats[0])}`;
    } else if (kind === 'tag') {
      g.it = ids[Math.floor(Math.random() * ids.length)];
      g.hold = TAG_HEAD_START;
      for (const id of ids) { g.itTime[id] = 0; g.tags[id] = 0; }
      g.msg = `${this.nameOf(g.it)} is IT! Everybody run!`;
    } else {
      const shuffled = [...ids].sort(() => Math.random() - 0.5);
      const cops = Math.max(1, Math.round(ids.length / 3));
      shuffled.forEach((id, i) => { g.roles[id] = i < cops ? 'cop' : 'robber'; });
      g.hold = HEAD_START;
      g.msg = 'Robbers, grab a getaway car! Cops wait 10 seconds…';
    }
    this.game = g;
    this._sendGame();
    this._gotGame(g, true);
  }

  _heatName(h) { return h[1] ? `${this.nameOf(h[0])} vs ${this.nameOf(h[1])}` : `${this.nameOf(h[0])} vs the computer`; }

  _hostTick(dt) {
    const g = this.game; if (!g) return;
    if (g.over) { g.overT -= dt; if (g.overT <= 0) { this.game = null; this._sendGame(); } else this._sendSoon(dt); return; }
    g.left = Math.max(0, g.left - dt);
    g.hold = Math.max(0, (g.hold || 0) - dt);
    if (g.kind === 'drag') return this._dragTick(dt);
    if (g.kind === 'tag' && g.hold <= 0) g.itTime[g.it] = (g.itTime[g.it] || 0) + dt;
    if (g.noTagBackT !== undefined) { g.noTagBackT -= dt; if (g.noTagBackT <= 0) { g.noTagBack = null; delete g.noTagBackT; } }
    if (g.left <= 0) this._finish();
    this._sendSoon(dt);
  }
  _sendSoon(dt) { this.gameSendT -= dt; if (this.gameSendT <= 0) this._sendGame(); }
  _sendGame() { this.gameSendT = 0.5; this.net.send('game', this.game ? { ...this.game } : { none: true }); }

  _touch(by, to) {
    const g = this.game; if (!g || g.over || (g.hold || 0) > 0) return;
    if (g.kind === 'tag') {
      if (by !== g.it || to === g.noTagBack || to === by) return;
      g.it = to; g.noTagBack = by; g.noTagBackT = NO_TAG_BACK; g.tags[by] = (g.tags[by] || 0) + 1;
      g.msg = `${this.nameOf(by)} tagged ${this.nameOf(to)}! ${this.nameOf(to)} is IT!`;
    } else {
      if (g.roles[by] !== 'cop' || g.roles[to] !== 'robber' || g.caught[to]) return;
      g.caught[to] = true; g.tags[by] = (g.tags[by] || 0) + 1;
      g.msg = `🚓 ${this.nameOf(by)} caught ${this.nameOf(to)}!`;
      const free = Object.keys(g.roles).filter((id) => g.roles[id] === 'robber' && !g.caught[id]);
      if (!free.length) return this._finish();
    }
    g.seq++;
    this._sendGame(); this._gotGame(g, true);
  }

  _dragTick(dt) {
    const g = this.game, heat = g.heats[g.heat];
    if (g.hold > 0) return this._sendSoon(dt);
    if (g.wait > 0) {
      g.wait -= dt;
      if (g.wait <= 0) {
        if (g.heat + 1 >= g.heats.length) return this._finish();
        g.heat++; g.hold = DRAG_GREEN; g.heatT = 0;
        g.msg = `🚦 Heat ${g.heat + 1}: ${this._heatName(g.heats[g.heat])}`; g.seq++;
        this._sendGame(); this._gotGame(g, true);
      } else this._sendSoon(dt);
      return;
    }
    g.heatT += dt;
    const inHeat = heat.filter(Boolean).filter((id) => this.net.players.some((p) => p.id === id));
    if (inHeat.every((id) => g.res[id]) || g.heatT > DRAG_HEAT_MAX) {
      const rs = inHeat.map((id) => ({ id, r: g.res[id] })).filter((x) => x.r);
      const score = (x) => (x.r.red ? 1000 : 0) + x.r.tot;
      rs.sort((a, b) => score(a) - score(b));
      g.msg = rs.length ? (rs.length > 1 && rs[0].r.red ? 'Both red lights!' : `🏆 ${this.nameOf(rs[0].id)} wins the heat! ${rs[0].r.et.toFixed(2)} s · ${Math.round(rs[0].r.mph)} mph`) : 'Nobody ran!';
      g.wait = DRAG_PAUSE; g.seq++;
      this._sendGame(); this._gotGame(g, true);
      return;
    }
    this._sendSoon(dt);
  }

  _finish() {
    const g = this.game;
    if (g.kind === 'derby') {
      // still running (most damage left first), then the ones knocked out, last out first
      const hpOf = (id) => id === this.id ? (this.hooks.hp?.() || 0) : (this.remotes.get(id)?.cur?.hp ?? 0);
      const alive = this.net.players.map((p) => p.id).filter((id) => !g.out[id]).sort((a, b) => hpOf(b) - hpOf(a));
      const ids = [...alive, ...[...g.outOrder].reverse()];
      g.over = { title: alive.length ? `🏆 ${this.nameOf(alive[0])} wins the derby!` : 'Derby over', lines: ids.map((id, k) => `${ord(k + 1)} ${this.nameOf(id)}${g.out[id] ? ' 💀' : ` ${hpOf(id)}%`}`) };
    } else if (g.kind === 'stunts') {
      const sc = (id) => id === this.id ? (this.hooks.score?.() || 0) : (this.remotes.get(id)?.cur?.fs ?? 0);
      const ids = this.net.players.map((p) => p.id).sort((a, b) => sc(b) - sc(a));
      g.over = { title: `🏆 ${this.nameOf(ids[0])} wins the stunt show!`, lines: ids.map((id) => `${this.nameOf(id)} ${sc(id).toLocaleString()} pts`) };
    } else if (g.kind === 'race') {
      const ids = this.net.players.map((p) => p.id);
      ids.sort((a, b) => (g.fin[a] ?? 1e9) - (g.fin[b] ?? 1e9));
      const t = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
      g.over = { title: g.fin[ids[0]] != null ? `🏆 ${this.nameOf(ids[0])} wins the race!` : 'Race over', lines: ids.map((id, k) => `${ord(k + 1)} ${this.nameOf(id)} ${g.fin[id] != null ? t(g.fin[id]) : '(still racing)'}`) };
    } else if (g.kind === 'drag') {
      // ranked by time from green to the finish line (reaction + ET); red lights at the bottom
      const ids = Object.keys(g.res);
      ids.sort((a, b) => (g.res[a].red - g.res[b].red) || g.res[a].tot - g.res[b].tot);
      g.over = ids.length && !g.res[ids[0]].red ? { title: `🏆 ${this.nameOf(ids[0])} wins the drag race!`, lines: ids.map((id) => `${this.nameOf(id)} ${g.res[id].red ? '🔴 red light' : `${g.res[id].tot.toFixed(2)} s · ${Math.round(g.res[id].mph)} mph`}`) } : { title: 'Drag race over', lines: ['Red lights all round!'] };
    } else if (g.kind === 'tag') {
      const ids = Object.keys(g.itTime);
      ids.sort((a, b) => g.itTime[a] - g.itTime[b]);
      g.over = { title: `🏆 ${this.nameOf(ids[0])} wins!`, lines: ids.map((id) => `${this.nameOf(id)}: IT for ${Math.round(g.itTime[id])} s`) };
    } else {
      const free = Object.keys(g.roles).filter((id) => g.roles[id] === 'robber' && !g.caught[id]);
      g.over = free.length ? { title: '💰 The robbers got away!', lines: free.map((id) => `${this.nameOf(id)} escaped`) } : { title: '🚓 The cops caught everyone!', lines: Object.keys(g.tags).map((id) => `${this.nameOf(id)}: ${g.tags[id]} caught`) };
    }
    g.msg = g.over.title; g.seq++; g.overT = 8;
    this._sendGame(); this._gotGame(g, true);
  }

  /** Players came or went during a game: keep it going. */
  _fixGame(list) {
    const g = this.game, ids = list.map((p) => p.id);
    if (g.kind === 'tag') {
      for (const id of ids) if (g.itTime[id] === undefined) { g.itTime[id] = 0; g.tags[id] = 0; }
      if (!ids.includes(g.it)) { g.it = ids[Math.floor(Math.random() * ids.length)]; g.msg = `${this.nameOf(g.it)} is IT now!`; g.seq++; }
    } else if (g.kind === 'cops') {
      for (const id of ids) if (!g.roles[id]) g.roles[id] = 'cop';      // late joiners help the cops
      for (const id of Object.keys(g.roles)) if (!ids.includes(id)) delete g.roles[id];
      if (!Object.values(g.roles).includes('cop') && ids.length) g.roles[ids[0]] = 'cop';
    } else if (g.kind === 'race' && ids.length && ids.every((id) => g.fin[id] != null)) return this._finish();
    else if (g.kind === 'derby' && ids.filter((id) => !g.out[id]).length <= 1 && (g.hold || 0) <= 0) return this._finish();
    this._sendGame();
  }

  // ---------------- the game (everyone)
  _gotGame(p, mine = false) {
    if (p.none) { if (this.game) this.hooks.flash?.('Free drive'); this.game = null; this.lastGid = null; this.hooks.onGame?.(null); return; }
    if (!mine && this.isHost && this.game) return;        // (the host's own copy is the real one)
    const fresh = p.gid !== this.lastGid, msgNew = fresh || p.seq !== this.lastSeq;
    const wasCaught = this.game && this.game.caught && this.game.caught[this.id];
    this.game = mine ? this.game : p;
    this.lastGid = p.gid; this.lastSeq = p.seq;
    if (fresh) {
      const order = Object.keys(p.roles).filter((id) => p.roles[id] === p.roles[this.id]).sort();
      this.hooks.onGameStart?.(p, p.roles[this.id] || null, Math.max(0, order.indexOf(this.id)));
    }
    if (msgNew && p.msg) this.hooks.flash?.(p.msg);
    if (p.kind === 'cops' && p.caught[this.id] && !wasCaught) this.hooks.onCaught?.();
    this.hooks.onGame?.(this.game);
  }

  /** For the HUD: a line about the game and the scoreboard. */
  status() {
    const g = this.game; if (!g) return null;
    const t = Math.ceil(g.left), clock = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
    if (g.over) return { title: g.over.title, sub: g.over.lines.join(' · '), over: true };
    if (g.kind === 'derby') return { title: g.hold > 0 ? `💥 Derby starts in ${Math.ceil(g.hold)}…` : g.msg, sub: `${this.net.players.filter((p) => !g.out[p.id]).length} still running · ${clock}` };
    if (g.kind === 'stunts') {
      if (g.hold > 0) return { title: `🔥 Stunts start in ${Math.ceil(g.hold)}…`, sub: 'Big air and crushed cars score points' };
      const sc = (id) => id === this.id ? (this.hooks.score?.() || 0) : (this.remotes.get(id)?.cur?.fs ?? 0);
      const lead = this.net.players.map((p) => p.id).sort((a, b) => sc(b) - sc(a))[0];
      return { title: `🔥 Your score ${(this.hooks.score?.() || 0).toLocaleString()} · ${clock}`, sub: `Leader: ${this.nameOf(lead)} ${sc(lead).toLocaleString()} · F hops` };
    }
    if (g.kind === 'race') return { title: g.msg || '🏁 Race on!', sub: `${Object.keys(g.fin).length} finished · ${clock} left` };
    if (g.kind === 'drag') {
      const h = g.heats[g.heat] || [];
      return { title: `🚦 Heat ${g.heat + 1} of ${g.heats.length}: ${this._heatName(h)}`, sub: g.hold > 0 ? `Green in ${Math.ceil(g.hold)}…` : g.msg };
    }
    if (g.kind === 'tag') {
      return { title: (g.hold > 0 ? `Run! IT starts in ${Math.ceil(g.hold)}` : me ? '🏷️ You\'re IT! Bump into someone!' : `🏷️ ${this.nameOf(g.it)} is IT!`) + ` · ${clock}`, me, sub: 'Least time as IT wins' };
    }
    const role = g.roles[this.id];
    const free = Object.keys(g.roles).filter((id) => g.roles[id] === 'robber' && !g.caught[id]).length;
    const head = g.hold > 0 ? (role === 'cop' ? `Cops wait… ${Math.ceil(g.hold)}` : `Get away! Cops start in ${Math.ceil(g.hold)}`) : role === 'cop' ? '🚓 You\'re a cop: bump the robbers!' : g.caught[this.id] ? '🔒 Caught! You\'re in jail' : '💰 You\'re a robber: don\'t get caught!';
    return { title: `${head} · ${clock}`, sub: `${free} robber${free === 1 ? '' : 's'} still free`, role };
  }
}
