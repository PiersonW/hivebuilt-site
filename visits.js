// Anonymous visit, play time and link click counter for hivebuilt.dev. What it sends is described on /privacy.html.
// Time only counts while the page is showing and someone used it (keys, mouse, touch, controller) in the last 2 minutes.
// To leave out your own device, open hivebuilt.dev/?mine=1 on it once (?mine=0 counts it again).
// Also puts the way back to hivebuilt.dev on the games' menus: every game page already has this script.
{ const s = document.createElement('script'); s.src = '/game-home.js'; s.async = true; document.head.append(s); }
(() => {
  if (location.hostname !== 'hivebuilt.dev') return;
  const API = 'https://gsgnwlbykdgdzqijocot.supabase.co/rest/v1/rpc/';
  const KEY = 'sb_publishable_5y3yZ1c5vZs6AH6dne0Hcw_btM-Yiek'; // public key: can only add to the count
  const q = new URLSearchParams(location.search);
  const get = (s, k) => { try { return s().getItem(k); } catch { return null; } };
  const set = (s, k, v) => { try { s().setItem(k, v); } catch { /* storage blocked */ } };
  const local = () => localStorage, tab = () => sessionStorage;
  if (q.has('mine')) {
    const mine = q.get('mine') !== '0';
    set(local, 'hb_mine', mine ? '1' : '0');
    alert(mine ? 'This device is no longer counted on hivebuilt.dev.' : 'This device is counted on hivebuilt.dev again.');
  }
  if (get(local, 'hb_mine') === '1' || navigator.webdriver || !window.crypto?.randomUUID) return;

  const page = location.pathname.replace(/index\.html$/, '').replace(/^\/|\/$/g, '').replace(/\//g, '-').toLowerCase() || 'home';
  let visitor = get(local, 'hb_visitor');
  if (!/^[0-9a-f-]{36}$/.test(visitor || '')) { visitor = crypto.randomUUID(); set(local, 'hb_visitor', visitor); }

  // A reload (games do this to update themselves) carries on the same visit.
  let visit = null, used = 0;
  try {
    const v = JSON.parse(get(tab, 'hb_visit:' + page));
    if (v && Date.now() - v.at < 30 * 60e3) { visit = v.id; used = v.used; }
  } catch { /* start a new one */ }
  visit ||= crypto.randomUUID();

  const ua = navigator.userAgent;
  const device = /Xbox/i.test(ua) ? 'xbox' : matchMedia('(pointer: coarse)').matches ? 'phone' : 'computer';
  let source = (q.get('from') || '').toLowerCase().replace(/[^a-z0-9._-]/g, '');
  if (!source) try { const h = new URL(document.referrer).hostname.replace(/^www\./, ''); source = h === location.hostname ? 'hivebuilt.dev' : h; } catch { /* no referrer */ }

  const post = (fn, data) => fetch(API + fn, { method: 'POST', keepalive: true, headers: { apikey: KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_visit: visit, p_visitor: visitor, p_page: page, ...data }) }).catch(() => {});

  // Which link was clicked, by its label ("Ping on the App Store").
  const click = (e) => {
    const a = e.type === 'auxclick' && e.button !== 1 ? null : e.target.closest?.('a[href]');
    const link = a && (a.getAttribute('aria-label') || a.textContent).replace(/\s+/g, ' ').trim().slice(0, 80);
    if (link) post('hb_click', { p_link: link });
  };
  addEventListener('click', click, true);
  addEventListener('auxclick', click, true); // middle click: open in a new tab

  let sent = -1;
  const send = () => {
    const s = Math.floor(used);
    set(tab, 'hb_visit:' + page, JSON.stringify({ id: visit, used, at: Date.now() }));
    if (s === sent) return;
    sent = s;
    post('hb_visit', { p_seconds: s, p_device: device, p_source: source.slice(0, 60) || 'direct' });
  };

  let touched = performance.now(), last = touched, lastSend = touched;
  const touch = () => { touched = performance.now(); };
  for (const e of ['pointerdown', 'pointermove', 'mousemove', 'touchstart', 'touchmove', 'keydown', 'wheel', 'scroll']) addEventListener(e, touch, { capture: true, passive: true });
  const padInUse = () => { try { return [...navigator.getGamepads()].some(p => p && (p.buttons.some(b => b.pressed) || p.axes.some(a => Math.abs(a) > 0.3))); } catch { return false; } };

  setInterval(() => {
    const now = performance.now(), dt = (now - last) / 1000;
    last = now;
    if (document.hidden) return;
    if (padInUse()) touch();
    if (now - touched < 120e3) used += Math.min(dt, 5); // a computer waking from sleep must not count as play
    if (now - lastSend >= 60e3) { lastSend = now; send(); }
  }, 1000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) send(); });
  addEventListener('pagehide', send);
  send();
})();
