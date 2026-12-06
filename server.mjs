// STRONG bus campaign site: static pages plus POST /api/lead.
// /api/lead creates or updates the contact in the chosen studio's Grow account and adds the `bus campaign` tag.
// Copies the proven strong-funnel-platform pattern: upsert identity first (no source, no tags), then ADD tags separately.
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { timingSafeEqual } from 'node:crypto';
import { countView, countLead, statsPage, snapshot } from './stats.mjs';

const ROOT = path.resolve(process.env.STATIC_ROOT || './public');
const PORT = Number(process.env.PORT || 80);
const DRY_RUN = process.env.DRY_RUN === '1';
const TAG = 'bus campaign';
const STUDIOS = {
  ashmore: { locationId: 'KD0Jr7SCwyoFHARKP4Gp', pitEnv: 'PIT_ASHMORE' },
  burleigh: { locationId: 'hpKFz1VQAhgKsHiiK37L', pitEnv: 'PIT_BURLEIGH' },
  robina: { locationId: 'WaKkng7sSmby9rNUFjuZ', pitEnv: 'PIT_ROBINA' },
  southport: { locationId: 'Oc1Zzlyxg4GbdYQiA9lA', pitEnv: 'PIT_SOUTHPORT' },
  'tweed-heads': { locationId: 'TJWyR2zHOv7rEpOt4Y7M', pitEnv: 'PIT_TWEED_HEADS' },
};
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.ico': 'image/x-icon' };
const hits = new Map();

function log(event, detail = {}) { console.log(JSON.stringify({ at: new Date().toISOString(), event, ...detail })); }
function send(res, code, body) { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(body)); }
function limited(ip) {
  const now = Date.now(), list = (hits.get(ip) || []).filter(t => now - t < 600000);
  list.push(now); hits.set(ip, list); return list.length > 10;
}
export function normalisePhone(raw) {
  let d = String(raw || '').replace(/[^\d+]/g, '');
  if (d.startsWith('+')) return /^\+\d{8,15}$/.test(d) ? d : null;
  if (/^04\d{8}$/.test(d)) return '+61' + d.slice(1);
  if (/^614\d{8}$/.test(d)) return '+' + d;
  if (/^0[2378]\d{8}$/.test(d)) return '+61' + d.slice(1);
  return /^\d{8,15}$/.test(d) ? d : null;
}
export function validate(b) {
  const studio = STUDIOS[b?.studio] ? b.studio : null;
  const clean = v => String(v || '').trim().slice(0, 70);
  const lead = { studio, firstName: clean(b?.firstName), lastName: clean(b?.lastName), email: String(b?.email || '').trim().toLowerCase().slice(0, 254), phone: normalisePhone(b?.phone) };
  if (!studio || !lead.firstName || !lead.lastName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(lead.email) || !lead.phone) return null;
  return lead;
}
async function grow(url, pit, body) {
  const r = await fetch(url, { method: 'POST', signal: AbortSignal.timeout(10000), body: JSON.stringify(body),
    headers: { Authorization: `Bearer ${pit}`, Version: '2021-07-28', 'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0 STRONG-Bus-Campaign' } });
  const text = await r.text();
  if (!r.ok) throw new Error(`${r.status} ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : {};
}
async function saveLead(lead) {
  const s = STUDIOS[lead.studio], pit = process.env[s.pitEnv];
  if (DRY_RUN) return 'dry-run';
  if (!pit) throw new Error(`missing ${s.pitEnv}`);
  const up = await grow('https://services.leadconnectorhq.com/contacts/upsert', pit, { locationId: s.locationId, firstName: lead.firstName, lastName: lead.lastName, email: lead.email, phone: lead.phone });
  const id = up?.contact?.id;
  if (!id) throw new Error('no contact id');
  await grow(`https://services.leadconnectorhq.com/contacts/${encodeURIComponent(id)}/tags`, pit, { tags: [TAG] });
  return id;
}
async function handleLead(req, res) {
  const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  if (limited(ip)) return send(res, 429, { ok: false });
  let raw = '';
  for await (const chunk of req) { raw += chunk; if (raw.length > 5000) return send(res, 413, { ok: false }); }
  let body; try { body = JSON.parse(raw); } catch { return send(res, 400, { ok: false }); }
  if (body.company) { log('lead_honeypot'); return send(res, 200, { ok: true }); }
  const lead = validate(body);
  if (!lead) return send(res, 400, { ok: false });
  try { const id = await saveLead(lead); log('lead_saved', { studio: lead.studio, contactId: id }); countLead(lead.studio, true); send(res, 200, { ok: true }); }
  catch (e) { log('lead_failed', { studio: lead.studio, error: String(e.message || e).slice(0, 300) }); countLead(lead.studio, false); send(res, 502, { ok: false }); }
}
async function serveStatic(req, res) {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let file = path.join(ROOT, p);
  if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  try {
    let st = await stat(file);
    if (st.isDirectory()) {
      if (!p.endsWith('/')) { res.writeHead(301, { Location: p + '/' }); return res.end(); }
      file = path.join(file, 'index.html'); st = await stat(file);
    }
    const ext = path.extname(file).toLowerCase();
    const cache = ['.woff2', '.jpg', '.png', '.svg', '.webp'].includes(ext) ? 'public, max-age=2592000' : 'no-cache';
    res.writeHead(200, { 'Content-Type': TYPES[ext] || 'application/octet-stream', 'Cache-Control': cache, 'X-Content-Type-Options': 'nosniff' });
    const body = await readFile(file);
    if (req.method === 'GET' && ext === '.html') countView(req, p);
    res.end(body);
  } catch { res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('Not found'); }
}
if (process.argv[1] && import.meta.url === `file://${process.argv[1]}`) {
  http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    if (u.pathname === '/stats' || u.pathname === '/stats.json') {
      const key = process.env.STATS_KEY || '', given = u.searchParams.get('key') || '';
      const ok = key.length >= 16 && given.length === key.length && timingSafeEqual(Buffer.from(given), Buffer.from(key));
      if (!ok) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found'); }
      if (u.pathname === '/stats.json') return send(res, 200, snapshot());
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' }); return res.end(statsPage());
    }
    if (req.url === '/api/lead' && req.method === 'POST') return handleLead(req, res).catch(() => send(res, 500, { ok: false }));
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
    serveStatic(req, res);
  }).listen(PORT, () => log('listening', { port: PORT, dryRun: DRY_RUN, keys: Object.values(STUDIOS).filter(s => process.env[s.pitEnv]).length }));
}
