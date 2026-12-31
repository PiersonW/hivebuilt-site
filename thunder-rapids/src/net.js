// Rooms for friends, with a 4 letter code. Messages only (Supabase Realtime broadcast + presence, the same way Snow Runner does it):
// nothing is stored and there are no database tables.
const URL = 'https://gsgnwlbykdgdzqijocot.supabase.co';
// the project's public key (already inside Road Rivals and Snow Runner); it opens nothing private
const KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdzZ253bGJ5a2RnZHpxaWpvY290Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQxMTQ2NTYsImV4cCI6MjEwOTY5MDY1Nn0.lTebHLjVVjmVd_h2tvo6lF8ARPFCR-cuKareLSHjk1A';
const L = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; let client;
export const MAX = 6, newCode = () => Array.from({ length: 4 }, () => L[Math.floor(Math.random() * L.length)]).join('');
export class Net {
  constructor() { this.id = Math.random().toString(36).slice(2, 10); this.people = []; this.ch = null; this.on = () => {}; this.onPeople = () => {}; this.up = false; }
  async join(code, me) {
    const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.47.10/+esm'); client ||= createClient(URL, KEY, { realtime: { params: { eventsPerSecond: 40 } } }); await this.leave(); this.code = code; this.me = { ...me, at: Date.now() };
    const ch = (this.ch = client.channel('thunderrapids:' + code, { config: { broadcast: { self: false }, presence: { key: this.id } } }));
    ch.on('presence', { event: 'sync' }, () => { if (ch !== this.ch) return; const s = ch.presenceState(); this.people = Object.keys(s).map((id) => ({ ...s[id][s[id].length - 1], id })).sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1)); this.onPeople(this.people); });
    ch.on('broadcast', { event: '*' }, ({ event, payload }) => { if (ch === this.ch && payload) this.on(event, payload); });
    await new Promise((ok, no) => { const t = setTimeout(() => no(new Error('timeout')), 10000); ch.subscribe(async (s) => { if (ch !== this.ch) return; if (s === 'SUBSCRIBED') { clearTimeout(t); this.up = true; await ch.track(this.me); ok(); } else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT') { clearTimeout(t); this.up = false; no(new Error(s)); } else if (s === 'CLOSED') this.up = false; }); });
  }
  // what everyone can see about you (name, bug, wins, and the host's choices). Sent a moment later so quick clicks count as one
  set(f) { if (!this.me) return; Object.assign(this.me, f); clearTimeout(this.w); this.w = setTimeout(() => this.up && this.ch.track(this.me), 600); }
  send(e, p) { if (this.up) this.ch.send({ type: 'broadcast', event: e, payload: { ...p, from: this.id } }); }
  async leave() { clearTimeout(this.w); const ch = this.ch; this.ch = null; this.up = false; this.people = []; if (ch) try { await ch.untrack(); await client.removeChannel(ch); } catch {} }
}
