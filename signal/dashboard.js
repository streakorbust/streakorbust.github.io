// The stats page (signal.streakorbust.com/stats). It loads /report and refreshes itself.
export const DASHBOARD = String.raw`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<title>Streak or Bust stats</title>
<link rel="icon" type="image/png" href="https://streakorbust.com/icons/icon-192.png">
<style>
:root { --page: #e6f5fd; --page2: #f7fbfe; --card: #fff; --ink: #0f2a44; --ink2: #4a6279; --muted: #6d8296; --line: #e4edf4; --track: #e9f1f7; --a: #2a78d6; --b: #eb6834; --nf: #c3cfda; --good: #0b7a4b; --goodbg: #dff5e9; --bad: #b3261e; --badbg: #fde7e5; --shadow: 0 6px 24px rgba(22, 74, 120, .08); }
@media (prefers-color-scheme: dark) { :root { --page: #0d1721; --page2: #0d1721; --card: #16222e; --ink: #f2f7fb; --ink2: #b8c8d6; --muted: #8fa3b5; --line: #253545; --track: #223241; --a: #3987e5; --b: #d95926; --nf: #51647a; --good: #6ad6a0; --goodbg: #143526; --bad: #ff9c94; --badbg: #44201d; --shadow: none; } }
* { box-sizing: border-box; }
body { margin: 0; min-height: 100vh; background: linear-gradient(var(--page), var(--page2) 420px) no-repeat var(--page2); color: var(--ink); font: 16px/1.45 system-ui, -apple-system, "Segoe UI", sans-serif; }
.wrap { max-width: 980px; margin: 0 auto; padding: 24px 16px 48px; }
header { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; margin-bottom: 20px; }
header img { width: 52px; height: 52px; border-radius: 13px; box-shadow: var(--shadow); }
h1 { font-size: 26px; line-height: 1.15; margin: 0; font-weight: 800; letter-spacing: -.01em; }
.sub { color: var(--ink2); font-size: 14px; display: flex; align-items: center; gap: 7px; }
.dot { width: 8px; height: 8px; border-radius: 50%; background: #17a866; animation: beat 2s infinite; }
.dot.off { background: #d9534a; animation: none; }
@keyframes beat { 50% { opacity: .35; } }
.seg { margin-left: auto; display: flex; padding: 4px; background: var(--card); border-radius: 14px; box-shadow: var(--shadow); }
.seg button { border: 0; background: none; color: var(--ink2); font: inherit; font-size: 14px; font-weight: 600; padding: 8px 14px; border-radius: 10px; cursor: pointer; }
.seg button[aria-pressed="true"] { background: var(--a); color: #fff; }
.seg button:focus-visible { outline: 2px solid var(--a); outline-offset: 2px; }
.tiles { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; }
.card { background: var(--card); border-radius: 20px; padding: 18px 20px; box-shadow: var(--shadow); min-width: 0; }
.lbl { font-size: 14px; font-weight: 600; color: var(--ink2); }
.num { font-size: 42px; line-height: 1.1; font-weight: 800; letter-spacing: -.02em; margin: 4px 0 2px; }
.num small { font-size: 20px; font-weight: 700; letter-spacing: 0; margin-left: 4px; }
.hint { font-size: 13px; color: var(--muted); }
.meter { height: 8px; border-radius: 99px; background: var(--track); overflow: hidden; margin: 8px 0 6px; }
.meter i { display: block; height: 100%; min-width: 4px; border-radius: 99px; background: var(--a); }
.row { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-top: 14px; }
h2 { font-size: 17px; margin: 0 0 2px; font-weight: 700; }
.legend { display: flex; flex-wrap: wrap; gap: 2px 14px; font-size: 13px; color: var(--ink2); min-height: 20px; }
.legend span { display: inline-flex; align-items: center; gap: 6px; }
.key { width: 10px; height: 10px; border-radius: 3px; display: inline-block; }
.chart { position: relative; height: 170px; margin-top: 12px; display: flex; align-items: flex-end; gap: 2px; border-bottom: 1px solid var(--line); padding: 22px 0 0 34px; }
.chart .grid { position: absolute; left: 0; right: 0; border-top: 1px solid var(--line); font-size: 12px; color: var(--muted); pointer-events: none; }
.chart .grid b { position: absolute; left: 0; top: -18px; font-weight: 400; }
.col { position: relative; flex: 1 1 0; height: 100%; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; gap: 2px; min-width: 0; outline: none; }
.col i { display: block; width: 72%; max-width: 24px; border-radius: 0; }
.col i:first-child { border-radius: 4px 4px 0 0; }
.col:hover i, .col:focus i { filter: brightness(1.12); }
.col:hover, .col:focus { background: linear-gradient(var(--track), var(--track)) center / 100% 100%; border-radius: 6px 6px 0 0; }
.axis { display: flex; justify-content: space-between; font-size: 12px; color: var(--muted); margin-top: 6px; padding-left: 34px; }
table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
th { text-align: right; font-size: 13px; font-weight: 600; color: var(--muted); padding: 10px 8px; border-bottom: 1px solid var(--line); white-space: nowrap; }
td { text-align: right; padding: 11px 8px; border-bottom: 1px solid var(--line); }
tr:last-child td { border-bottom: 0; }
th:first-child, td:first-child { text-align: left; padding-left: 0; }
th:last-child, td:last-child { padding-right: 0; }
td.vis { width: 34%; }
.cty { display: flex; align-items: center; gap: 10px; font-weight: 600; }
.cc { flex: none; min-width: 32px; text-align: center; font-size: 12px; font-weight: 700; padding: 3px 6px; border-radius: 8px; background: var(--track); color: var(--ink2); }
.bar { display: flex; align-items: center; gap: 10px; justify-content: flex-end; }
.bar div { flex: 1; height: 10px; display: flex; border-radius: 4px; background: var(--track); overflow: hidden; }
.bar i { border-radius: 0 4px 4px 0; background: var(--a); min-width: 3px; }
.bar b { min-width: 42px; }
.z { color: var(--muted); }
.pill { display: inline-block; font-size: 13px; font-weight: 700; padding: 3px 10px; border-radius: 99px; background: var(--goodbg); color: var(--good); }
.pill.bad { background: var(--badbg); color: var(--bad); }
.full { margin-top: 14px; }
.foot { margin-top: 18px; font-size: 13px; color: var(--muted); }
details { margin-top: 14px; }
summary { cursor: pointer; font-size: 14px; font-weight: 600; color: var(--ink2); }
.scroll { overflow-x: auto; }
#tip { position: fixed; z-index: 9; pointer-events: none; background: var(--ink); color: var(--card); font-size: 13px; line-height: 1.4; padding: 8px 11px; border-radius: 10px; opacity: 0; transition: opacity .12s; white-space: nowrap; }
#tip b { font-size: 14px; }
@media (max-width: 820px) { .tiles { grid-template-columns: 1fr 1fr; } .row { grid-template-columns: 1fr; } }
@media (max-width: 560px) { .seg { margin-left: 0; width: 100%; } .seg button { flex: 1; } .card { padding: 15px 15px; border-radius: 18px; } .num { font-size: 34px; } td.vis { width: auto; } .bar div { display: none; } .hide { display: none; } td, th { padding-left: 5px; padding-right: 5px; } }
@media (prefers-reduced-motion: reduce) { .dot { animation: none; } }
</style>
</head>
<body>
<div class="wrap">
  <header>
    <img src="https://streakorbust.com/icons/icon-192.png" alt="">
    <div><h1>Streak or Bust</h1><div class="sub"><span class="dot" id="dot"></span><span id="live">Loading…</span></div></div>
    <div class="seg" role="group" aria-label="Time period">
      <button data-p="7">7 days</button><button data-p="30">30 days</button><button data-p="all">All time</button>
    </div>
  </header>
  <div id="app" aria-busy="true"></div>
</div>
<div id="tip" role="status"></div>
<script>
(function () {
  'use strict';
  var API = /^signal\./.test(location.hostname) || /workers\.dev$/.test(location.hostname) ? '/report' : 'https://signal.streakorbust.com/report';
  var period = 'all', data = null, loadedAt = 0, failed = false;
  try { period = localStorage.sobPeriod || 'all'; } catch (e) {}
  var $ = function (q) { return document.querySelector(q); };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var names = null;
  try { names = new Intl.DisplayNames(['en'], { type: 'region' }); } catch (e) {}
  var country = function (c) { if (c === '??') return 'Unknown'; if (c === 'T1') return 'Tor network'; try { return (names && names.of(c)) || c; } catch (e) { return c; } };
  var fmt = function (n) { return Number(n).toLocaleString('en-US'); };
  var plural = function (n, w) { return fmt(n) + ' ' + w + (n === 1 ? '' : 's'); };
  var size = function (b) { var u = [['GB', 1e9], ['MB', 1e6], ['KB', 1e3]]; for (var i = 0; i < 3; i++) if (b >= u[i][1]) { var v = b / u[i][1]; return [v >= 100 ? Math.round(v) : Math.round(v * 10) / 10, u[i][0]]; } return [b, 'bytes']; };
  var dayLabel = function (d) { return new Date(d + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }); };

  function pick() {
    var days = data.daily;
    if (period !== 'all') days = days.slice(-Number(period));
    var t = { visits: 0, views: 0, local: 0, online: 0, started: 0, matched: 0, c: {}, phone: 0, other: 0 };
    var row = function (k) { if (!/^[A-Z][A-Z0-9]$/.test(k) || k === 'XX') k = '??'; return t.c[k] || (t.c[k] = { visits: 0, local: 0, online: 0, started: 0 }); };
    days.forEach(function (d) {
      t.visits += d.visits; t.views += d.views; t.local += d.local; t.online += d.online; t.started += d.started || 0; t.matched += d.matched || 0;
      Object.keys(d.countries).forEach(function (k) { row(k).visits += d.countries[k]; });
      var known = { local: 0, online: 0 };
      Object.keys(d.games).forEach(function (k) { row(k).local += d.games[k].local || 0; row(k).online += d.games[k].online || 0; row(k).started += d.games[k].started || 0; known.local += d.games[k].local || 0; known.online += d.games[k].online || 0; });
      if (d.local > known.local) row('??').local += d.local - known.local;
      if (d.online > known.online) row('??').online += d.online - known.online;
      Object.keys(d.devices).forEach(function (k) { if (/mobile|tablet/i.test(k)) t.phone += d.devices[k]; else t.other += d.devices[k]; });
    });
    t.open = Math.max(0, t.started - t.matched);
    return { days: days, t: t };
  }

  // Over 60 days: one bar per week, so bars stay readable.
  function buckets(days) {
    if (days.length <= 60) return days.map(function (d) { return { label: dayLabel(d.day), visits: d.visits, local: d.local, online: d.online, open: Math.max(0, (d.started || 0) - (d.matched || 0)) }; });
    var out = [];
    for (var i = days.length; i > 0; i -= 7) {
      var part = days.slice(Math.max(0, i - 7), i);
      var b = { label: dayLabel(part[0].day) + ' – ' + dayLabel(part[part.length - 1].day), visits: 0, local: 0, online: 0, open: 0 };
      var st = 0, mt = 0;
      part.forEach(function (d) { b.visits += d.visits; b.local += d.local; b.online += d.online; st += d.started || 0; mt += d.matched || 0; });
      b.open = Math.max(0, st - mt);
      out.unshift(b);
    }
    return out;
  }
  function niceMax(m) { if (m <= 4) return 4; var p = Math.pow(10, Math.floor(Math.log10(m))); var s = [1, 2, 4, 5, 10]; for (var i = 0; i < s.length; i++) if (m <= s[i] * p) return s[i] * p; return 10 * p; }
  function chart(bs, keys, tip) {
    var max = niceMax(Math.max.apply(null, bs.map(function (b) { return keys.reduce(function (a, k) { return a + b[k[0]]; }, 0); }).concat([0])));
    var h = '<div class="chart"><div class="grid" style="bottom:148px"><b>' + fmt(max) + '</b></div><div class="grid" style="bottom:74px"><b>' + fmt(max / 2) + '</b></div>';
    bs.forEach(function (b) {
      h += '<div class="col" tabindex="0" data-tip="' + esc('<b>' + b.label + '</b><br>' + tip(b)) + '">';
      keys.forEach(function (k) { if (b[k[0]]) h += '<i style="height:' + Math.max(2, (b[k[0]] / max) * 146) + 'px;background:var(' + k[1] + ')"></i>'; });
      h += '</div>';
    });
    return h + '</div><div class="axis"><span>' + (bs[0] ? esc(bs[0].label) : '') + '</span><span>' + (bs.length > 1 ? esc(bs[bs.length - 1].label) : '') + '</span></div>';
  }

  function render() {
    document.querySelectorAll('.seg button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.p === period)); });
    if (!data) return;
    var p = pick(), t = p.t, bs = buckets(p.days), games = t.local + t.online;
    var r = data.relay || {}, used = size(r.bytes || 0), pct = Math.min(100, ((r.bytes || 0) / 1e12) * 100);
    var rows = Object.keys(t.c).map(function (k) { return { k: k, v: t.c[k] }; }).sort(function (a, b) { return (a.k === '??') - (b.k === '??') || b.v.visits - a.v.visits || (b.v.local + b.v.online) - (a.v.local + a.v.online); });
    var unknown = t.c['??'];
    var places = rows.filter(function (x) { return x.k !== '??'; }).length;
    var top = Math.max.apply(null, rows.map(function (x) { return x.v.visits; }).concat([1]));
    var shown = rows.filter(function (x) { return x.k !== '??'; }).slice(0, 10);
    var notes = [];
    if (places > 10) notes.push('plus ' + (places - 10) + ' more ' + (places === 11 ? 'country' : 'countries'));
    if (unknown && unknown.visits) notes.push(plural(unknown.visits, 'visit') + ' from unknown countries');
    if (unknown && unknown.local + unknown.online) notes.push(plural(unknown.local + unknown.online, 'game') + ' with no country recorded');
    var n = function (v) { return v ? fmt(v) : '<span class="z">0</span>'; };
    var when = period === 'all' ? 'all time' : 'last ' + period + ' days';
    var weekly = bs.length && p.days.length > 60;
    var h = '<div class="tiles">'
      + '<div class="card"><div class="lbl">Visits</div><div class="num">' + fmt(t.visits) + '</div><div class="hint">' + (t.visits ? Math.round((t.phone / Math.max(1, t.phone + t.other)) * 100) + '% on phones' : when) + '</div></div>'
      + '<div class="card"><div class="lbl">Games started</div><div class="num">' + fmt(t.started) + '</div><div class="hint">' + (data.startsFrom ? 'counted since ' + dayLabel(new Date(data.startsFrom).toISOString().slice(0, 10)) : 'counting starts with the next game') + '</div></div>'
      + '<div class="card"><div class="lbl">Games finished</div><div class="num">' + fmt(games) + '</div><div class="hint">' + fmt(t.local) + ' one phone, ' + fmt(t.online) + ' online</div></div>'
      + '<div class="card"><div class="lbl">Started, not finished</div><div class="num">' + fmt(t.open) + '</div><div class="hint">' + (t.started ? Math.round((t.open / t.started) * 100) + '% of games started' : 'none yet') + '</div></div>'
      + '<div class="card"><div class="lbl">Countries</div><div class="num">' + fmt(places) + '</div><div class="hint">' + (rows[0] && rows[0].k !== '??' ? 'Most from ' + esc(country(rows[0].k)) : when) + '</div></div>'
      + '<div class="card"><div class="lbl">Relay data used</div><div class="num">' + fmt(used[0]) + '<small>' + used[1] + '</small></div><div class="meter"><i style="width:' + pct + '%"></i></div><div class="hint">of 1,000 GB free, last 31 days</div></div>'
      + '</div><div class="row">'
      + '<div class="card"><h2>Visits per ' + (weekly ? 'week' : 'day') + '</h2><div class="legend"></div>' + chart(bs, [['visits', '--a']], function (b) { return plural(b.visits, 'visit'); }) + '</div>'
      + '<div class="card"><h2>Games per ' + (weekly ? 'week' : 'day') + '</h2><div class="legend"><span><i class="key" style="background:var(--a)"></i>One phone, finished</span><span><i class="key" style="background:var(--b)"></i>Online, finished</span><span><i class="key" style="background:var(--nf)"></i>Not finished</span></div>' + chart(bs, [['open', '--nf'], ['online', '--b'], ['local', '--a']], function (b) { return plural(b.local, 'one-phone game') + ' finished<br>' + plural(b.online, 'online game') + ' finished<br>' + plural(b.open, 'game') + ' not finished'; }) + '</div>'
      + '</div><div class="card full"><h2>Top 10 countries</h2><div class="hint">Visits and games, ' + when + (notes.length ? ' (' + notes.join(', ') + ')' : '') + '</div><div class="scroll"><table><thead><tr><th>Country</th><th>Visits</th><th>Started</th><th>Finished</th><th class="hide">Not finished</th></tr></thead><tbody>'
      + (shown.length ? shown.map(function (x) {
        return '<tr><td><span class="cty"><span class="cc">' + esc(x.k) + '</span>' + esc(country(x.k)) + '</span></td><td class="vis"><span class="bar"><div>' + (x.v.visits ? '<i style="width:' + (x.v.visits / top) * 100 + '%"></i>' : '') + '</div><b>' + n(x.v.visits) + '</b></span></td><td>' + n(x.v.started) + '</td><td><b>' + n(x.v.local + x.v.online) + '</b></td><td class="hide">' + n(Math.max(0, x.v.started - x.v.local - x.v.online)) + '</td></tr>';
      }).join('') : '<tr><td colspan="5" class="z">Nothing yet in this period</td></tr>') + '</tbody></table></div></div>'
      + '<div class="card full"><h2>Status</h2><div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:8px"><span class="pill">✓ Server online</span>'
      + (r.allow === false ? '<span class="pill bad">✕ Relay off: ' + (r.reason === 'limit' ? 'data limit reached' : 'usage unreadable') + '</span>' : '<span class="pill">✓ Relay on</span>')
      + '<span class="pill">✓ Switches off at 950 GB, before any charge</span></div>'
      + '<details><summary>Daily numbers</summary><div class="scroll"><table><thead><tr><th>Day</th><th>Visits</th><th>Started</th><th>One phone</th><th>Online</th></tr></thead><tbody>'
      + p.days.slice().reverse().slice(0, 90).map(function (d) { return '<tr><td>' + dayLabel(d.day) + '</td><td>' + n(d.visits) + '</td><td>' + n(d.started) + '</td><td>' + n(d.local) + '</td><td>' + n(d.online) + '</td></tr>'; }).join('') + '</tbody></table></div></details></div>'
      + '<p class="foot">Games appear as they start and finish. “Not finished” includes games still being played. A game saved and finished on a later day counts as finished that day. Visits update about every 5 minutes; they come from Cloudflare, which can round busy or older days, and one person can visit more than once. Days follow UTC time. Games have been counted since November 30, 2026, and a game finished without internet is not counted. Countries have been recorded for games since the same day.</p>';
    var open = document.querySelector('details[open]');
    $('#app').innerHTML = h;
    if (open) $('details').open = true;
    $('#app').removeAttribute('aria-busy');
  }
  function status() {
    $('#dot').classList.toggle('off', failed);
    if (failed) { $('#live').textContent = loadedAt ? "Can't update right now. Trying again…" : "Can't load the numbers right now. Trying again…"; return; }
    if (!loadedAt) return;
    var s = Math.round((Date.now() - loadedAt) / 1000);
    $('#live').textContent = 'Live · updated ' + (s < 5 ? 'just now' : s + ' seconds ago');
  }
  function load() {
    fetch(API, { cache: 'no-store' }).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (d) {
      var same = data && JSON.stringify(d.daily) === JSON.stringify(data.daily) && JSON.stringify(d.relay) === JSON.stringify(data.relay);
      if (!d.daily) throw 0; data = d; failed = false; loadedAt = Date.now(); if (!same) render(); status();
    }).catch(function () { failed = true; status(); });
  }
  document.querySelector('.seg').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; period = b.dataset.p; try { localStorage.sobPeriod = period; } catch (x) {} render(); });
  var tip = $('#tip');
  function show(e) {
    var c = e.target.closest && e.target.closest('.col');
    if (!c) { tip.style.opacity = 0; return; }
    tip.innerHTML = c.dataset.tip;
    var r = c.getBoundingClientRect(), w = tip.offsetWidth;
    tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px';
    tip.style.top = Math.max(8, r.top - tip.offsetHeight + 4) + 'px';
    tip.style.opacity = 1;
  }
  ['pointerover', 'focusin', 'pointerdown'].forEach(function (n) { document.addEventListener(n, show); });
  document.addEventListener('focusout', function () { tip.style.opacity = 0; });
  addEventListener('scroll', function () { tip.style.opacity = 0; }, { passive: true });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) load(); });
  render(); load();
  setInterval(function () { if (!document.hidden) load(); }, 20000);
  setInterval(status, 1000);
})();
</script>
</body>
</html>`;
