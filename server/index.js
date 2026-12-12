// Serveur Pronote pour « Ma journée ».
// - N'écoute qu'en local (127.0.0.1) : le HTTPS est fait par Caddy/Nginx devant.
// - Chaque requête doit porter un jeton Firebase valide ET appartenir à OWNER_UID (toi seul).
// - CORS limité à l'adresse de ton site.
import * as pronote from 'pawnote';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, existsSync, chmodSync } from 'node:fs';

// ---------- Configuration (.env) ----------
if (existsSync('.env')) {
  for (const line of readFileSync('.env', 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
const { PORT = '8787', FIREBASE_PROJECT_ID, OWNER_UID, ALLOWED_ORIGIN } = process.env;
for (const [k, v] of Object.entries({ FIREBASE_PROJECT_ID, OWNER_UID, ALLOWED_ORIGIN })) {
  if (!v || v === 'REMPLACER') { console.error(`ERREUR : ${k} manque dans .env (voir env.example).`); process.exit(1); }
}
if (!existsSync('data/pronote.json')) { console.error('ERREUR : lance d\'abord  node setup.js  pour connecter Pronote.'); process.exit(1); }

initializeApp({ projectId: FIREBASE_PROJECT_ID });
const fbAuth = getAuth();

// ---------- Session Pronote ----------
let creds = JSON.parse(readFileSync('data/pronote.json', 'utf8'));
let session = null, sessionAt = 0, loggingIn = null;
function saveCreds() {
  writeFileSync('data/pronote.json', JSON.stringify(creds, null, 2), { mode: 0o600 });
  chmodSync('data/pronote.json', 0o600);
}
async function getSession(force = false) {
  if (!force && session && Date.now() - sessionAt < 15 * 60000) return session;
  if (loggingIn) return loggingIn;
  loggingIn = (async () => {
    const s = pronote.createSessionHandle();
    const info = await pronote.loginToken(s, { url: creds.url, kind: creds.kind, username: creds.username, token: creds.token, deviceUUID: creds.deviceUUID });
    // Pronote donne un nouveau jeton à chaque connexion : on le garde pour la prochaine fois.
    creds = { ...creds, token: info.token, url: info.url, username: info.username };
    saveCreds();
    session = s; sessionAt = Date.now();
    return s;
  })();
  try { return await loggingIn; } finally { loggingIn = null; }
}

// ---------- Lecture d'une semaine ----------
const cache = new Map(); // start -> { at, data }
const stripHtml = (s) => String(s || '')
  .replace(/<br\s*\/?>/gi, ' ').replace(/<\/p>/gi, ' ').replace(/<[^>]*>/g, '')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"')
  .replace(/\s+/g, ' ').trim();

async function readWeek(startKey) {
  const hit = cache.get(startKey);
  if (hit && Date.now() - hit.at < 10 * 60000) return hit.data;
  const [y, m, d] = startKey.split('-').map(Number);
  const start = new Date(y, m - 1, d, 0, 0, 0);
  const end = new Date(y, m - 1, d + 7, 0, 0, 0);
  const hwEnd = new Date(y, m - 1, d + 21, 0, 0, 0);

  const run = async (s) => {
    const tt = await pronote.timetableFromIntervals(s, start, end);
    pronote.parseTimetable(s, tt, { withSuperposedCanceledClasses: false, withCanceledClasses: true, withPlannedClasses: true });
    const lessons = tt.classes
      .filter((c) => c.is === 'lesson' || c.is === 'activity')
      .map((c) => c.is === 'lesson' ? {
        id: String(c.id), subject: c.subject ? c.subject.name : 'Cours',
        start: c.startDate.getTime(), end: c.endDate.getTime(),
        rooms: c.classrooms || [], teachers: c.teacherNames || [],
        canceled: !!c.canceled, status: c.status || null, test: !!c.test,
        color: /^#[0-9a-fA-F]{6}$/.test(c.backgroundColor || '') ? c.backgroundColor : null
      } : {
        id: String(c.id), subject: c.title || 'Activité', start: c.startDate.getTime(), end: c.endDate.getTime(),
        rooms: [], teachers: c.attendants || [], canceled: false, status: null, test: false, color: null
      });
    let homework = [];
    try {
      const hw = await pronote.assignmentsFromIntervals(s, start, hwEnd);
      homework = hw.map((a) => ({
        id: String(a.id), subject: a.subject ? a.subject.name : 'Devoir',
        description: stripHtml(a.description).slice(0, 300), deadline: a.deadline.getTime(),
        done: !!a.done, length: Number.isFinite(a.length) ? a.length : null
      }));
    } catch (e) { console.warn('Devoirs indisponibles :', e && e.message); }
    return { lessons, homework };
  };

  let data;
  try { data = await run(await getSession()); }
  catch (e) {
    // Session expirée ou rejetée : on se reconnecte une fois.
    console.warn('Nouvelle connexion Pronote après erreur :', e && (e.name || e.message));
    data = await run(await getSession(true));
  }
  cache.set(startKey, { at: Date.now(), data });
  if (cache.size > 20) cache.delete(cache.keys().next().value);
  return data;
}

// ---------- Limite de requêtes (anti-abus) ----------
const hits = new Map();
function rateLimited(ip) {
  const nowMs = Date.now();
  const arr = (hits.get(ip) || []).filter((t) => nowMs - t < 60000);
  arr.push(nowMs); hits.set(ip, arr);
  if (hits.size > 1000) hits.clear();
  return arr.length > 30;
}

// ---------- HTTP ----------
function send(res, status, body) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Access-Control-Allow-Origin': ALLOWED_ORIGIN,
    'Vary': 'Origin'
  });
  res.end(JSON.stringify(body));
}
createServer(async (req, res) => {
  const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  const url = new URL(req.url, 'http://localhost');

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': ALLOWED_ORIGIN,
      'Access-Control-Allow-Methods': 'GET',
      'Access-Control-Allow-Headers': 'Authorization',
      'Access-Control-Max-Age': '600',
      'Vary': 'Origin'
    });
    return res.end();
  }
  if (req.method !== 'GET') return send(res, 405, { error: 'Méthode non autorisée' });
  if (url.pathname === '/health') return send(res, 200, { ok: true });
  if (url.pathname !== '/api/week') return send(res, 404, { error: 'Introuvable' });
  if (rateLimited(ip)) return send(res, 429, { error: 'Trop de requêtes, attends une minute.' });

  // Authentification : jeton Firebase de TON compte uniquement
  const m = String(req.headers.authorization || '').match(/^Bearer (.+)$/);
  if (!m) return send(res, 401, { error: 'Connexion requise' });
  let uid;
  try { uid = (await fbAuth.verifyIdToken(m[1])).uid; }
  catch { return send(res, 401, { error: 'Jeton de connexion invalide ou expiré : recharge la page.' }); }
  if (uid !== OWNER_UID) return send(res, 403, { error: 'Ce compte n\'est pas autorisé sur ce serveur (OWNER_UID dans .env).' });

  const start = url.searchParams.get('start') || '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) return send(res, 400, { error: 'Paramètre start invalide (AAAA-MM-JJ)' });

  try {
    send(res, 200, await readWeek(start));
  } catch (e) {
    console.error('Erreur Pronote :', e);
    const name = (e && (e.name || e.constructor && e.constructor.name)) || 'Erreur';
    let msg = `Pronote a refusé ou n'a pas répondu (${name}).`;
    if (/Token|Auth|Credentials|Access/i.test(name)) msg += ' La connexion a peut-être expiré : relance  node setup.js  sur le VPS avec un nouveau QR code.';
    if (/RateLimited|SuspendedIP/i.test(name)) msg += ' Pronote limite les connexions : réessaie plus tard.';
    send(res, 502, { error: msg });
  }
}).listen(Number(PORT), '127.0.0.1', () => {
  console.log(`Serveur Pronote prêt sur http://127.0.0.1:${PORT} (origine autorisée : ${ALLOWED_ORIGIN})`);
});
