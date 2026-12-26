// Ride together: friends in the same room (a 4-letter code, see net.js) see each other anywhere on the
// mountain: riding, on the chairlifts, in the helicopter and wingsuit. Each game sends its own rider
// ~12 times a second; everyone else's rider is drawn from those updates (slightly in the past, so smooth),
// with their name floating above their head.
import * as THREE from 'three';
import { Rider } from './rider.js';
import { makeSnowmobile, seatPose, trickPose, passengerPose } from './snowmo.js';
import { useSnowmoModel } from './snowmomodel.js';
import { applyLook, charOf, cssColor } from './characters.js';
import { Helicopter } from './heli.js';

const SEND_HZ = 12, DELAY = 0.18;
const TAG_TIME = 180, TAG_RANGE = 2.3, NO_TAGBACK = 3;   // a 3-minute round; touch within 2.3 m; no tag-backs for 3 s
const ON_SNOW = new Set(['ride', 'air', 'grind', 'crash']);
const STATES = ['ride', 'air', 'crash', 'grind', 'lift', 'fly', 'heli', 'snowmo'];

export class RideTogether {
  constructor(scene, terrain, net) {
    this.scene = scene; this.T = terrain; this.net = net;
    this.friends = new Map();      // id -> { name, rider, tag, snaps, color }
    this.showNames = true;         // friends' name tags (phones can turn them off: the screen's small)
    this.sendT = 0;
    this.events = [];              // for the game: { type: 'shoved' | 'tag' | 'tagstart' | 'tagend', ... }
    this.tag = null;               // a game of tag: { g, it, s, left, times: {id: seconds as it}, names, from, noBackT }
    this.endedG = null;
    this.crownId = null;           // whoever has the highest score right now wears the crown
    this.myScore = 0;
    this.crown = makeCrown(); this.crown.visible = false; scene.add(this.crown);
    this.fleet = null;             // the parked snowmobiles (shared: see SnowmoFleet.moved)
    this.mySled = () => null;      // the one we're riding, if any
    this.myVehicle = () => null;   // (kind 'sm' | 'h') -> our own snowmobile or helicopter group while we're driving it
    this.pkT = 0;
    net.on = (event, m) => {
      if (event === 'rs') this._receive(m);
      else if (event === 'bye') this._drop(m.id);
      else if (event === 'shove' && m.to === this.net.id) this.events.push({ type: 'shoved', name: m.n, nx: m.nx, nz: m.nz, k: m.k || null });
      else if (event === 'tag') this._tagMsg(m);
      else if (event === 'hl') this.events.push({ type: 'highlight', m });     // a friend's trick for the lodge TVs
    };
    net.onPlayers = (list) => {
      const ids = new Set(list.map(p => p.id));
      for (const id of [...this.friends.keys()]) if (!ids.has(id)) this._drop(id);
      // whoever was "it" left: the host picks someone else
      if (this.tag && this.tag.left > 0 && !ids.has(this.tag.it) && this.net.isHost && list.length > 1) {
        const others = list.filter(p => p.id !== this.tag.it);
        this._setIt(others[Math.floor(Math.random() * others.length)].id, null, this.tag.s + 1, true);
      }
      for (const p of list) { const f = this.friends.get(p.id); if (f) this._dress(f, p.char, p.name); }
      if (this.onChange) this.onChange(list);
    };
  }
  get active() { return this.net.connected; }
  get count() { return this.net.players.length; }

