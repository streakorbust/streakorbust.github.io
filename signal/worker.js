// Streak or Bust connection server (signal.streakorbust.com).
//
// Phones in a room find each other through here, then talk directly (or through the relay).
// It speaks the same small protocol as the public PeerJS server, so the game's PeerJS code works
// unchanged: a phone opens a WebSocket with its id, and the server passes OFFER / ANSWER /
// CANDIDATE / LEAVE messages to the phone they're addressed to. No game data goes through here.
//
// Each room code gets its own Durable Object (ids look like streakorbust-room-ABCD for the host
// and streakorbust-g-ABCD-xxxx for guests), so rooms never share anything and it scales out.
// Heartbeats are answered automatically without waking the room up (cheap), and their timestamps
// tell us when a phone has silently disappeared, so a dropped host's room id frees up quickly.

const ALLOWED = [/^https:\/\/(www\.)?streakorbust\.com$/, /^https:\/\/([a-z0-9-]+\.)?streakorbust\.pages\.dev$/, /^capacitor:\/\/localhost$/, /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/];
const ID_OK = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const RELAY = new Set(['OFFER', 'ANSWER', 'CANDIDATE', 'LEAVE', 'EXPIRE']);
const COUNTED = new Set(['local', 'online', 'test']); // 'test' is only for checking the counter: never shown
// Spending guard for the relay (Cloudflare bills what it sends past 1,000 GB a month). Counting any
// 31 days in a row covers every possible billing month. Needs the secret ANALYTICS_TOKEN.
const STOP_BYTES = 950e9; // relay switches off here
const RESUME_BYTES = 920e9; // and back on by itself once the 31-day total falls to here
// Can't read the usage (Cloudflare hiccup)? Keep going for a day, or an hour once we're past half.
const blindMs = (total) => ((total || 0) > 500e9 ? 3600e3 : 24 * 3600e3);
const SITES = ['72fc6a3237ca4b14b657f7b0039fd4bc', 'dd191cc862b749bf9d2c01d210060dd9']; // Web Analytics site tags (public: they're in the page)
const SILENT_MS = 15000; // no heartbeat for this long: that phone is gone

const shardOf = (id) => {
  const m = /^streakorbust-(?:room|g)-([A-Z]{4})(?:-|$)/.exec(id);
  return m ? `room-${m[1]}` : 'lobby';
};
let relayMemo = null; // {t, body}
const randomId = () => `streakorbust-x-${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;

export default {
  // Every minute: read the relay's usage and switch it off in time (see wrangler.toml).
  async scheduled(event, env, ctx) {
    ctx.waitUntil(env.ROOMS.get(env.ROOMS.idFromName('stats')).fetch(new Request('https://stats/relay-check')));
  },

  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin') || '';
    const cors = { 'Access-Control-Allow-Origin': origin || '*', Vary: 'Origin', 'Cache-Control': 'no-store' };
    if (origin && !ALLOWED.some((re) => re.test(origin))) return new Response('Not allowed', { status: 403 });
    if (request.method === 'OPTIONS') return new Response(null, { headers: { ...cors, 'Access-Control-Allow-Methods': 'GET' } });

    // PeerJS asks for a random id when a phone doesn't bring its own (the game always does).
    if (/\/id$/.test(url.pathname)) return new Response(randomId(), { headers: { ...cors, 'Content-Type': 'text/plain' } });

    if (/\/peerjs$/.test(url.pathname)) {
      if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
      const id = url.searchParams.get('id') || '';
      const token = url.searchParams.get('token') || '';
      if (!ID_OK.test(id) || !token) return new Response('Bad id', { status: 400 });
      const room = env.ROOMS.get(env.ROOMS.idFromName(shardOf(id)));
      return room.fetch(request);
    }

    // Anonymous count of finished games (see /stats): a POST whose body is just "local" or "online".
    if (url.pathname === '/count') {
      const kind = request.method === 'POST' && origin ? (await request.text()).slice(0, 10) : '';
      if (!COUNTED.has(kind)) return new Response('Bad request', { status: 400, headers: cors });
      await env.ROOMS.get(env.ROOMS.idFromName('stats')).fetch(new Request(`https://stats/count?kind=${kind}`));
      return new Response('ok', { headers: cors });
    }
    if (url.pathname === '/relay') { // may the game hand out relay passes right now?
      if (!relayMemo || Date.now() - relayMemo.t > 30000) {
        const r = await env.ROOMS.get(env.ROOMS.idFromName('stats')).fetch(new Request('https://stats/relay'));
        relayMemo = { t: Date.now(), body: await r.text() };
      }
      return new Response(relayMemo.body, { headers: { ...cors, 'Content-Type': 'application/json' } });
    }
    if (url.pathname === '/report') { // last week's numbers as JSON
      const r = await env.ROOMS.get(env.ROOMS.idFromName('stats')).fetch(new Request('https://stats/report'));
      return new Response(r.body, { headers: { ...cors, 'Content-Type': 'application/json' } });
    }
    if (url.pathname === '/stats') return env.ROOMS.get(env.ROOMS.idFromName('stats')).fetch(new Request('https://stats/stats'));

    return new Response('Streak or Bust connection server is running.', { headers: { ...cors, 'Content-Type': 'text/plain' } });
  },
};

