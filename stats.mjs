// Page view and form counts for the bus site. No cookies, no third party: counted on our own server.
// Stored as one small JSON file on a persistent volume. Visitors are counted once per page per day
// using a salted hash of IP and browser that is never written to disk.
import { readFileSync, writeFileSync, renameSync, mkdirSync } from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';
import path from 'node:path';

const FILE = process.env.STATS_FILE || '/app/data/stats.json';
const TZ = 'Australia/Brisbane';
const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|headless|lighthouse|curl|wget|python|node-fetch|undici|go-http|axios|monitor|uptime|scan/i;
export const STUDIOS = ['ashmore', 'burleigh', 'robina', 'southport', 'tweed-heads'];
const NAMES = { ashmore: 'Ashmore', burleigh: 'Burleigh', robina: 'Robina', southport: 'Southport', 'tweed-heads': 'Tweed Heads' };

// Counts are kept as changes since the last save, and each save adds them to what is on disk.
// That way two containers running side by side during a redeploy never overwrite each other.
let pending = { days: {} };
const salt = randomBytes(16).toString('hex');
let seenDay = '', seen = new Set(), timer = null;

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());
function day(d = today()) {
  if (d !== seenDay) { seenDay = d; seen = new Set(); }
  return (pending.days[d] ||= { pages: {}, leads: {} });
}
function readDisk() { try { return JSON.parse(readFileSync(FILE, 'utf8')); } catch { return { days: {} }; } }
function merge(base, add) {
  for (const [d, v] of Object.entries(add.days)) {
    const b = (base.days[d] ||= { pages: {}, leads: {} });
    for (const kind of ['pages', 'leads']) for (const [k, arr] of Object.entries(v[kind] || {})) {
      const t = ((b[kind] ||= {})[k] ||= [0, 0]); t[0] += arr[0]; t[1] += arr[1];
    }
  }
  return base;
}
function save() {
  timer = null;
  if (!Object.keys(pending.days).length) return;
  const add = pending; pending = { days: {} };
  try { mkdirSync(path.dirname(FILE), { recursive: true }); const tmp = `${FILE}.${process.pid}.${Date.now()}.tmp`; writeFileSync(tmp, JSON.stringify(merge(readDisk(), add))); renameSync(tmp, FILE); }
  catch (e) { pending = merge(add, pending); console.log(JSON.stringify({ event: 'stats_save_failed', error: e.message })); }
}
const changed = () => { timer ||= setTimeout(save, 2000); };
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => { save(); process.exit(0); });

// Which pages count: the landing page and each studio's purchase and booking pages.
export function pageKey(p) {
  if (p === '/' || p === '/index.html') return 'landing';
  const m = p.match(/^\/([a-z-]+)\/(purchase|book)\/(index\.html)?$/);
  return m && STUDIOS.includes(m[1]) ? `${m[1]}/${m[2]}` : null;
}
export function countView(req, pathname) {
  const key = pageKey(pathname), ua = req.headers['user-agent'] || '';
  if (!key || !ua || BOT.test(ua)) return;
  const d = day(), row = (d.pages[key] ||= [0, 0]);
  const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  const h = createHash('sha256').update(salt + seenDay + key + ip + ua).digest('base64url').slice(0, 16);
  row[0]++; if (!seen.has(h)) { seen.add(h); row[1]++; }
  changed();
}
export function countLead(studio, ok) {
  const d = day(), row = (d.leads[studio] ||= [0, 0]);
  row[ok ? 0 : 1]++; changed();
}
export function snapshot() { return merge(readDisk(), JSON.parse(JSON.stringify(pending))); }

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export function statsPage() {
  const data = snapshot();
  const days = Object.keys(data.days).sort().reverse();
  const v = (d, k) => (data.days[d]?.pages[k] || [0, 0])[1];
  const l = (d, s) => (data.days[d]?.leads[s] || [0, 0])[0];
  const sum = f => days.reduce((a, d) => a + f(d), 0);
  const tot = { landing: sum(d => v(d, 'landing')) };
  const studioRows = STUDIOS.map(s => {
    const form = sum(d => l(d, s)), buy = sum(d => v(d, `${s}/purchase`)), book = sum(d => v(d, `${s}/book`));
    return `<tr><th>${NAMES[s]}</th><td>${form}</td><td>${buy}</td><td>${book}</td></tr>`;
  }).join('');
  const allForms = sum(d => STUDIOS.reduce((a, s) => a + l(d, s), 0));
  const dayRows = days.slice(0, 60).map(d => `<tr><th>${esc(new Date(d + 'T12:00:00Z').toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }))}</th><td>${v(d, 'landing')}</td>${STUDIOS.map(s => `<td>${l(d, s)}</td>`).join('')}</tr>`).join('');
  const failed = sum(d => STUDIOS.reduce((a, s) => a + (data.days[d]?.leads[s] || [0, 0])[1], 0));
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Bus campaign numbers</title>
<style>body{margin:0;font:15px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;background:#f4f4f2;color:#111}main{max-width:860px;margin:0 auto;padding:28px 18px 60px}h1{font-size:26px;margin:0 0 4px}h2{font-size:17px;margin:34px 0 10px}p{color:#555;margin:0 0 6px}.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(105px,1fr));gap:12px;margin-top:20px}.tile{background:#fff;border-radius:12px;padding:16px}.tile{font-size:13px}.tile b{display:block;font-size:28px}.wrap{overflow-x:auto;background:#fff;border-radius:12px}table{border-collapse:collapse;width:100%}.days table{min-width:560px}th,td{font-size:14px}th,td{padding:10px 8px;border-bottom:1px solid #eee;text-align:right;white-space:nowrap}th:first-child{text-align:left}thead th{font-size:11px;white-space:normal;text-transform:uppercase;letter-spacing:.04em;color:#666}.warn{color:#a40000}</style></head><body><main>
<h1>Bus campaign numbers</h1><p>bus.strongpilates.com.au, counted on our own server from 6 December 2026. People are counted once per page per day; bots are left out. Times are Gold Coast time.</p>
<div class="tiles"><div class="tile">People on the landing page<b>${tot.landing}</b></div><div class="tile">Forms sent<b>${allForms}</b></div><div class="tile">Landing to form<b>${tot.landing ? Math.round(allForms / tot.landing * 100) : 0}%</b></div></div>
${failed ? `<p class="warn">${failed} form ${failed === 1 ? 'entry' : 'entries'} did not save to Grow. Check the server log.</p>` : ''}
<h2>By studio, all time</h2><div class="wrap"><table><thead><tr><th>Studio</th><th>Forms</th><th>Purchase page views</th><th>Booking page views</th></tr></thead><tbody>${studioRows}</tbody></table></div>
<p style="margin-top:8px">The booking page opens after someone buys, so booking page visits roughly track purchases.</p>
<h2>By day</h2><div class="wrap days"><table><thead><tr><th>Day</th><th>Landing</th>${STUDIOS.map(s => `<th>${NAMES[s]} forms</th>`).join('')}</tr></thead><tbody>${dayRows || '<tr><th colspan="7">No visits yet</th></tr>'}</tbody></table></div>
</main></body></html>`;
}
