// The letter hunt: the ten letters of SNOW RUNNER float around the mountain, big and yellow. Some are right on
// the runs, some need a jump, and some are hidden (the Mines, the Ice Cave), up high (a backcountry peak, the
// chairlift cable) or way out (the bottom of the backcountry, where you need the helicopter to get back).
// Ride through one to collect it; the word shows which slot it fills. Saved in this browser.
import * as THREE from 'three';
import { Font } from 'three/addons/loaders/FontLoader.js';
import { TextGeometry } from 'three/addons/geometries/TextGeometry.js';
import { LIFT_KICKER, PIPE } from './terrain.js';

export const WORD = 'SNOWRUNNER';
const SPACE_AFTER = 3;          // "SNOW RUNNER": the gap goes after the 4th letter
const KEY = 'snowLetters';

// Helvetiker Bold (from three.js, MIT), only the glyphs the word needs
const FONT = { glyphs: {"E":{"ha":1007,"x_min":0,"x_max":0,"o":"m 924 0 l 86 0 l 86 1013 l 917 1013 l 917 836 l 290 836 l 290 609 l 864 609 l 864 438 l 290 438 l 290 179 l 924 179 l 924 0 "},"N":{"ha":1104,"x_min":0,"x_max":0,"o":"m 1008 0 l 794 0 l 290 711 l 290 0 l 99 0 l 99 1013 l 314 1013 l 817 314 l 817 1013 l 1008 1013 l 1008 0 "},"O":{"ha":1201,"x_min":0,"x_max":0,"o":"m 1129 507 q 1067 211 1129 336 q 885 26 1006 86 q 600 -33 763 -33 q 225 104 358 -33 q 71 507 92 240 q 133 801 71 678 q 315 986 194 925 q 600 1047 436 1047 q 975 910 842 1047 q 1129 507 1108 774 m 911 507 q 840 739 911 654 q 600 825 769 825 q 360 739 432 825 q 289 507 289 654 q 360 274 289 360 q 600 189 432 189 q 840 274 769 189 q 911 507 911 360 "},"R":{"ha":1104,"x_min":0,"x_max":0,"o":"m 1047 0 l 814 0 l 621 394 l 300 394 l 300 0 l 86 0 l 86 1013 l 604 1013 q 801 978 724 1013 q 917 878 879 943 q 956 726 956 813 q 911 571 956 636 q 789 469 867 506 l 1047 0 m 742 711 q 715 782 742 760 q 633 806 688 806 l 300 806 l 300 603 l 633 603 q 715 627 688 603 q 742 711 742 650 "},"S":{"ha":1104,"x_min":0,"x_max":0,"o":"m 1008 301 q 965 145 1008 213 q 833 40 921 78 q 592 0 744 0 q 353 23 446 0 q 194 86 260 46 q 69 208 108 126 l 235 308 q 343 207 278 238 q 590 176 407 176 q 770 207 721 176 q 819 286 819 239 q 789 352 819 332 q 674 389 760 371 l 451 433 q 182 532 249 467 q 115 711 115 596 q 157 869 115 799 q 286 978 199 939 q 515 1018 372 1018 q 727 995 646 1018 q 869 932 808 972 q 975 815 931 892 l 806 715 q 715 812 772 784 q 515 841 658 841 q 359 815 401 841 q 316 744 316 789 q 344 683 316 703 q 467 645 372 663 l 669 605 q 934 506 860 572 q 1008 301 1008 440 "},"U":{"ha":1104,"x_min":0,"x_max":0,"o":"m 1008 386 q 966 179 1008 263 q 834 51 925 96 q 551 0 743 0 q 268 51 358 0 q 138 179 178 96 q 99 386 99 263 l 99 1013 l 307 1013 l 307 397 q 360 230 307 279 q 551 182 413 182 q 742 230 690 182 q 799 397 794 279 l 799 1013 l 1008 1013 l 1008 386 "},"W":{"ha":1500,"x_min":0,"x_max":0,"o":"m 1474 1013 l 1203 0 l 981 0 l 750 763 l 518 0 l 296 0 l 25 1013 l 244 1013 l 415 288 l 638 1013 l 861 1013 l 1083 288 l 1256 1013 l 1474 1013 "}}, familyName: 'Helvetiker', ascender: 1189, descender: -334, underlinePosition: -100, underlineThickness: 50, boundingBox: { yMin: -334, xMin: -111, yMax: 1189, xMax: 1672 }, resolution: 1000 };