export class Rooms {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    // Answer heartbeats without waking the room (and remember when each phone last sent one).
    state.setWebSocketAutoResponse(new WebSocketRequestResponsePair('{"type":"HEARTBEAT"}', '{"type":"HEARTBEAT"}'));
  }

  lastHeard(ws) {
    const att = ws.deserializeAttachment() || {};
    const beat = this.state.getWebSocketAutoResponseTimestamp(ws);
    return Math.max(att.at || 0, beat ? beat.getTime() : 0, att.seen || 0);
  }

  relayState(r) {
    if (!this.env.ANALYTICS_TOKEN) return { allow: true, guarded: false };
    const blind = Date.now() - ((r && (r.okAt || r.since)) || Date.now()) > blindMs(r && r.total);
    const stopped = !!(r && r.stopped);
    return { allow: !stopped && !blind, guarded: true, read: !!(r && r.okAt), reason: stopped ? 'limit' : blind ? 'unreadable' : '', error: ((r && r.error) || '').replace(/[0-9a-f]{16,}/gi, '(id)'), gb: Math.round(((r && r.total) || 0) / 1e8) / 10 };
  }

  // Just the token, even if it was pasted with spaces, quotes, or the whole sample command.
  token() {
    const raw = String(this.env.ANALYTICS_TOKEN || '');
    const m = /Bearer\s+([A-Za-z0-9_-]{30,})/.exec(raw) || /([A-Za-z0-9_-]{30,})/.exec(raw);
    if (!m) throw new Error(`ANALYTICS_TOKEN doesn't look like a token (${raw.length} characters)`);
    return m[1];
  }

  async graphql(query) {
    const res = await fetch('https://api.cloudflare.com/client/v4/graphql', { method: 'POST', headers: { Authorization: `Bearer ${this.token()}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ query }) });
    const d = await res.json();
    const acct = d.data && d.data.viewer && d.data.viewer.accounts && d.data.viewer.accounts[0];
    if (!res.ok || (d.errors && d.errors.length) || !acct) throw new Error(`usage ${res.status}: ${JSON.stringify(d.errors || 'no account').slice(0, 200)}`);
    return acct;
  }

  // Once an hour: copy the visitor counts (Cloudflare Web Analytics, no personal information) into a
  // total per day, so they're kept for good.
  async visitsCheck() {
    if (!this.env.ANALYTICS_TOKEN) return;
    const st = this.state.storage;
    const m = (await st.get('visitsMeta')) || {};
    if (Date.now() - (m.triedAt || 0) < 3600e3) return;
    m.triedAt = Date.now();
    const day = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
    const back = m.okAt ? Math.min(30, Math.ceil((Date.now() - m.okAt) / 864e5) + 1) : 30;
    try {
      const a = await this.graphql(`{ viewer { accounts(filter: {accountTag: "${this.env.ACCOUNT_ID}"}) { v: rumPageloadEventsAdaptiveGroups(limit: 5000, filter: {date_geq: "${day(back)}", siteTag_in: ${JSON.stringify(SITES)}, bot: 0}) { count sum { visits } dimensions { date countryName deviceType } } } } }`);
      const days = {};
      for (let n = 0; n <= back; n++) days[day(n)] = { visits: 0, views: 0, countries: {}, devices: {} };
      for (const g of a.v) {
        const d = days[g.dimensions.date];
        if (!d) continue;
        const v = g.sum.visits || 0;
        d.visits += v;
        d.views += g.count || 0;
        const cn = g.dimensions.countryName || 'Unknown';
        const dt = g.dimensions.deviceType || 'unknown';
        if (v) { d.countries[cn] = (d.countries[cn] || 0) + v; d.devices[dt] = (d.devices[dt] || 0) + v; }
      }
      const put = {};
      for (const k of Object.keys(days)) if (days[k].views || days[k].visits) put[`visits:${k}`] = days[k];
      if (Object.keys(put).length) await st.put(put);
      m.okAt = Date.now();
      m.error = '';
    } catch (e) { m.error = String(e.message || e).slice(0, 300); }
    await st.put('visitsMeta', m);
  }

  // The last 7 full days, the 7 before that, and everything so far.
  async report() {
    const st = this.state.storage;
    const all = await st.list();
    const today = new Date().toISOString().slice(0, 10);
    const day = (n) => new Date(Date.parse(today) - n * 864e5).toISOString().slice(0, 10);
    const sum = (from, to) => {
      const o = { from, to, visits: 0, pageViews: 0, countries: {}, devices: {}, games: { onePhone: 0, online: 0, total: 0 } };
      for (const [key, v] of all) {
        const [x, y] = key.split(':');
        if (x === 'visits' && y >= from && y <= to) {
          o.visits += v.visits; o.pageViews += v.views;
          for (const k of Object.keys(v.countries)) o.countries[k] = (o.countries[k] || 0) + v.countries[k];
          for (const k of Object.keys(v.devices)) o.devices[k] = (o.devices[k] || 0) + v.devices[k];
        } else if (x >= from && x <= to && (y === 'local' || y === 'online')) {
          o.games[y === 'local' ? 'onePhone' : 'online'] += v; o.games.total += v;
        }
      }
      return o;
    };
    const m = (await st.get('visitsMeta')) || {};
    return { note: 'Visits are estimates from Cloudflare Web Analytics; one person can make several visits. Days are UTC. Games are counted from 2026-11-30.',
      week: sum(day(7), day(1)), weekBefore: sum(day(14), day(8)), today: sum(today, today), allTime: sum('2026-01-01', today),
      relay: this.relayState(await st.get('relay')), visitsUpdated: m.okAt ? new Date(m.okAt).toISOString() : null, visitsError: (m.error || '').replace(/[0-9a-f]{16,}/gi, '(id)') };
  }

  async relayCheck() {
    if (!this.env.ANALYTICS_TOKEN) return;
    const st = this.state.storage;
    const r = (await st.get('relay')) || { since: Date.now() };
    try {
      const acct = this.env.ACCOUNT_ID;
      const day = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
      // The last few days each time (the first time, the whole window), kept per day here.
      const back = r.okAt ? Math.min(30, Math.ceil((Date.now() - r.okAt) / 864e5) + 1) : 30;
      const q = [];
      for (let n = 0; n <= back; n++) q.push(`d${n}: callsTurnUsageAdaptiveGroups(limit: 1, filter: {date_geq: "${day(n)}", date_leq: "${day(n)}"}) { sum { egressBytes } }`);
      const a = await this.graphql(`{ viewer { accounts(filter: {accountTag: "${acct}"}) { ${q.join(' ')} } } }`);
      const put = {};
      for (let n = 0; n <= back; n++) put[`egress:${day(n)}`] = (a[`d${n}`] && a[`d${n}`][0] && a[`d${n}`][0].sum.egressBytes) || 0;
      await st.put(put);
      let total = 0;
      for (const [key, v] of await st.list({ prefix: 'egress:' })) {
        if (key >= `egress:${day(31)}`) total += v; else await st.delete(key);
      }
      r.total = total;
      r.okAt = Date.now();
      r.stopped = total >= STOP_BYTES || (!!r.stopped && total > RESUME_BYTES);
      r.error = '';
      await st.put('relay', r);
      if (r.stopped) {
        // Cut off anyone still using the relay: hand their pass names to /turn, which cancels them.
        const u = await this.graphql(`{ viewer { accounts(filter: {accountTag: "${acct}"}) { u: callsTurnUsageAdaptiveGroups(limit: 200, orderBy: [sum_egressBytes_DESC], filter: {datetime_geq: "${new Date(Date.now() - 600000).toISOString().slice(0, 19)}Z"}) { dimensions { username } } } } }`);
        const names = [...new Set(u.u.map((x) => x.dimensions.username).filter(Boolean))];
        for (let i = 0; i < names.length; i += 40) {
          const x = await fetch('https://streakorbust.com/turn', { method: 'POST', body: JSON.stringify({ revoke: names.slice(i, i + 40) }) });
          console.log('relay guard: cut off', x.status, await x.text());
        }
      }
    } catch (e) {
      r.error = String(e.message || e).slice(0, 300);
      await st.put('relay', r);
      console.log('relay guard:', r.error);
    }
    // While it's off, /turn answers 503: that's what sets off Cloudflare's email.
    if (!this.relayState(r).allow) await fetch('https://streakorbust.com/turn').catch(() => {});
  }

  // The one "stats" object keeps a number per day and kind of game. No names, scores, or addresses.
  async stats(url) {
    if (url.pathname === '/relay') return Response.json(this.relayState(await this.state.storage.get('relay')));
    if (url.pathname === '/relay-check') { await this.relayCheck(); await this.visitsCheck(); return new Response('ok'); }
    if (url.pathname === '/report') return Response.json(await this.report());
    if (url.pathname === '/count') {
      const key = `${new Date().toISOString().slice(0, 10)}:${url.searchParams.get('kind')}`;
      await this.state.storage.put(key, ((await this.state.storage.get(key)) || 0) + 1);
      return new Response('ok');
    }
    const days = {};
    let local = 0;
    let online = 0;
    for (const [key, n] of await this.state.storage.list()) {
      const [day, kind] = key.split(':');
      if (kind !== 'local' && kind !== 'online') continue; // test games and the relay's numbers
      days[day] = days[day] || { local: 0, online: 0 };
      days[day][kind] += n;
      if (kind === 'local') local += n; else online += n;
    }
    const rows = Object.keys(days).sort().reverse().slice(0, 60).map((d) => `<tr><td>${d}</td><td>${days[d].local}</td><td>${days[d].online}</td><td><b>${days[d].local + days[d].online}</b></td></tr>`).join('');
    const rel = this.relayState(await this.state.storage.get('relay'));
    const relay = !rel.guarded ? 'on (spending guard not set up)'
      : `${rel.allow ? 'on' : rel.reason === 'limit' ? 'OFF, limit reached' : 'OFF, usage unreadable'}. ${rel.gb} GB sent in the last 31 days. Switches off at ${STOP_BYTES / 1e9} GB; free up to 1,000 GB.`;
    const rep = await this.report();
    const top = (o) => Object.entries(o).sort((x, y) => y[1] - x[1]).map(([k, n]) => `${String(k).replace(/[<>&]/g, '')} ${n}`).join(', ') || 'none yet';
    const visits = `<p>Visits (estimates): ${rep.week.visits} in the last 7 full days, ${rep.today.visits} today, ${rep.allTime.visits} in all</p><p>By country, in all: ${top(rep.allTime.countries)}</p><p>By device, in all: ${top(rep.allTime.devices)}</p>`;
    const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Finished games</title>
<style>body{font:16px system-ui,sans-serif;background:#eef8fd;color:#0f2a44;max-width:560px;margin:0 auto;padding:28px 20px}h1{font-size:24px;margin:0 0 4px}.big{font-size:52px;font-weight:800;line-height:1.1}p{color:#5b7085;margin:4px 0 18px}table{width:100%;border-collapse:collapse;background:#fff;border-radius:14px;overflow:hidden}td,th{padding:10px 12px;text-align:right;border-bottom:1px solid #e6eef5}td:first-child,th:first-child{text-align:left}</style>
<h1>Streak or Bust</h1><div class="big">${local + online}</div><p>finished games: ${local} on one phone, ${online} online</p>${visits}<p>Relay: ${relay}</p>
<table><tr><th>Day (UTC)</th><th>One phone</th><th>Online</th><th>Total</th></tr>${rows || '<tr><td colspan="4">No games counted yet</td></tr>'}</table></html>`;
    return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (url.hostname === 'stats') return this.stats(url);
    const id = url.searchParams.get('id');
    const token = url.searchParams.get('token');
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    // One phone per id. The same phone coming back (same token) replaces its old link; another
    // phone can take the id only if the current holder has gone silent.
    for (const old of this.state.getWebSockets(id)) {
      const att = old.deserializeAttachment() || {};
      if (att.token === token || Date.now() - this.lastHeard(old) > SILENT_MS) {
        try { old.close(1000, 'replaced'); } catch (e) { /* already closed */ }
      } else {
        server.accept();
        server.send(JSON.stringify({ type: 'ID-TAKEN', payload: { msg: 'ID is taken' } }));
        server.close(1008, 'ID is taken');
        return new Response(null, { status: 101, webSocket: client });
      }
    }

    this.state.acceptWebSocket(server, [id]);
    server.serializeAttachment({ id, token, at: Date.now() });
    server.send(JSON.stringify({ type: 'OPEN' }));
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, raw) {
    let msg;
    try { msg = JSON.parse(typeof raw === 'string' ? raw : new TextDecoder().decode(raw)); } catch (e) { return; }
    if (!msg || !RELAY.has(msg.type) || !msg.dst) return;
    const att = ws.deserializeAttachment() || {};
    att.seen = Date.now();
    ws.serializeAttachment(att);
    const dst = String(msg.dst);
    const out = JSON.stringify({ type: msg.type, src: att.id, dst, payload: msg.payload });
    const targets = this.state.getWebSockets(dst).filter((t) => Date.now() - this.lastHeard(t) <= SILENT_MS);
    if (targets.length) {
      for (const t of targets) { try { t.send(out); } catch (e) { /* closing */ } }
    } else if (msg.type === 'OFFER') {
      // Nobody with that id here: tell the sender right away (the game shows "Looking for room").
      ws.send(JSON.stringify({ type: 'EXPIRE', src: dst, dst: att.id }));
    }
  }

  async webSocketClose(ws, code) {
    try { ws.close(code === 1005 || code === 1006 ? 1000 : code, 'bye'); } catch (e) { /* already closed */ }
  }

  async webSocketError(ws) {
    try { ws.close(1011, 'error'); } catch (e) { /* already closed */ }
  }
}
