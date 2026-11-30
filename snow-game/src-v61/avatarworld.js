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

/** { name, model (blob: URL of a .glb), portrait (PNG data URL), hubUrl } or null. */
export async function plazaPlayer() {
  let ticket = location.hash.includes('aw=');
  try { ticket = ticket || !!sessionStorage.getItem('avatar-world-ticket:snow-game'); } catch {}
  if (!ticket) return null;
  try {
    const AW = await import(/* @vite-ignore */ sdkUrl());
    const p = await AW.getPlayer({ gameId: 'snow-game' });
    if (!p) return null;
    return { name: p.name, model: await p.avatarUrl('lowpoly'), portrait: p.portrait(96), hubUrl: AW.hubUrl };
  } catch (e) {
    console.warn('Avatar World: riding as a regular character', e);
    return null;
  }
}
