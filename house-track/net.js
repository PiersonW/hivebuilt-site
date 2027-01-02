// Rooms for two racers, with a 4 letter code. Supabase Realtime broadcast + presence, the same way the other games do it:
// nothing is stored and there are no database tables. Gives the game one call, siteRoom.join(name), and each racer's latest facts.
self.siteRoom = (() => {
  const URL = 'https://gsgnwlbykdgdzqijocot.supabase.co';
  // the project's public key (already inside Road Rivals and Snow Runner); it opens nothing private
  const KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdzZ253bGJ5a2RnZHpxaWpvY290Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQxMTQ2NTYsImV4cCI6MjEwOTY5MDY1Nn0.lTebHLjVVjmVd_h2tvo6lF8ARPFCR-cuKareLSHjk1A';
  let client;
  return { async join(name) {
    const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.47.10/+esm');
    client ||= createClient(URL, KEY, { realtime: { params: { eventsPerSecond: 40 } } });
    const id = Math.random().toString(36).slice(2, 10), said = {}, subs = []; let here = [], mine = {}, up = false, gone = false, late = 0;
    const ch = client.channel('housetrack:' + name, { config: { broadcast: { self: false }, presence: { key: id } } });
    const tell = () => { if (!gone) { const peers = [{ peer: id, sameTab: true, presence: mine }, ...here.filter((k) => said[k]).map((k) => ({ peer: k, sameTab: false, presence: said[k] }))]; subs.forEach((f) => f({ peers })); } };
    const say = () => { clearTimeout(late); late = 0; if (up && !gone) ch.send({ type: 'broadcast', event: 'me', payload: { from: id, me: mine } }); };
    ch.on('presence', { event: 'sync' }, () => { const was = here; here = Object.keys(ch.presenceState()).filter((k) => k !== id); if (here.some((k) => !was.includes(k))) say(); tell(); });
    ch.on('broadcast', { event: 'me' }, ({ payload: p }) => { if (p && typeof p.from === 'string' && p.me && typeof p.me === 'object') { said[p.from] = p.me; tell(); } });
    const leave = async () => { if (gone) return; gone = true; up = false; clearInterval(beat); clearTimeout(late); try { await ch.untrack(); await client.removeChannel(ch); } catch { /* already gone */ } };
    const beat = setInterval(say, 1000); // messages can get lost: say it again now and then
    try { await new Promise((ok, no) => { const t = setTimeout(() => no(new Error('timeout')), 10000); ch.subscribe(async (s) => { if (gone) return; if (s === 'SUBSCRIBED') { clearTimeout(t); up = true; await ch.track({ at: Date.now() }); say(); ok(); } else { up = false; if (s !== 'CLOSED') { clearTimeout(t); no(new Error(s)); } } }); }); }
    catch (e) { leave(); throw e; }
    return { async presence(x) { mine = { ...mine, ...x }; late ||= setTimeout(say, 15); tell(); }, onPeers(f) { subs.push(f); setTimeout(tell); }, leave };
  } };
})();