export class LetterHunt {
  // where: { terrain, lifts, onCollect(index, isNew, foundCount) }
  constructor(scene, terrain, lifts, opts = {}) {
    this.scene = scene; this.terrain = terrain; this.lifts = lifts; this.onCollect = opts.onCollect || null;
    this.found = new Set();
    try { for (const i of JSON.parse(localStorage.getItem(KEY) || '[]')) if (i >= 0 && i < WORD.length) this.found.add(i); } catch {}
    this.spots = this._spots();
    this.time = 0;
    this._build();
  }

  get count() { return this.found.size; }
  get done() { return this.found.size >= WORD.length; }

  // ---------- where the letters are ----------
  _spots() {
    const T = this.terrain, mine = T.mine, h = (x, z) => T.heightAt(x, z);
    const at = (x, z, up = 1.8) => ({ x, z, y: h(x, z) + up });
    // a spot in the air off a kicker's lip, d metres past it and `up` above the lip
    const offKicker = (run, nearZ, d, up) => {
      let best = null;
      for (const k of T.kickers) if (k.run === run && (!best || Math.abs(k.z - nearZ) < Math.abs(best.z - nearZ))) best = k;
      const lipY = best.baseH + best.profile(best.len - 0.01), lx = best.x + best.dx * best.len, lz = best.z + best.dz * best.len;
      return { x: lx + best.dx * d, z: lz + best.dz * d, y: lipY + up };
    };
    const S = [];
    // S: Main Street, right below the summit (in view as you set off: the first one shows how it works)
    { const a = T.runById.main.at(64); S.push({ ...at(a.x, a.z), hint: 'Main Street, just below the summit' }); }
    // N: in the air off the Long Haul kicker
    S.push({ ...offKicker('long', -300, 5, 2.0), hint: 'Off the kicker on Long Haul' });
    // O: deep in the Ice Cave (fall through the first shaft in the Mines, or climb in from its mouth)
    { const c = mine.cave, s = 0.44 * c.L, [x, z] = c.point(s, 0); S.push({ x, z, y: c.floorAt(s) + 2.0, under: 'cave', hint: 'The Ice Cave' }); }
    // W: the bottom of the backcountry (only a snowmobile or the helicopter gets you back out)
    {
      let lo = null;
      for (let x = 470; x <= 780; x += 10) for (let z = -1320; z <= -1100; z += 10) { const y = h(x, z); if (!lo || y < lo.y) lo = { x, z, y }; }
      S.push({ ...at(lo.x, lo.z), hint: 'The bottom of the backcountry' });
    }
    // R: on the Summit Express cable near the bottom: launch off the XL kicker under it holding grind, catch the
    // cable and grind it down. Only counts while you're grinding the cable.
    {
      const L = this.lifts[0], [kx, kz, tx, tz] = LIFT_KICKER, line = L.downLine;
      const want = { x: kx + tx * 30, z: kz + tz * 30 };
      let b = 0;
      for (let i = 1; i < line.length; i++) if (Math.hypot(line[i].x - want.x, line[i].z - want.z) < Math.hypot(line[b].x - want.x, line[b].z - want.z)) b = i;
      S.push({ x: line[b].x, z: line[b].z, y: line[b].y + 0.9, r: 2.6, cable: true, hint: 'On the Summit Express cable' });
    }
    // U: over the halfpipe wall: air out of the pipe to get it
    {
      const P = T.pipe, u = 0.42 * P.L, l = PIPE.fw + PIPE.wallW + 0.2;
      const x = P.ox + P.ax * u + P.cx * l, z = P.oz + P.az * u + P.cz * l;
      S.push({ x, z, y: h(x, z) + 2.6, hint: 'The halfpipe' });
    }
    // N: the Mines, in the Pillar Hall
    { const c = mine.main, s = 880, [x, z] = c.point(s, -3); S.push({ x, z, y: c.floorAt(s) + 1.8, under: 'mine', hint: 'The Mines' }); }
    // N: in the air off the XL jump in The Yard
    S.push({ ...offKicker('park', -677, 6, 2.4), hint: 'Off the XL jump in The Yard' });
    // E: off the cliff on Rocky Chute
    {
      // (the edge is about 2 m above the cliff's mark; a few metres out, about 2 m below edge height: you're already dropping)
      const run = T.runById.chute, sC = run.sAtZ(-560), edge = run.at(sC - 2), a = run.at(sC + 5);
      S.push({ x: a.x, z: a.z, y: h(edge.x, edge.z) - 1.7, hint: 'Off the cliff on Rocky Chute' });
    }
    // R: the top of a backcountry peak (helicopter and wingsuit, or a snowmobile that can climb)
    {
      let hi = null;
      for (let x = 625; x <= 745; x += 5) for (let z = -360; z <= -240; z += 5) { const y = h(x, z); if (!hi || y > hi.y) hi = { x, z, y }; }
      S.push({ ...at(hi.x, hi.z, 2.2), r: 3.5, hint: 'The top of a backcountry peak' });
    }
    return S;
  }

