// Avatar World: if you walked in through the Snow Game door in the family plaza (the address ends in
// #aw=…), ride as your own plaza character, and your name fills in. Everyone else plays exactly as before:
// the plaza's SDK is only loaded when there's a ticket, and only from a fixed address.
const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);
const LOCAL_HUB = /^http:\/\/(localhost|127\.0\.0\.1):\d+$/;

function sdkUrl() {
  if (!LOCAL) return 'https://hivebuilt.dev/world/sdk/v0.js';
  // testing on this Mac: the plaza says which local port it runs on
  const hub = new URLSearchParams(location.hash.slice(1)).get('awhub');
  let saved = null;
  try { saved = sessionStorage.getItem('avatar-world-hub'); } catch {}
  const h = hub && LOCAL_HUB.test(hub) ? hub : saved && LOCAL_HUB.test(saved) ? saved : 'http://localhost:5173';
  try { sessionStorage.setItem('avatar-world-hub', h); } catch {}
  return h + '/sdk/v0.js';
}

function hubBase() {
  if (!LOCAL) return 'https://hivebuilt.dev/world/';
  return sdkUrl().replace(/sdk\/v0\.js$/, '');
}

/** Came in through the plaza's Snow Game door (a ticket now or earlier in this tab). */
export function fromPlaza() {
  if (location.hash.includes('aw=')) return true;
  try { return !!sessionStorage.getItem('avatar-world-ticket:snow-game'); } catch { return false; }
}

/**
 * What you picked at the rider desk in the plaza's Snow Game building (#awsg=sport.stance.rider),
 * read once when you arrive: { sport: 'board'|'ski', regular, char } or null. char 'plaza' = your
 * plaza character.
 */
export function plazaChoices() {
  const h = new URLSearchParams(location.hash.slice(1));
  const v = h.get('awsg');
  if (!v) return null;
  h.delete('awsg');
  const rest = h.toString();
  history.replaceState(history.state, '', location.pathname + location.search + (rest ? '#' + rest : ''));
  const [sport, stance, char] = v.split('.');
  return {
    sport: sport === 'ski' ? 'ski' : 'board',
    regular: stance !== 'goofy',
    char: /^[a-z0-9-]{1,24}$/.test(char || '') ? char : 'plaza',
  };
}

/** Back through the plaza door: into the plaza's Snow Game building. */
export function plazaHomeUrl() { return hubBase() + '#from=snow-game'; }

/** { name, look, model (blob: URL of a .glb), portrait (PNG data URL), hubUrl } or null. */
export async function plazaPlayer() {
  let ticket = location.hash.includes('aw=');
  try { ticket = ticket || !!sessionStorage.getItem('avatar-world-ticket:snow-game'); } catch {}
  if (!ticket) return null;
  try {
    const AW = await import(/* @vite-ignore */ sdkUrl());
    const p = await AW.getPlayer({ gameId: 'snow-game' });
    if (!p) return null;
    return { name: p.name, look: p.look, model: await p.avatarUrl('lowpoly'), portrait: p.portrait(96), hubUrl: AW.hubUrl };
  } catch (e) {
    console.warn('Avatar World: riding as a regular character', e);
    return null;
  }
}

// ---- Your family's party
// Everyone who walks in from the same family plaza gets the same 10-letter party code (#awp=…), so the
// family rides together without typing a code. (The game's own codes are 4 letters, so nobody else can
// join it from the Join box.) Kept for this tab, so a reload goes back into the party.
const PARTY = /^[A-Z]{10}$/;
const PARTY_KEY = 'avatar-world-party:snow-game';
export const isFamilyParty = (code) => PARTY.test(code || '');
/** The family party code, or null. */
export function plazaParty() {
  const h = new URLSearchParams(location.hash.slice(1));
  const v = h.get('awp');
  if (v !== null) {
    h.delete('awp');
    const rest = h.toString();
    history.replaceState(history.state, '', location.pathname + location.search + (rest ? '#' + rest : ''));
    if (PARTY.test(v)) { try { sessionStorage.setItem(PARTY_KEY, v); } catch {} return v; }
  }
  try { const saved = sessionStorage.getItem(PARTY_KEY); return saved && PARTY.test(saved) ? saved : null; } catch { return null; }
}
/** You left the family party: don't put you back in it on a reload. */
export function forgetPlazaParty() { try { sessionStorage.removeItem(PARTY_KEY); } catch {} }

/** A family member's plaza character (from the look they share in the party): blob: URL of a .glb, or null. */
export async function lookModel(look) {
  try {
    const AW = await import(/* @vite-ignore */ sdkUrl());
    return AW.avatarUrlForLook ? await AW.avatarUrlForLook(look) : null;
  } catch (e) {
    console.warn('Avatar World: could not build a family character', e);
    return null;
  }
}
