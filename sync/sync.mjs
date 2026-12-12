// Synchro automatique de l'emploi du temps Pronote → Firestore (lancée par GitHub Actions toutes les heures).
// Ne récupère QUE l'emploi du temps. Connexion par QR code la première fois, puis par jeton renouvelé à chaque passage.
// Le jeton Pronote est rangé dans pronoteSecrets/{uid}, que les règles Firestore interdisent à tout client (seul ce script y accède).
import * as pronote from 'pawnote';
import { initializeApp, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { randomUUID } from 'node:crypto';
import { defaultFetcher } from '@literate.ink/utilities';

const WEEKS = 10; // semaines synchronisées à partir de la semaine en cours
const { FIREBASE_SA, OWNER_EMAIL, PRONOTE_QR, PRONOTE_PIN, FORCE_QR } = process.env;

function fail(msg) { console.error('ERREUR : ' + msg); process.exit(1); }
if (!FIREBASE_SA) fail('secret FIREBASE_SA manquant (GitHub > Settings > Secrets and variables > Actions).');
if (!OWNER_EMAIL) fail('OWNER_EMAIL manquant.');
let sa;
try { sa = JSON.parse(FIREBASE_SA); } catch { fail('FIREBASE_SA n\'est pas un JSON valide : colle le contenu complet du fichier de clé.'); }
initializeApp({ credential: cert(sa) });
const db = getFirestore();

// Pronote 2026.2 ajoute un « ; » après Start({...}) dans sa page mobile, ce que Pawnote 1.6 ne sait pas lire
// (il cherche « )}catch »). On corrige la page à la volée avant que Pawnote la lise.
const fetcher = async (req) => {
  const res = await defaultFetcher(req);
  if (typeof res.content === 'string' && /\/mobile\.[a-z]+\.html/.test(String(req.url))) {
    res.content = res.content.replace(/\)\s*;\s*\}\s*catch/g, ')}catch');
  }
  return res;
};

const pad = (n) => String(n).padStart(2, '0');
const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
function mondayOf(d) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }

let uid;
try { uid = (await getAuth().getUserByEmail(OWNER_EMAIL)).uid; }
catch { fail(`aucun compte ${OWNER_EMAIL} sur le site : connecte-toi d'abord une fois au site avec ce compte Google.`); }
const secretRef = db.doc(`pronoteSecrets/${uid}`);
const statusRef = db.doc(`users/${uid}/meta/sync`);