  _friend(id, name) {
    let f = this.friends.get(id);
    if (!f) {
      const r = new Rider(this.scene, this.T); r.npc = true;
      r.root.visible = false;
      f = { id, name: '', rider: r, snaps: [], color: '#fff' };
      this.friends.set(id, f);
      const p = this.net.players.find(q => q.id === id);
      this._dress(f, p && p.char, name || 'Friend');
    }
    return f;
  }
  // wear the character they picked (their name tag dot is their jacket colour)
  _dress(f, charId, name) {
    const c = charOf(charId), col = cssColor(c.jacket);
    applyLook(f.rider, c.id);
    if (col !== f.color || name !== f.name || !f.tag) { f.color = col; this._setName(f, name); }
  }
  // a name tag that always faces the camera, floating over their helmet
  _setName(f, name) {
    f.name = name; f.isIt = this.tag && this.tag.left > 0 && this.tag.it === f.id;
    if (f.tag) { f.rider.root.remove(f.tag); f.tag.material.map.dispose(); f.tag.material.dispose(); }
    const c = document.createElement('canvas'); c.width = 256; c.height = 64;
    const g = c.getContext('2d');
    g.fillStyle = f.isIt ? 'rgba(214,40,40,0.92)' : 'rgba(10,25,50,0.75)'; g.beginPath(); g.roundRect(4, 8, 248, 48, 22); g.fill();
    g.fillStyle = f.isIt ? '#fff' : f.color; g.beginPath(); g.arc(30, 32, 10, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff'; g.font = 'bold 28px Trebuchet MS, sans-serif'; g.textBaseline = 'middle'; g.fillText((f.isIt ? 'IT · ' : '') + name.slice(0, f.isIt ? 8 : 12), 50, 33);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
    sp.scale.set(1.6, 0.4, 1); sp.position.set(0, 2.35, 0); sp.renderOrder = 10;
    sp.visible = this.showNames || !!f.isIt;     // (whoever's IT in tag always shows)
    f.tag = sp; f.rider.root.add(sp);
  }
  setShowNames(on) {
    this.showNames = !!on;
    for (const f of this.friends.values()) if (f.tag) f.tag.visible = this.showNames || !!f.isIt;
  }
  _drop(id) {
    const f = this.friends.get(id);
    if (!f) return;
    this._releaseSled(f);
    if (f.sm) { f.sm.visible = false; this.scene.remove(f.sm); }
    if (f.heli) f.heli.hideRemote();
    f.rider.root.visible = false; this.scene.remove(f.rider.root);
    this.friends.delete(id);
  }
  clear() { for (const id of [...this.friends.keys()]) this._drop(id); this.tag = null; this.crownId = null; this.crown.visible = false; }
  _nameOf(id) { if (id === this.net.id) return 'You'; const f = this.friends.get(id); if (f) return f.name; const p = this.net.players.find(q => q.id === id); return p ? p.name : 'Someone'; }
  _retag() { for (const f of this.friends.values()) { const it = !!(this.tag && this.tag.left > 0 && this.tag.it === f.id); if (it !== !!f.isIt) this._setName(f, f.name); } }

  // ---------- tag ----------
  get tagOn() { return !!(this.tag && this.tag.left > 0); }
  get iAmIt() { return this.tagOn && this.tag.it === this.net.id; }
  // start a round: someone random is "it"
  startTag() {
    const list = this.net.players;
    if (list.length < 2) return false;
    const g = Math.random().toString(36).slice(2, 8);
    this.tag = { g, it: list[Math.floor(Math.random() * list.length)].id, s: 0, left: TAG_TIME, times: {}, reported: {}, from: null, noBackT: 0, endT: 0 };
    this.net.send('tag', { g, it: this.tag.it, s: 0, left: TAG_TIME });
    this.events.push({ type: 'tagstart', it: this.tag.it, itName: this._nameOf(this.tag.it), me: this.tag.it === this.net.id });
    this._retag();
    return true;
  }
  _setIt(id, from, s, send = false) {
    const t = this.tag;
    t.it = id; t.s = s; t.from = from; t.noBackT = NO_TAGBACK;
    if (send) this.net.send('tag', { g: t.g, it: id, s, left: t.left, from });
    this.events.push({ type: 'tag', it: id, itName: this._nameOf(id), from, fromName: from ? this._nameOf(from) : null, me: id === this.net.id, byMe: from === this.net.id });
    this._retag();
  }
  // tag news, either sent right away ('tag') or riding along with everyone's updates (so late joiners catch up)
  _tagMsg(m) {
    const t = this.tag;
    if (!t || t.g !== m.g) {
      if (m.g === this.endedG || !(m.left > 2)) return;
      this.tag = { g: m.g, it: m.it, s: m.s, left: m.left, times: {}, reported: {}, from: m.from || null, noBackT: 0, endT: 0 };
      this.events.push({ type: 'tagstart', it: m.it, itName: this._nameOf(m.it), me: m.it === this.net.id });
      this._retag();
      return;
    }
    if (t.left > 0 && m.s > t.s) this._setIt(m.it, m.from || null, m.s);
  }
  // every frame: count time as "it", and if you're it, tag anyone you touch on the snow
  updateTag(dt, rider, mode) {
    const t = this.tag;
    if (!t) return;
    if (t.left <= 0) {
      // round over: give everyone's final "time as IT" a moment to arrive, then post the results
      if (t.endT > 0 && (t.endT -= dt) <= 0) {
        // each rider counts their own time as IT (so everyone sees the same numbers)
        const ids = new Set([this.net.id, ...this.net.players.map(p => p.id)]);
        const rows = [...ids].map(id => ({ id, name: this._nameOf(id), secs: id === this.net.id ? (t.times[id] || 0) : (t.reported[id] ?? t.times[id] ?? 0), me: id === this.net.id })).sort((a, b) => a.secs - b.secs || (a.id < b.id ? -1 : 1));
        this.events.push({ type: 'tagend', rows });
      }
      return;
    }
    t.left -= dt; t.noBackT = Math.max(0, t.noBackT - dt);
    t.times[t.it] = (t.times[t.it] || 0) + dt;
    if (t.left <= 0) { this.endedG = t.g; t.endT = 1.5; this._retag(); return; }
    if (t.it !== this.net.id || mode !== 'run' || !ON_SNOW.has(rider.state)) return;
    for (const f of this.friends.values()) {
      if (f.off || !f.snaps.length || !ON_SNOW.has(f.rider.state)) continue;
      if (f.id === t.from && t.noBackT > 0) continue;       // no tag-backs right away
      const p = f.rider.root.position, d = Math.hypot(p.x - rider.pos.x, p.z - rider.pos.z);
      if (d < TAG_RANGE && Math.abs(p.y - rider.pos.y) < 2.2) { this._setIt(f.id, this.net.id, t.s + 1, true); return; }
    }
  }
  // the nearest friend on the mountain: { name, d, f }
  nearest(pos, onlyId = null) {
    let best = null;
    for (const f of this.friends.values()) {
      if (f.off || !f.snaps.length || (onlyId && f.id !== onlyId)) continue;
      const p = f.rider.root.position, d = Math.hypot(p.x - pos.x, p.z - pos.z);
      if (!best || d < best.d) best = { name: f.name, d, f };
    }
    return best;
  }
  // shove a friend: their own game decides whether they go down
  shoveFriend(f, nx, nz, name) { this.net.send('shove', { to: f.id, n: name, nx, nz }); }
  // ran into them: k = 'sm' (your snowmobile ran them over) or 'bump' (you collided on skis / a board): they go down
  hitFriend(f, nx, nz, name, k) { this.net.send('shove', { to: f.id, n: name, nx, nz, k }); }

  // every frame: send our own rider (when we're out on the mountain)
  // extra: { rd: [driver id, 'sm' | 'h', seat] while riding along, hv: our helicopter [x,y,z, qx,qy,qz,qw, ufo, landed] }
  send(dt, rider, mode, name, score = 0, extra = {}) {
    if (!this.active) return;
    this.sendT += dt;
    if (this.sendT < 1 / SEND_HZ) return;
    this.sendT = 0;
    const out = mode === 'run' || mode === 'lift' || mode === 'liftwait' || mode === 'heli' || mode === 'snowmo' || mode === 'passenger';
    // where the snowmobiles we've moved are parked (twice a second)
    let pk; if ((this.pkT += 1) >= 6 && this.fleet) { this.pkT = 0; pk = this.fleet.snapshot(); if (!pk.length) pk = undefined; }
    const mine = mode === 'snowmo' ? this.mySled() : null;
    const tp = mode === 'snowmo' && this.myTrick ? this.myTrick() || undefined : undefined;   // a trick on the snowmobile
    const t = this.tag, tg = t && (t.left > 0 || t.endT > 0) ? { g: t.g, it: t.it, s: t.s, left: +Math.max(0, t.left).toFixed(1), from: t.from, mine: +(t.times[this.net.id] || 0).toFixed(1) } : undefined;
    this.myScore = out ? Math.round(score) : 0;           // (only while out on the mountain)
    const sc = this.myScore || undefined;
    if (!out) { this.net.send('rs', { id: this.net.id, n: name, off: 1, tg, pk }); return; }
    const p = rider.root.position, q = rider.root.quaternion;
    this.net.send('rs', { id: this.net.id, n: name, p: [+p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2)], q: [+q.x.toFixed(3), +q.y.toFixed(3), +q.z.toFixed(3), +q.w.toFixed(3)],
      s: Math.max(0, STATES.indexOf(mode === 'snowmo' ? 'snowmo' : rider.state)), sc, sm: mine ? mine.id : undefined, tp, pk, c: +rider.crouch.toFixed(2), l: +rider.lean.toFixed(2), k: rider.sport === 'ski' ? 1 : 0, ch: rider.chute ? 1 : 0, g: rider.regular ? 1 : 0, tg,
      v: rider.shoveT > 0.2 && rider.shoveDir ? [+rider.shoveDir.x.toFixed(2), +rider.shoveDir.z.toFixed(2)] : undefined,
      rd: extra.rd, hv: extra.hv });
  }

