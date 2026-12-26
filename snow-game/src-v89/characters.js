// The riders you can be: eight 3D models made in Meshy from the concept art (four men, four women), each with their own outfit and
// board colours. (The beanie code below is only for the built-in fallback rider.) In a room or a race no two riders wear the same one: whoever joined first keeps
// theirs, and anyone else with it is moved to the next free one (see freeCharacter).
import * as THREE from 'three';
import { useModel } from './skinrig.js';

// Every rider is a 3D model in assets/characters (same skeleton, see skinrig.js). The colours are each
// model's own, used for its board and the menu dots, and for the built-in rider shown if a model can't load.
const M = (f) => 'assets/characters/' + f + '.glb';
export const CHARACTERS = [
  { id: 'summit',    name: 'Summit',    model: M('sentinel'), jacket: 0x1e5d6b, pants: 0x262a33, hat: 'helmet', hatColor: 0xe4e4e4, skin: 0xd1a481, board: 0x0f3a48, top: 0xed811f, accent: 0xed811f, glove: 0x22262c, lens: 0x258ac1 },
  { id: 'ember',     name: 'Ember',     model: M('ember'), jacket: 0x7a1f3d, pants: 0x2a2a33, hat: 'helmet', hatColor: 0xe9e3da, skin: 0xd1a481, board: 0x75273d, top: 0xd5839a, accent: 0xd5839a, glove: 0x22262c, lens: 0xc9749c },
  { id: 'avalanche', name: 'Avalanche', model: M('avalanche'), jacket: 0xc8332c, pants: 0x1c1d22, hat: 'helmet', hatColor: 0x343840, skin: 0xd1a481, board: 0x85221e, top: 0xe2a43b, accent: 0xe2a43b, glove: 0x22262c, lens: 0xd99336 },
  { id: 'aurora',    name: 'Aurora',    model: M('aurora'),                   jacket: 0x9678bf, pants: 0x292d4a, hat: 'helmet', hatColor: 0x222429, skin: 0xd1a481, board: 0x775e98, top: 0xbde1d7, accent: 0xbde1d7, glove: 0x22262c, lens: 0x6e98d9 },
  { id: 'glacier',   name: 'Glacier',   model: M('glacier'), jacket: 0x1f4fbf, pants: 0x6b7685, hat: 'helmet', hatColor: 0xaabac8, skin: 0xd1a481, board: 0x1a4a99, top: 0xcbd6e1, accent: 0xcbd6e1, glove: 0x22262c, lens: 0x447da8 },
  { id: 'solstice',  name: 'Solstice',  model: M('solstice'), jacket: 0xf2b21b, pants: 0x1f2024, hat: 'helmet', hatColor: 0x686c73, skin: 0xd1a481, board: 0xab7f1e, top: 0xe6e1d7, accent: 0xe6e1d7, glove: 0x22262c, lens: 0xd99336 },
  { id: 'timber',    name: 'Timber',    model: M('timber'), jacket: 0x2f4a2a, pants: 0xb5946a, hat: 'helmet', hatColor: 0x24282b, skin: 0xd1a481, board: 0x27412f, top: 0xd6c5a4, accent: 0xd6c5a4, glove: 0x22262c, lens: 0xd99336 },
  { id: 'frost',     name: 'Frost',     model: M('frost'),                    jacket: 0x8fae94, pants: 0x2f5552, hat: 'helmet', hatColor: 0xf2f3f4, skin: 0xd1a481, board: 0x659083, top: 0xe5dfcf, accent: 0xe5dfcf, glove: 0x22262c, lens: 0x258ac1 },
];
// earlier riders (saved picks, or friends on an old page): the closest current one
const OLD = { alpine: 'avalanche', berry: 'ember', lavender: 'aurora', teal: 'summit', sunset: 'solstice', forest: 'timber', mint: 'frost',
  blaze: 'solstice', pine: 'timber', ruby: 'avalanche', violet: 'aurora', sunny: 'solstice', midnight: 'summit', coral: 'ember' };
export const CHAR_BY_ID = Object.fromEntries(CHARACTERS.map(c => [c.id, c]));

// Your Avatar World character (avatarworld.js), added as one more rider in the picker so you can still
// switch to the others. Its id includes your name, so a friend's plaza character never shows up as yours:
// it's built from the look they share (addFamilyCharacter), or falls back to the first rider like any unknown id.
export const isPlazaChar = (id) => typeof id === 'string' && id.startsWith('plaza-');
// A family member's plaza character (built from the look they share in your party): known by its id so
// they ride as themselves, but not added to your picker.
export function addFamilyCharacter(id, name, model) {
  if (!isPlazaChar(id) || CHAR_BY_ID[id]) return;
  CHAR_BY_ID[id] = { ...CHARACTERS[0], id, name: name || 'Family', model, plaza: true };
}
export function addPlazaCharacter(p) {
  const id = 'plaza-' + (p.name || 'you').toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 16);
  if (CHAR_BY_ID[id]) return id;
  const c = { ...CHARACTERS[0], id, name: p.name || 'You', model: p.model, plaza: true };
  CHARACTERS.push(c);
  CHAR_BY_ID[id] = c;
  return id;
}
export const charOf = (id) => CHAR_BY_ID[OLD[id] || id] || CHARACTERS[0];
export const cssColor = (hex) => '#' + hex.toString(16).padStart(6, '0');

// Dress a rider (rider.js) as a character.
export function applyLook(r, id) {
  const c = charOf(id), M = r.mats;
  if (r.lookId === c.id) return;
  r.lookId = c.id;
  M.jacket.color.setHex(c.jacket); M.pants.color.setHex(c.pants); M.skin.color.setHex(c.skin);
  M.helmet.color.setHex(c.hatColor); M.helmet.roughness = c.hat === 'beanie' ? 0.95 : 0.3;
  M.board.color.setHex(c.board); M.ski.color.setHex(c.board);
  M.boardTop.color.setHex(c.top).lerp(new THREE.Color(1, 1, 1), 0.45);
  M.accent.color.setHex(c.accent); M.glove.color.setHex(c.glove);
  M.lens.color.setHex(c.lens); M.lens.emissive.setHex(c.lens).multiplyScalar(0.18);
  // beanie: a taller knit cap with a folded cuff and a pom instead of the helmet and its strap
  if (!r.beanie) {
    const knit = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 });
    const g = new THREE.Group();
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.176, 0.176, 0.06, 18, 1, true), knit); cuff.position.y = 0.03; cuff.material.side = THREE.DoubleSide;
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), knit); pom.position.y = 0.2;
    g.add(cuff, pom); r.helmet.add(g);
    r.beanie = g; r.beanieMat = knit;
  }
  const beanie = c.hat === 'beanie';
  r.beanie.visible = beanie;
  r.beanieMat.color.setHex(0xf4f4f4);
  r.helmet.scale.set(1, beanie ? 1.18 : 1, 1);
  if (r.helmetStrap) r.helmetStrap.visible = !beanie;
  // a model character: shown once its file has loaded (the built-in rider above stands in until then,
  // and for good if it can't load)
  useModel(r, c.model || null);
}

// The first character nobody else is using (`taken` = ids), starting from the one you want.
export function freeCharacter(want, taken) {
  if (!taken.has(want)) return want;
  const i = Math.max(0, CHARACTERS.findIndex(c => c.id === want));
  for (let k = 1; k <= CHARACTERS.length; k++) { const c = CHARACTERS[(i + k) % CHARACTERS.length]; if (!taken.has(c.id)) return c.id; }
  return want;
}
