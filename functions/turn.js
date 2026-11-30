// GET /turn — hands the game short-lived relay (TURN) credentials from Cloudflare Realtime, so
// friends on networks that block direct phone-to-phone connections can still join a room.
// Needs two settings on the Cloudflare Pages project: TURN_KEY_ID and TURN_KEY_API_TOKEN (secret).
// Without them it returns an empty list and the game connects the usual way.
// Spending guard: the connection server watches the relay's usage. When it says stop, this answers
// 503 (which sends an email) and makes no new passes. POST {revoke: [names]} cancels passes in use,
// and only works while the relay is stopped.

const ALLOWED = [/^https:\/\/(www\.)?streakorbust\.com$/, /^https:\/\/([a-z0-9-]+\.)?streakorbust\.pages\.dev$/, /^capacitor:\/\/localhost$/, /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/];

let memo = null; // the guard's last answer, kept 30 seconds to use fewer of the free daily requests

export async function onRequest({ request, env }) {
  const origin = request.headers.get('Origin') || '';
  const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': origin || '*', Vary: 'Origin' };
  if (request.method === 'OPTIONS') return new Response(null, { headers: { ...headers, 'Access-Control-Allow-Methods': 'GET' } });
  const empty = (why) => new Response(JSON.stringify({ iceServers: [], note: why }), { headers });

  // Same-site requests may not send an Origin header; cross-site ones must come from the game.
  if (origin && !ALLOWED.some((re) => re.test(origin))) return empty('origin');
  if (!env.TURN_KEY_ID || !env.TURN_KEY_API_TOKEN) return empty('not configured');

  let guard = memo && Date.now() - memo.t < 30000 && request.method !== 'POST' ? memo.guard : null;
  if (!guard) try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 1500);
    const g = await fetch('https://signal.streakorbust.com/relay', { signal: ctl.signal });
    clearTimeout(timer);
    if (g.ok) { guard = await g.json(); memo = { t: Date.now(), guard }; }
  } catch (e) { /* handled below */ }
  if (!guard) return empty('guard unreachable'); // can't tell, so no relay (and no email)

  const base = `https://rtc.live.cloudflare.com/v1/turn/keys/${env.TURN_KEY_ID}/credentials`;
  if (request.method === 'POST') {
    if (guard.allow) return new Response('Not stopped', { status: 409, headers });
    const d = await request.json().catch(() => ({}));
    const names = (Array.isArray(d.revoke) ? d.revoke : []).filter((n) => /^[A-Za-z0-9_-]{8,200}$/.test(n)).slice(0, 40);
    const done = await Promise.all(names.map((n) => fetch(`${base}/${n}/revoke`, { method: 'POST', headers: { Authorization: `Bearer ${env.TURN_KEY_API_TOKEN}` } }).then((x) => x.status, () => 0)));
    return new Response(JSON.stringify({ revoked: done.filter((x) => x === 204).length, of: names.length }), { headers });
  }
  if (!guard.allow) return new Response(JSON.stringify({ iceServers: [], note: 'paused' }), { status: 503, headers });

  const init = { method: 'POST', headers: { Authorization: `Bearer ${env.TURN_KEY_API_TOKEN}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ ttl: 86400 }) };
  try {
    let r = await fetch(`${base}/generate-ice-servers`, init);
    if (!r.ok) r = await fetch(`${base}/generate`, init);
    if (!r.ok) return empty(`relay error ${r.status}`);
    const d = await r.json();
    const iceServers = Array.isArray(d.iceServers) ? d.iceServers : d.iceServers ? [d.iceServers] : [];
    return new Response(JSON.stringify({ iceServers }), { headers });
  } catch (e) {
    return empty('relay unreachable');
  }
}