  _receive(m) {
    const f = this._friend(m.id, m.n);
    if (m.n && m.n !== f.name) this._setName(f, m.n);
    if (m.tg) { this._tagMsg(m.tg); if (this.tag && this.tag.g === m.tg.g) this.tag.reported[m.id] = m.tg.mine; }
    if (m.v && !(f.rider.shoveT > 0.05)) { f.rider.shoveT = 0.35; f.rider.shoveDir = new THREE.Vector3(m.v[0], 0, m.v[1]); }
    f.score = m.off ? 0 : (m.sc || 0);
    if (m.pk && this.fleet) this.fleet.apply(m.pk);
    if (m.off) { f.off = true; f.rider.root.visible = false; f.snaps.length = 0; if (f.sm) f.sm.visible = false; if (f.heli) f.heli.hideRemote(); this._releaseSled(f); return; }
    f.off = false;
    f.snaps.push({ t: performance.now() / 1000, p: new THREE.Vector3(...m.p), q: new THREE.Quaternion(...m.q), st: STATES[m.s] || 'ride', sm: m.sm, tp: m.tp, c: m.c, l: m.l, ski: m.k, chute: m.ch, reg: m.g, rd: m.rd, hv: m.hv });
    f.st = STATES[m.s] || 'ride'; f.rd = m.rd || null;
    if (f.snaps.length > 30) f.snaps.shift();
  }