  // ---------- the floating letters ----------
  _build() {
    const font = new Font(FONT);
    const mat = new THREE.MeshStandardMaterial({ color: 0xffd21f, emissive: 0xffa800, emissiveIntensity: 0.75, metalness: 0.25, roughness: 0.35 });
    const glowTex = (() => {
      const c = document.createElement('canvas'); c.width = c.height = 64;
      const g = c.getContext('2d'), grd = g.createRadialGradient(32, 32, 2, 32, 32, 32);
      grd.addColorStop(0, 'rgba(255,220,80,0.9)'); grd.addColorStop(0.4, 'rgba(255,200,40,0.35)'); grd.addColorStop(1, 'rgba(255,190,0,0)');
      g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
      return new THREE.CanvasTexture(c);
    })();
    const geos = {};
    this.items = this.spots.map((sp, i) => {
      const ch = WORD[i];
      let geo = geos[ch];
      if (!geo) {
        geo = geos[ch] = new TextGeometry(ch, { font, size: 1.7, depth: 0.32, curveSegments: 6, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 2 });
        geo.center();
      }
      const group = new THREE.Group();
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = false;
      group.add(mesh);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: true }));
      glow.scale.setScalar(4.2);
      group.add(glow);
      group.position.set(sp.x, sp.y, sp.z);
      group.visible = !this.found.has(i);
      this.scene.add(group);
      return { i, ch, sp, group, mesh, pop: 0 };
    });
  }

  // reset: put every letter back (from the menu, for testing; not used in play)
  reset() {
    this.found.clear(); this._save();
    for (const it of this.items) { it.group.visible = true; it.pop = 0; it.group.scale.setScalar(1); }
  }

  _save() { try { localStorage.setItem(KEY, JSON.stringify([...this.found])); } catch {} }

  // every frame. pos: the player's feet (null when they can't collect: menu, lift, helicopter, replays);
  // onCable: grinding a chairlift cable
  update(dt, camPos, pos, onCable = false) {
    this.time += dt;
    for (const it of this.items) {
      if (it.pop > 0) {            // collected: a quick swell and vanish
        it.pop += dt;
        const k = it.pop / 0.45;
        it.group.scale.setScalar(1 + k * 1.2);
        it.mesh.material = it.fadeMat || (it.fadeMat = it.mesh.material.clone());
        it.fadeMat.transparent = true; it.fadeMat.opacity = Math.max(0, 1 - k);
        if (k >= 1) { it.group.visible = false; it.pop = 0; }
        continue;
      }
      if (!it.group.visible) continue;
      const sp = it.sp;
      const far = camPos.distanceToSquared(it.group.position) > 900 * 900;
      if (!far) {
        it.mesh.rotation.y = this.time * 1.6 + it.i;
        it.group.position.y = sp.y + Math.sin(this.time * 2 + it.i * 1.7) * 0.18;
      }
      if (!pos || (sp.cable && !onCable)) continue;
      const r = sp.r || 2.3, dx = pos.x - sp.x, dy = pos.y + 0.9 - sp.y, dz = pos.z - sp.z;
      if (dx * dx + dy * dy + dz * dz < r * r) this.collect(it.i);
    }
  }

  // The compass: where to head for the nearest letter not found yet -> { x, z, d, hint } or null (all found).
  // Underground letters point at the way in until you're in there: the Mines' mouth, then (for the Ice Cave)
  // the first shaft, which you drop into.
  guide(pos) {
    const mine = this.terrain.mine, U = mine && mine.locate(pos);
    let best = null;
    for (const it of this.items) {
      if (this.found.has(it.i) || it.pop > 0) continue;
      const sp = it.sp;
      let x = sp.x, z = sp.z, hint = sp.hint;
      if (sp.under && mine) {
        const inCave = U && U.c === mine.cave, inMain = U && U.c === mine.main;
        if (sp.under === 'cave' && !inCave) {
          const g = mine.main.gaps.find(g => g.cave);
          if (inMain) { [x, z] = mine.main.point(g.s + g.w / 2); hint = 'Drop into the first shaft'; }
          else { [x, z] = mine.main.point(0); hint = 'The Ice Cave: go in the Mines, drop into the first shaft'; }
        } else if (sp.under === 'mine' && !U) { [x, z] = mine.main.point(0); hint = 'In the Mines: find the way in'; }
      }
      const d = Math.hypot(x - pos.x, z - pos.z) + (sp.under && !U ? 150 : 0);   // (underground ones take longer to reach)
      if (!best || d < best.rank) best = { x, z, d: Math.hypot(x - pos.x, z - pos.z), rank: d, hint };
    }
    return best;
  }

  collect(i) {
    const it = this.items[i];
    if (!it || !it.group.visible || it.pop > 0) return;
    it.pop = 0.0001;
    const isNew = !this.found.has(i);
    this.found.add(i); this._save();
    if (this.onCollect) this.onCollect(i, isNew, this.found.size);
  }
}