try {
  const session = pronote.createSessionHandle(fetcher);
  let creds = (await secretRef.get()).data();
  let info;
  if (PRONOTE_QR && PRONOTE_PIN && (!creds || FORCE_QR === '1')) {
    let qr;
    try { qr = JSON.parse(PRONOTE_QR); } catch { throw new Error('PRONOTE_QR n\'est pas le texte JSON du QR code (il commence par {"jeton":...).'); }
    if (!/^\d{4}$/.test(PRONOTE_PIN)) throw new Error('PRONOTE_PIN doit faire 4 chiffres.');
    const deviceUUID = randomUUID();
    console.log('Première connexion par QR code…');
    info = await pronote.loginQrCode(session, { deviceUUID, pin: PRONOTE_PIN, qr });
    creds = { deviceUUID };
  } else if (!creds) {
    throw new Error('Pronote pas encore connecté : ajoute les secrets PRONOTE_QR et PRONOTE_PIN dans GitHub puis relance la synchro.');
  } else {
    info = await pronote.loginToken(session, { url: creds.url, kind: creds.kind, username: creds.username, token: creds.token, deviceUUID: creds.deviceUUID });
  }
  // Pronote donne un nouveau jeton à chaque connexion : on le garde pour la prochaine fois.
  await secretRef.set({ url: info.url, kind: info.kind, username: info.username, token: info.token, deviceUUID: creds.deviceUUID, updatedAt: FieldValue.serverTimestamp() });

  const monday = mondayOf(new Date());
  let count = 0;
  for (let w = 0; w < WEEKS; w++) {
    const start = new Date(monday); start.setDate(start.getDate() + 7 * w);
    const end = new Date(start); end.setDate(end.getDate() + 7);
    const tt = await pronote.timetableFromIntervals(session, start, end);
    pronote.parseTimetable(session, tt, { withSuperposedCanceledClasses: false, withCanceledClasses: true, withPlannedClasses: true });
    const lessons = tt.classes
      .filter((c) => c.is === 'lesson' || c.is === 'activity')
      .map((c) => c.is === 'lesson' ? {
        id: String(c.id).slice(0, 200),
        subject: ((c.subject ? c.subject.name : 'Cours') + (c.test ? ' (DS)' : '')).slice(0, 120),
        start: c.startDate.getTime(), end: c.endDate.getTime(),
        rooms: (c.classrooms || []).slice(0, 4), teachers: (c.teacherNames || []).slice(0, 4),
        canceled: !!c.canceled, ...(c.status ? { status: String(c.status).slice(0, 60) } : {})
      } : {
        id: String(c.id).slice(0, 200), subject: String(c.title || 'Activité').slice(0, 120),
        start: c.startDate.getTime(), end: c.endDate.getTime(), rooms: [], teachers: (c.attendants || []).slice(0, 4), canceled: false
      })
      .sort((a, b) => a.start - b.start)
      .slice(0, 150);
    await db.doc(`users/${uid}/edt/${dayKey(start)}`).set({ lessons, source: 'pronote', updatedAt: FieldValue.serverTimestamp() });
    count += lessons.length;
    console.log(`Semaine du ${dayKey(start)} : ${lessons.length} cours`);
  }
  await statusRef.set({ ok: true, error: null, lastRun: FieldValue.serverTimestamp(), lastSuccess: FieldValue.serverTimestamp(), weeks: WEEKS, count }, { merge: true });
  console.log(`OK : ${count} cours synchronisés sur ${WEEKS} semaines.`);
} catch (e) {
  let msg = `${(e && e.name) || 'Erreur'} : ${(e && e.message) || e}`.slice(0, 400);
  // Diagnostic : Pronote répond-il depuis ce serveur ? (adresse publique du lycée, rien de secret)
  try {
    let base = '';
    try { const q = JSON.parse(PRONOTE_QR || 'null'); if (q && q.url) base = q.url.replace(/\/[^/]*$/, ''); } catch {}
    if (!base) { const c = (await secretRef.get()).data(); if (c && c.url) base = c.url; }
    if (base) {
      const r = await fetch(base + '/mobile.eleve.html?fd=1&login=true', { headers: { 'User-Agent': 'Mozilla/5.0 (iPhone) PRONOTE Mobile APP Version/2.0.11', Cookie: 'appliMobile=1' }, redirect: 'manual' });
      const txt = (await r.text()).replace(/\s+/g, ' ');
      const title = (txt.match(/<title>([^<]*)<\/title>/i) || [])[1] || '';
      const hint = /adresse IP est provisoirement suspendue|site n'est pas disponible|momentanément indisponible|Access denied|Forbidden/i.test(txt) ? ' (Pronote semble refuser ce serveur)' : '';
      console.log(`Diagnostic : ${new URL(base).host} a répondu ${r.status} « ${title.slice(0, 80)} »${hint}`);
      const raw = txt.replace(/ /g, '');
      const vm = txt.match(/>PRONOTE (\d+\.\d+\.\d+)/);
      console.log(`Version trouvée : ${vm ? vm[1] : 'AUCUNE'} | Start( à ${raw.indexOf('Start(')} | )}catch à ${raw.indexOf(')}catch')}`);
      const i = raw.indexOf('Start(');
      if (i >= 0) console.log('Début Start : ' + raw.slice(i, i + 160).replace(/"[A-F0-9]{40,}"/g, '"…"'));
      console.log('Autour de PRONOTE : ' + ((txt.match(/.{0,80}PRONOTE \d{4}.{0,40}/) || [''])[0]));
      msg += ` | test direct : HTTP ${r.status}${hint}`;
    }
  } catch (d) { console.log('Diagnostic impossible : ' + d.message); }
  console.error('ERREUR synchro : ' + msg);
  await statusRef.set({ ok: false, error: msg, lastRun: FieldValue.serverTimestamp() }, { merge: true });
  process.exit(1);
}