  // draw everyone, slightly in the past, between two updates
  update(dt) {
    const at = performance.now() / 1000 - DELAY;
    for (const f of this.friends.values()) {
      const S = f.snaps;
      if (f.off || !S.length) continue;
      let i = S.length - 1;
      while (i > 0 && S[i - 1].t > at) i--;
      const b = S[i], a = S[Math.max(0, i - 1)], u = b.t > a.t ? Math.max(0, Math.min(1.2, (at - a.t) / (b.t - a.t))) : 1;
      const r = f.rider;
      // their helicopter (sent while they're in it, or it's coming for them / waiting for them)
      if (b.hv) {
        if (!f.heli) f.heli = new Helicopter(this.scene);
        const A = a.hv || b.hv, B = b.hv, k = Math.min(1, u);
        this._hp = this._hp || new THREE.Vector3(); this._hq = this._hq || new THREE.Quaternion(); this._hq2 = this._hq2 || new THREE.Quaternion();
        this._hp.set(A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k, A[2] + (B[2] - A[2]) * k);
        this._hq.set(A[3], A[4], A[5], A[6]).slerp(this._hq2.set(B[3], B[4], B[5], B[6]), k);
        f.heli.showRemote(this._hp, this._hq, !!B[7], dt, this.T);
        f.heliLanded = !!B[8];
      } else if (f.heli && f.heli.group.visible) { f.heli.hideRemote(); f.heliLanded = false; }
      // riding along on someone's snowmobile or in their helicopter: sit in the seat as this game sees that vehicle
      if (b.rd) {
        const v = this.vehicleOf(b.rd[0], b.rd[1]);
        if (v) {
          const st = this.seat(b.rd[1], v, b.rd[2]);
          r.root.visible = true; r.root.position.copy(st.pos); r.pos.copy(st.pos);
          if (b.rd[1] === 'sm') { r.root.quaternion.copy(st.quat); r.sledPose(passengerPose()); f.onSm = false; }
          else { if (f.onSm) { f.onSm = false; r.endSled(); } r.state = 'heli'; r.yaw = st.yaw; r.airYaw = st.yaw; r.updateVisual(dt, {}); }
          continue;
        }
      }
      if ((b.ski === 1) !== (r.sport === 'ski')) r.setSport(b.ski ? 'ski' : 'board');
      if (!!b.reg !== r.regular) r.setStance(!!b.reg);
      r.root.position.lerpVectors(a.p, b.p, u); r.root.quaternion.slerpQuaternions(a.q, b.q, Math.min(1, u));
      r.pos.copy(r.root.position); r.crouch = b.c; r.lean = b.l;
      if (r.state !== b.st) { r.state = b.st; if (b.st === 'crash') r.getupT = -1; if (b.st === 'lift') r.sitE = 1; }
      r.root.visible = true;
      // on a snowmobile: it's one of the parked ones (the same in every game), so it rides under them
      // and stays wherever they leave it, for anyone to take. (An older game doesn't say which: draw a spare.)
      if (b.st === 'snowmo') {
        const sled = this._takeSled(f, b.sm);
        let mesh;
        if (sled) { mesh = sled.mesh; sled.pos.copy(r.root.position); if (f.sm) f.sm.visible = false; }
        else {
          if (!f.sm) { f.sm = makeSnowmobile(0x3a3f47); useSnowmoModel(f.sm, 0x3a3f47, [...this.friends.values()].indexOf(f)); this.scene.add(f.sm); }
          mesh = f.sm; mesh.visible = true;
        }
        mesh.position.copy(r.root.position); mesh.quaternion.copy(r.root.quaternion);
        r.sledPose(b.tp ? trickPose(seatPose(b.l || 0, 1, 10), b.tp[0], b.tp[1]) : seatPose(b.l || 0, 0, 10)); f.onSm = true;
        continue;
      }
      if (f.onSm) { f.onSm = false; if (f.sm) f.sm.visible = false; this._releaseSled(f); r.endSled(); }
      r.renderRemote(dt, { chute: !!b.chute });
    }
  }