// ---------- the word on screen ----------
// A small tracker in the corner while you ride, and the big word when you collect a letter (or start out).
export class LetterHud {
  constructor() {
    const mk = (id) => { const d = document.createElement('div'); d.id = id; d.className = 'hidden'; document.body.appendChild(d); return d; };
    this.mini = mk('letters-mini');
    this.big = mk('letters-big');
    this.bigT = 0;
  }

  _word(found, fresh = -1) {
    let h = '';
    for (let i = 0; i < WORD.length; i++) {
      h += `<span class="lt${found.has(i) ? ' got' : ''}${i === fresh ? ' fresh' : ''}">${WORD[i]}</span>`;
      if (i === SPACE_AFTER) h += '<span class="gap"></span>';
    }
    return h;
  }

  // the corner tracker (hidden when every letter is found, off the slopes, or while the big word is up)
  // `guide` (from LetterHunt.guide) and `ang` (radians, 0 = straight ahead on screen, + = to the right) aim the compass
  setMini(found, show, guide = null, ang = 0) {
    const on = show && found.size < WORD.length && this.bigT <= 0;
    this.mini.classList.toggle('hidden', !on);
    if (!on) return;
    if (!this.built) {
      this.mini.innerHTML = '<div class="word"></div><small></small><div class="cmp"><span class="arr">➤</span><span class="dist"></span><div class="where"></div></div>';
      [this.mWord, this.mCount, this.mCmp] = this.mini.children;
      [this.mArr, this.mDist, this.mWhere] = this.mCmp.children;
      this.built = true;
    }
    const word = this._word(found);
    if (this.mWord.innerHTML !== word) this.mWord.innerHTML = word;
    const cnt = `${found.size} / ${WORD.length}`;
    if (this.mCount.textContent !== cnt) this.mCount.textContent = cnt;
    this.mCmp.style.display = guide ? '' : 'none';
    if (!guide) return;
    this.mArr.style.transform = `rotate(${(ang * 180 / Math.PI - 90).toFixed(1)}deg)`;     // (➤ points right: -90 makes it point up)
    const dist = guide.d < 15 ? 'here!' : `${Math.round(guide.d)} m`;
    if (this.mDist.textContent !== dist) this.mDist.textContent = dist;
    if (this.mWhere.textContent !== guide.hint) this.mWhere.textContent = guide.hint;
  }

  // the big word: caption under it, `fresh` is the letter that just dropped into its slot
  show(found, fresh, caption, secs = 3.6) {
    this.big.innerHTML = `<div class="word">${this._word(found, fresh)}</div><div class="cap">${caption}</div>`;
    this.big.classList.remove('hidden', 'out');
    void this.big.offsetWidth;
    this.big.classList.add('in');
    this.bigT = secs;
  }

  hide() { this.bigT = 0; this.big.classList.add('hidden'); }

  update(dt) {
    if (this.bigT <= 0) return;
    this.bigT -= dt;
    if (this.bigT < 0.4) this.big.classList.add('out');
    if (this.bigT <= 0) this.big.classList.add('hidden');
  }
}
