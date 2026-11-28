// The riders you can be: eight 3D models (four men, four women), each with their own outfit and board
// colours. (The beanie code below is only for the built-in fallback rider.) In a room or a race no two riders wear the same one: whoever joined first keeps
// theirs, and anyone else with it is moved to the next free one (see freeCharacter).
import * as THREE from 'three';
import { useModel } from './skinrig.js';

// Every rider is a 3D model in assets/characters (same skeleton, see skinrig.js). The colours are each
// model's own, used for its board and the menu dots, and for the built-in rider shown if a model can't load.
const M = (f) => 'assets/characters/' + f + '.glb';
export const CHARACTERS = [
  { id: 'alpine',   name: 'Alpine',   model: M('male_alpine_red'),   jacket: 0xd33c35, pants: 0x3c424d, hat: 'helmet', hatColor: 0x50555d, skin: 0xd1a481, board: 0x90242c, top: 0xf1d350, accent: 0xf1d350, glove: 0x2c2f33, lens: 0xd38435 },
  { id: 'berry',    name: 'Berry',    model: M('female_berry'),      jacket: 0xc24281, pants: 0x483c59, hat: 'helmet', hatColor: 0xf1e8e6, skin: 0xdaaf93, board: 0x8b2c59, top: 0xf9c4d7, accent: 0xf9c4d7, glove: 0x2c2f33, lens: 0x9961c0 },
  { id: 'glacier',  name: 'Glacier',  model: M('male_glacier_blue'), jacket: 0x3c76d3, pants: 0x656f7c, hat: 'helmet', hatColor: 0xe1e6eb, skin: 0xaf8665, board: 0x2c4b95, top: 0xedf1f6, accent: 0xedf1f6, glove: 0x2c2f33, lens: 0x59b8d7 },
  { id: 'lavender', name: 'Lavender', model: M('female_lavender'),   jacket: 0xa481d6, pants: 0x596181, hat: 'helmet', hatColor: 0xeaedf6, skin: 0xb88e6f, board: 0x7355a0, top: 0xd3f3eb, accent: 0xd3f3eb, glove: 0x2c2f33, lens: 0x50b5c5 },
  { id: 'teal',     name: 'Teal',     model: M('teal_rider'),        jacket: 0x35999e, pants: 0x424b61, hat: 'helmet', hatColor: 0xebe6d4, skin: 0xd1a481, board: 0x2c797e, top: 0xd3eb2c, accent: 0xd3eb2c, glove: 0x2c2f33, lens: 0x35a6d7 },
  { id: 'sunset',   name: 'Sunset',   model: M('female_sunset'),     jacket: 0xeb814b, pants: 0x4d5561, hat: 'helmet', hatColor: 0x61656f, skin: 0xe5c0a2, board: 0xac502c, top: 0xf9de8b, accent: 0xf9de8b, glove: 0x2c2f33, lens: 0xc86184 },
  { id: 'forest',   name: 'Forest',   model: M('male_forest'),       jacket: 0x48905b, pants: 0x846f57, hat: 'helmet', hatColor: 0x575d55, skin: 0xe1ba99, board: 0x2c653f, top: 0xf39938, accent: 0xf39938, glove: 0x2c2f33, lens: 0xb38645 },
  { id: 'mint',     name: 'Mint',     model: M('female_ice_mint'),   jacket: 0x81d6bd, pants: 0x50737e, hat: 'helmet', hatColor: 0xf3f5f0, skin: 0xcb9e7e, board: 0x489986, top: 0xf6f0b5, accent: 0xf6f0b5, glove: 0x2c2f33, lens: 0x458ecb },
];
// the riders before the models (saved picks, or friends on an old page): the closest new one
const OLD = { blaze: 'sunset', frost: 'glacier', pine: 'forest', ruby: 'alpine', violet: 'lavender', sunny: 'mint', midnight: 'teal', coral: 'berry' };
export const CHAR_BY_ID = Object.fromEntries(CHARACTERS.map(c => [c.id, c]));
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