  // ---------- riding along ----------
  // the vehicle someone is driving, as this game draws it (id = our own id: ours)
  vehicleOf(id, kind) {
    if (id === this.net.id) return this.myVehicle(kind);
    const f = this.friends.get(id);
    if (!f || f.off) return null;
    if (kind === 'sm') return f.onSm ? ((f.smRef && f.smRef.mesh) || f.sm || null) : null;
    return f.heli && f.heli.group.visible ? f.heli.group : null;
  }
  // a passenger seat on it: snowmobile seats 1-2 behind the driver; helicopter seats 1-3 in the doorways.
  // -> { pos, quat (snowmobile), yaw (facing out of a helicopter door) }
  seat(kind, obj, n) {
    obj.updateMatrixWorld();
    if (kind === 'sm') {
      const pos = obj.localToWorld(new THREE.Vector3(0, n > 1 ? 0.16 : 0.05, n > 1 ? 1.35 : 0.72));
      return { pos, quat: obj.getWorldQuaternion(new THREE.Quaternion()), yaw: 0 };
    }
    const fw = new THREE.Vector3(0, 0, -1).applyQuaternion(obj.getWorldQuaternion(new THREE.Quaternion()));
    const yaw = Math.atan2(fw.x, -fw.z), right = new THREE.Vector3(Math.cos(yaw), 0, Math.sin(yaw));
    const drv = right.z < 0 ? 1 : -1;                       // (the driver sits in the downhill door, see Helicopter.door)
    const side = n === 2 ? drv : -drv, fz = n === 1 ? 0.2 : -1.1;
    const pos = obj.localToWorld(new THREE.Vector3(side * 1.35, -1.75, fz));
    const out = right.clone().multiplyScalar(side);
    return { pos, yaw: Math.atan2(out.x, -out.z), out, quat: null };
  }
  // the first free passenger seat on someone's vehicle (-1: full)
  freeSeat(id, kind) {
    const max = kind === 'sm' ? 2 : 3, taken = new Set();
    for (const f of this.friends.values()) if (!f.off && f.rd && f.rd[0] === id && f.rd[1] === kind) taken.add(f.rd[2]);
    for (let n = 1; n <= max; n++) if (!taken.has(n)) return n;
    return -1;
  }
  // how many friends are riding along with us right now
  passengers() { let n = 0; for (const f of this.friends.values()) if (!f.off && f.rd && f.rd[0] === this.net.id) n++; return n; }

