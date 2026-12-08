// Finding your friends on the mountain: each friend in your room gets a small label with their name and
// how far away they are. If they're in view (but too far to read their name tag) it sits over them; if
// they're off screen or behind you, it waits at the edge of the screen with an arrow pointing their way.
//
//   const marks = new FriendMarkers(document.body);
//   marks.update(camera, myPos, ride.friends, show)   // every frame
import * as THREE from 'three';

const NEAR = 30;          // m: closer than this their own name tag is enough
const EDGE = 0.86;        // how far toward the screen edge the off-screen labels sit (NDC)

export class FriendMarkers {
  constructor(parent) {
    this.el = document.createElement('div');
    this.el.id = 'friend-marks';
    parent.appendChild(this.el);
    this.tags = new Map();         // friend id -> element
    this._v = new THREE.Vector3();
  }

  _tag(f) {
    let t = this.tags.get(f.id);
    if (!t) {
      t = document.createElement('div'); t.className = 'fmark';
      t.innerHTML = '<span class="fm-arrow">▲</span><span class="fm-dot"></span><b></b><span class="fm-d"></span>';
      this.el.appendChild(t); this.tags.set(f.id, t);
    }
    return t;
  }

  update(camera, myPos, friends, show) {
    const seen = new Set();
    if (show) {
      const W = window.innerWidth, H = window.innerHeight;
      for (const f of friends.values()) {
        if (f.off || !f.snaps || !f.snaps.length) continue;
        const p = f.rider.root.position;
        const d = Math.hypot(p.x - myPos.x, p.y - myPos.y, p.z - myPos.z);
        // in camera space: z < 0 is in front of you
        const v = this._v.set(p.x, p.y + 2, p.z).applyMatrix4(camera.matrixWorldInverse);
        const front = v.z < -0.1;
        let nx = 0, ny = 0, on = false;
        if (front) {
          v.applyMatrix4(camera.projectionMatrix);
          nx = v.x; ny = v.y;
          on = Math.abs(nx) < EDGE && Math.abs(ny) < EDGE;
        }
        if (on && d < NEAR) continue;                      // close by and in view: their name tag shows
        seen.add(f.id);
        const t = this._tag(f);
        let ang = 0;
        if (!front) {
          // behind you: along the bottom, toward the side they're on, arrow pointing back
          nx = Math.max(-1, Math.min(1, v.x / (Math.abs(v.z) * 0.6 + 1))) * 0.7; ny = -0.74;
          ang = Math.atan2(nx * 0.5, -1);
        } else if (!on) {
          // off to a side: pin to the screen edge in their direction
          const k = EDGE / Math.max(Math.abs(nx), Math.abs(ny), 1e-6);
          nx *= k; ny *= k;
          ang = Math.atan2(nx, ny);                          // 0 = up
        }
        t.classList.toggle('edge', !on);
        t.classList.toggle('it', !!f.isIt);
        const x = (nx + 1) / 2 * W, y = (1 - ny) / 2 * H;
        t.style.transform = `translate(${x.toFixed(0)}px, ${y.toFixed(0)}px) translate(-50%, -50%)`;
        t.children[0].style.transform = `rotate(${ang.toFixed(2)}rad)`;
        t.children[1].style.background = f.color || '#fff';
        if (t.children[2].textContent !== f.name) t.children[2].textContent = f.name;
        const dt = d < 1000 ? `${Math.round(d)} m` : `${(d / 1000).toFixed(1)} km`;
        if (t.children[3].textContent !== dt) t.children[3].textContent = dt;
        t.style.display = '';
      }
    }
    for (const [id, t] of this.tags) if (!seen.has(id)) t.style.display = 'none';
  }
}
