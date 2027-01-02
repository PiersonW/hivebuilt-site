// "‹ HiveBuilt" button in the web games: the way back to hivebuilt.dev. visits.js loads this on every page of the site; it
// only does something on the games listed here. It shows on a game's menus and pause screen, never while playing.
// Thunder Trails, Rapids and Pods are not listed: they have their own "Back to HiveBuilt" in their menus.
// menu: what is on screen when a menu is up. at: a corner that is free there (tl, tr, bl, br). css: small moves.
// always: games with no menu to go back to. There it is always up, and asks for a second tap.
(() => {
  const GAMES = {
    'between-ticks': { menu: '#title' }, 'big-drop': { menu: '#menu, #end, #held' }, 'canyon-strike': { menu: '#panel', at: 'tr' }, 'car-world': { menu: '#start', always: 1, css: 'top:148px;' }, 'fairy-finders': { menu: '#menu > *', at: 'tr' },
    'house-track': { menu: '#menu, #end' }, jitterbug: { menu: '#panel', at: 'tr' }, 'open-wide': { menu: '#menu' }, 'pop-and-glow': { menu: '#menu' }, 'pour-and-polish': { menu: '#home' }, 'reef-runner': { menu: '#panel, #titlecard', at: 'tr' },
    'shrink-explorer': { menu: '#panel, #titlecard', at: 'tr' }, 'snow-game': { menu: '#menu', at: 'br' }, 'sprinkle-racing': { menu: 'body.menu' }, squeaky: { menu: '#menu.home' },
    'street-thunder': { menu: '#title, #pause' }, 'sum-storm': { menu: '#ui:not(.help)' }, 'vault-runner': { menu: '#ov' },
  };
  const g = GAMES[location.pathname.split('/')[1]]; if (!g || document.getElementById('hb-home')) return;
  const a = document.createElement('a'), at = g.at || 'tl', side = { l: 'left', r: 'right' }[at[1]], end = { t: 'top', b: 'bottom' }[at[0]];
  a.id = 'hb-home'; a.href = '/'; a.textContent = '‹ HiveBuilt';
  a.style.cssText = `position:fixed;${end}:max(12px,env(safe-area-inset-${end}));${side}:max(12px,env(safe-area-inset-${side}));z-index:2147483000;display:none;padding:9px 14px;border-radius:999px;background:rgba(15,18,26,.72);color:#fff;font:700 15px/1.2 system-ui,-apple-system,"Segoe UI",sans-serif;text-decoration:none;letter-spacing:0;text-transform:none;text-shadow:none;cursor:pointer;touch-action:manipulation;-webkit-user-select:none;user-select:none;${g.css || ''}`;
  const seen = (e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).opacity > .05;
  let sure = 0; const menu = () => [...document.querySelectorAll(g.menu)].some(seen);
  const look = () => { const m = menu(); a.style.display = m || g.always ? 'block' : 'none'; if (sure && performance.now() - sure > 4000) sure = 0; a.textContent = sure ? 'Leave the game? Tap again' : '‹ HiveBuilt'; };
  // the games listen for presses on the whole page: a press here is not one of theirs
  for (const n of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend']) a.addEventListener(n, (e) => e.stopPropagation(), { passive: true });
  a.addEventListener('click', (e) => { e.stopPropagation(); if (g.always && !menu() && !sure) { e.preventDefault(); sure = performance.now(); look(); } });
  document.body.append(a); look(); setInterval(look, 250);
})();