  // a friend is riding parked snowmobile `id`: it's theirs until they get off
  _takeSled(f, id) {
    const sm = this.fleet && id !== undefined && id !== null ? this.fleet.list[id] : null;
    if (f.smRef && f.smRef !== sm) this._releaseSled(f);
    if (!sm || sm === this.mySled() || (sm.by && sm.by !== f.id)) return null;
    sm.busy = true; sm.by = f.id; f.smRef = sm;
    return sm;
  }
  // they got off (or left): it stays parked right where they were, free for anyone
  _releaseSled(f) {
    const sm = f.smRef; if (!sm) return;
    f.smRef = null;
    if (sm.by !== f.id) return;
    sm.busy = false; sm.by = null;
    const fw = new THREE.Vector3(0, 0, -1).applyQuaternion(sm.mesh.quaternion);
    this.fleet.park(sm, sm.mesh.position.x, sm.mesh.position.z, Math.atan2(fw.x, -fw.z));
  }

  // ---------- the crown ----------
  // Whoever has the highest score right now wears it. Someone else takes it only by beating the holder's
  // current score (ties keep it where it is). Every game works this out from the same scores.
  scoreOf(id) { if (id === this.net.id) return this.myScore; const f = this.friends.get(id); return f ? (f.score || 0) : 0; }
  updateCrown(dt, myRider) {
    if (!this.active) { this.crown.visible = false; this.crownId = null; return; }
    let best = { id: this.net.id, sc: this.myScore };
    for (const f of this.friends.values()) if ((f.score || 0) > best.sc) best = { id: f.id, sc: f.score };
    const holder = this.crownId, hs = holder && (holder === this.net.id || this.friends.has(holder)) ? this.scoreOf(holder) : -1;
    let next = holder;
    if (best.sc > 0 && best.sc > hs) next = best.id;
    else if (hs <= 0) next = null;
    if (next !== holder) {
      this.crownId = next;
      if (next) this.events.push({ type: 'crown', id: next, name: this._nameOf(next), me: next === this.net.id, from: holder && hs > 0 ? this._nameOf(holder) : null, lostMine: holder === this.net.id });
    }
    // sit it on the leader's helmet
    const r = !this.crownId ? null : this.crownId === this.net.id ? myRider : this.friends.get(this.crownId)?.rider;
    if (!r || !r.root.visible) { this.crown.visible = false; return; }
    r.root.updateMatrixWorld(true);
    const head = r.rig ? r.rig.b.Head : r.head, p = this.crown.position;
    head.getWorldPosition(p);
    p.y += r.rig ? r.rig.crownY : 0.22;
    this.crown.rotation.y += dt * 1.2;
    this.crown.visible = true;
  }
  get crownName() { return this.crownId ? this._nameOf(this.crownId) : null; }

  // friends' spots for the trail map: [{ x, z, name, color }]
  mapDots() { return [...this.friends.values()].filter(f => !f.off && f.snaps.length).map(f => { const p = f.rider.root.position; return { x: p.x, z: p.z, name: f.isIt ? `IT · ${f.name}` : f.name, color: f.isIt ? '#e02828' : f.color }; }); }
}

// a small gold crown with five points and jewels
function makeCrown() {
  const g = new THREE.Group();
  const gold = new THREE.MeshStandardMaterial({ color: 0xffc83a, metalness: 0.85, roughness: 0.28, emissive: 0x3a2400 });
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.14, 0.08, 20, 1, true), gold); band.material.side = THREE.DoubleSide; g.add(band);
  const jewel = [0xe0263c, 0x2a7fff, 0x2ec27e];
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2;
    const pt = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.1, 6), gold); pt.position.set(Math.sin(a) * 0.145, 0.085, Math.cos(a) * 0.145); g.add(pt);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 6), gold); ball.position.set(Math.sin(a) * 0.145, 0.14, Math.cos(a) * 0.145); g.add(ball);
    const j = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), new THREE.MeshStandardMaterial({ color: jewel[i % 3], metalness: 0.3, roughness: 0.2 }));
    j.position.set(Math.sin(a + Math.PI / 5) * 0.152, 0, Math.cos(a + Math.PI / 5) * 0.152); g.add(j);
  }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}
