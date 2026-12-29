// What the game remembers between visits (this browser only).
import { BASIC } from './pod.js?v=1ae6d27';
const KEY = 'thunderPods1', A = ['Dusty', 'Rusty', 'Turbo', 'Lucky', 'Wild', 'Iron', 'Copper', 'Midnight', 'Rapid', 'Desert', 'Redwood', 'Thunder', 'Sunny', 'Cosmic'], B = ['Falcon', 'Coyote', 'Badger', 'Comet', 'Raven', 'Cougar', 'Hornet', 'Marmot', 'Condor', 'Jackrabbit', 'Bison', 'Lizard'], pick = (l) => l[Math.floor(Math.random() * l.length)];
export const callsign = () => pick(A) + ' ' + pick(B);
const NEW = { track: 'redrock', cls: 0, view: 0, laps: 3, sound: 1, music: 1, help: 1, gas: 0, name: '', call: '', credits: 0, look: structuredClone(BASIC), own: { e: [0, 1], c: [0, 1], f: [0, 1] }, wins: 0, races: 0, beat: [0, 0, 0], best: {}, seen: 0 };
let s = {}; try { s = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch {}
export const S = { ...structuredClone(NEW), ...s }; if (!S.call) S.call = callsign();
export const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
export const wipe = () => { try { localStorage.removeItem(KEY); } catch {} location.reload(); };
