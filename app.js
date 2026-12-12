import { firebaseConfig, COURSE_SITE, HIFZ_URL } from './config.js';
import * as L from './logic.js';

// =====================================================================
// Erreurs : TOUJOURS affichées à l'écran (pas de console sur téléphone)
// =====================================================================
const errBox = document.getElementById('errors');
const HELP = {
  'permission-denied': "Firestore a refusé l'accès. Vérifie que les règles de firestore.rules sont bien publiées dans la console Firebase.",
  'auth/unauthorized-domain': "Ce domaine n'est pas autorisé. Firebase > Authentication > Paramètres > Domaines autorisés : ajoute l'adresse du site.",
  'auth/popup-closed-by-user': 'Fenêtre de connexion fermée avant la fin.',
  'auth/network-request-failed': 'Pas de réseau.',
  'unavailable': 'Hors ligne : tes changements seront envoyés au retour du réseau.',
  'failed-precondition': 'Firestore : action impossible dans cet état (souvent hors ligne pendant une transaction).'
};
function showError(context, err) {
  const code = (err && err.code) || '';
  const msg = (err && err.message) || String(err);
  const help = HELP[code] ? ' → ' + HELP[code] : '';
  const div = document.createElement('div');
  div.className = 'err';
  const txt = document.createElement('div');
  txt.className = 'grow';
  txt.textContent = `${context} : ${msg}${code ? ' [' + code + ']' : ''}${help}`;
  const close = document.createElement('button');
  close.textContent = '×';
  close.setAttribute('aria-label', "Fermer l'erreur");
  close.onclick = () => div.remove();
  div.append(txt, close);
  errBox.append(div);
  if (errBox.children.length > 4) errBox.firstChild.remove();
}
window.addEventListener('error', (e) => showError('Erreur JavaScript', e.error || e.message));
window.addEventListener('unhandledrejection', (e) => showError('Erreur', e.reason));
async function act(context, fn) {
  try { return await fn(); } catch (e) { showError(context, e); }
}
function toast(text) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = text;
  document.body.append(t);
  setTimeout(() => t.remove(), 2200);
}

// =====================================================================
// Mini-outil DOM : aucune donnée utilisateur ne passe par innerHTML (anti-XSS)
// =====================================================================
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  if (attrs) for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style') el.style.cssText = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else if (k === 'href') { const u = v.startsWith('#') ? v : L.safeUrl(v); if (u) el.setAttribute('href', u); }
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}
const ICONS = {
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  moon: 'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z',
  plus: 'M12 5v14M5 12h14',
  check: 'M5 12l5 5L20 7',
  star: 'M12 2l3 6.5 7 .9-5.1 4.8 1.3 7-6.2-3.5-6.2 3.5 1.3-7L2 9.4l7-.9z',
  inbox: 'M22 12h-6l-2 3h-4l-2-3H2M5.5 5h13L22 12v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-6z',
  cal: 'M3 6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM16 2v4M8 2v4M3 10h18',
  book: 'M2 4h7a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H2zM22 4h-7a3 3 0 0 0-3 3v13a2 2 0 0 1 2-2h8z',
  clock: 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l2 2M9 2h6',
  left: 'M15 18l-6-6 6-6', right: 'M9 18l6-6-6-6',
  trash: 'M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  ext: 'M7 17L17 7M8 7h9v9',
  refresh: 'M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5',
  focus: 'M3 7V3h4M17 3h4v4M21 17v4h-4M7 21H3v-4M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  play: 'M8 5v14l11-7z', pause: 'M7 5h3v14H7zM14 5h3v14h-3z',
  google: 'M21.8 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.5a4.7 4.7 0 0 1-2 3.1v2.5h3.3c1.9-1.8 3-4.4 3-7.4zM12 22c2.7 0 5-.9 6.7-2.4l-3.3-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3v2.6A10 10 0 0 0 12 22zM6.4 14a6 6 0 0 1 0-3.9V7.5H3a10 10 0 0 0 0 9zM12 6c1.5 0 2.8.5 3.8 1.5l2.9-2.9A10 10 0 0 0 3 7.5l3.4 2.6C7.2 7.8 9.4 6 12 6z'
};
function icon(name, size = 20, sw = 2) {
  const NS = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('width', size); s.setAttribute('height', size); s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('fill', name === 'play' || name === 'pause' ? 'currentColor' : 'none');
  s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', sw);
  s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round');
  s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('d', ICONS[name]);
  s.append(p);
  return s;
}
const CATS = { bts: { name: 'BTS', color: 'var(--bts)' }, projets: { name: 'Projets perso', color: 'var(--projets)' }, perso: { name: 'Perso', color: 'var(--perso)' } };
const catDot = (c) => h('span', { class: 'dot', style: `background:${(CATS[c] || CATS.perso).color}` });

// =====================================================================
// Démarrage : config Firebase
// =====================================================================
const app = document.getElementById('app');
if (Object.values(firebaseConfig).some((v) => String(v).includes('REMPLACER'))) {
  app.replaceChildren(h('div', { class: 'center' },
    h('div', { class: 'logo' }, icon('check', 36, 3)),
    h('h1', null, 'Configuration manquante'),
    h('p', { class: 'muted', style: 'max-width:340px;line-height:1.5' },
      'Ouvre le fichier config.js (dossier web/) et colle la configuration de ton projet Firebase à la place des « REMPLACER ». Le guide est dans LISEZMOI.md.')));
  throw new Error('config.js non rempli');
}

const FB = 'https://www.gstatic.com/firebasejs/10.12.2/';
let fbApp, auth, db, F, A;
try {
  const [appMod, authMod, fsMod] = await Promise.all([
    import(FB + 'firebase-app.js'), import(FB + 'firebase-auth.js'), import(FB + 'firebase-firestore.js')
  ]);
  A = authMod; F = fsMod;
  fbApp = appMod.initializeApp(firebaseConfig);
  auth = A.getAuth(fbApp);
  try {
    db = F.initializeFirestore(fbApp, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) });
  } catch (e) {
    showError('Mode hors-ligne indisponible sur ce navigateur (le site marche quand même)', e);
    db = F.getFirestore(fbApp);
  }
} catch (e) {
  showError('Impossible de charger Firebase (réseau ?)', e);
  app.replaceChildren(h('div', { class: 'center' }, h('h1', null, 'Firebase ne charge pas'), h('p', { class: 'muted' }, 'Vérifie ta connexion puis recharge la page.')));
  throw e;
}

// =====================================================================
// État
// =====================================================================
const S = {
  user: null, today: L.dayKey(), view: 'today',
  tasks: [], revisions: [], recurring: [], days: {}, stats: { ratios: {} }, settings: {},
  loaded: { tasks: false, settings: false },
  showDone: false, edt: { weekStart: L.mondayOf(L.dayKey()), sel: L.dayKey(), loading: false, error: null }, edtWeeks: {},
  focus: null, session: null, reportShown: false
};
let unsubs = [];
const col = (name) => F.collection(db, 'users', S.user.uid, name);
const ref = (name, id) => F.doc(db, 'users', S.user.uid, name, id);
const now = () => F.serverTimestamp();

// =====================================================================
// Connexion Google
// =====================================================================
A.getRedirectResult(auth).catch((e) => showError('Connexion', e));
A.onAuthStateChanged(auth, (u) => {
  unsubs.forEach((f) => f()); unsubs = [];
  S.user = u;
  if (!u) return renderLogin();
  S.loaded = { tasks: false, settings: false };
  listen();
  render();
});
function renderLogin() {
  app.replaceChildren(h('div', { class: 'center' },
    h('div', { class: 'logo' }, icon('check', 36, 3)),
    h('h1', null, 'Ma journée'),
    h('p', { class: 'muted', style: 'max-width:320px;line-height:1.5' }, 'Tes tâches, ton emploi du temps et tes révisions, synchronisés entre ton téléphone et ton PC.'),
    h('button', { class: 'btn', onclick: login }, icon('google', 18), 'Se connecter avec Google')));
}
async function login() {
  const provider = new A.GoogleAuthProvider();
  try { await A.signInWithPopup(auth, provider); }
  catch (e) {
    if (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment') {
      return act('Connexion', () => A.signInWithRedirect(auth, provider));
    }
    showError('Connexion', e);
  }
}

// =====================================================================
// Lecture en temps réel
// =====================================================================
function listen() {
  const onErr = (what) => (e) => showError(`Lecture ${what}`, e);
  unsubs.push(F.onSnapshot(col('tasks'), (snap) => {
    S.tasks = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    S.loaded.tasks = true; afterData();
  }, onErr('des tâches')));
  unsubs.push(F.onSnapshot(col('revisions'), (snap) => {
    S.revisions = snap.docs.map((d) => ({ id: d.id, ...d.data() })); afterData();
  }, onErr('des révisions')));
  unsubs.push(F.onSnapshot(col('recurring'), (snap) => {
    S.recurring = snap.docs.map((d) => ({ id: d.id, ...d.data() })); afterData();
  }, onErr('des tâches récurrentes')));
  unsubs.push(F.onSnapshot(col('days'), (snap) => {
    S.days = {}; snap.docs.forEach((d) => { S.days[d.id] = d.data(); }); afterData();
  }, onErr('des points')));
  unsubs.push(F.onSnapshot(col('edt'), (snap) => {
    S.edtWeeks = {}; snap.docs.forEach((d) => { S.edtWeeks[d.id] = d.data(); }); afterData();
  }, onErr("de l'emploi du temps")));
  unsubs.push(F.onSnapshot(col('meta'), (snap) => {
    snap.docs.forEach((d) => {
      if (d.id === 'stats') S.stats = { ratios: {}, ...d.data() };
      if (d.id === 'settings') S.settings = d.data();
      if (d.id === 'sync') S.sync = d.data();
    });
    if (S.settings.theme) applyTheme(S.settings.theme, false);
    S.loaded.settings = true; afterData();
  }, onErr('des réglages')));
}
let afterTimer = null;
function afterData() {
  clearTimeout(afterTimer);
  afterTimer = setTimeout(() => {
    render();
    if (S.loaded.tasks && S.loaded.settings) { checkHashImport(); dailyJobs(); updateValidity(); }
  }, 60);
}

// Changement de jour (site laissé ouvert la nuit)
setInterval(() => {
  const t = L.dayKey();
  if (t !== S.today) { S.today = t; S.reportShown = false; render(); dailyJobs(); }
}, 30000);

// =====================================================================
// Tâches du jour automatiques : récurrentes + report du matin
// =====================================================================
let jobsRunning = false;
async function dailyJobs() {
  if (jobsRunning) return;
  jobsRunning = true;
  try {
    if (navigator.onLine && S.settings.lastRecGen !== S.today && S.recurring.some((r) => r.active)) await genRecurring();
    const overdue = overdueTasks();
    if (overdue.length && S.settings.lastReportDay !== S.today && !S.reportShown && !document.querySelector('.overlay')) {
      S.reportShown = true; openReport();
    }
  } finally { jobsRunning = false; }
}
async function genRecurring() {
  await act('Création des tâches récurrentes', () => F.runTransaction(db, async (tx) => {
    const sref = ref('meta', 'settings');
    const s = await tx.get(sref);
    if (s.exists() && s.data().lastRecGen === S.today) return;
    const wd = L.parseDay(S.today).getDay();
    for (const r of S.recurring) {
      if (!r.active || !(r.days || []).includes(wd)) continue;
      tx.set(ref('tasks', `rec_${r.id}_${S.today}`.slice(0, 120)), taskData({ title: r.title, cat: r.cat, est: r.est, date: S.today, source: 'recurring' }));
    }
    tx.set(sref, { lastRecGen: S.today, updatedAt: now() }, { merge: true });
  }));
}
const overdueTasks = () => S.tasks.filter((t) => !t.done && t.date && t.date < S.today);

// =====================================================================
// Écritures
// =====================================================================
function taskData(p) {
  return {
    title: L.clampStr(p.title, 200), cat: CATS[p.cat] ? p.cat : 'perso',
    date: p.date || null, time: p.time || null, main: !!p.main, done: false, doneDay: null,
    createdDay: S.today, est: Math.min(1440, Math.max(0, Math.round(p.est || 0))), spent: 0, timerStart: null,
    reports: 0, source: p.source || 'manual', link: L.safeUrl(p.link) || null, updatedAt: now()
  };
}
async function addTask(p) {
  if (!p.title || !p.title.trim()) return toast('Écris un titre');
  const data = taskData(p);
  const batch = F.writeBatch(db);
  if (data.main && data.date) clearMainOn(batch, data.date);
  batch.set(F.doc(col('tasks')), data);
  await act("Ajout de la tâche", () => batch.commit());
}
function clearMainOn(batch, date, exceptId) {
  S.tasks.filter((t) => t.main && t.date === date && t.id !== exceptId)
    .forEach((t) => batch.update(ref('tasks', t.id), { main: false, updatedAt: now() }));
}
function updTask(id, patch) {
  return act('Modification de la tâche', () => F.updateDoc(ref('tasks', id), { ...patch, updatedAt: now() }));
}
async function setMain(t) {
  const batch = F.writeBatch(db);
  const date = t.date || S.today;
  clearMainOn(batch, date, t.id);
  batch.update(ref('tasks', t.id), { main: !t.main, date, updatedAt: now() });
  await act('Tâche principale', () => batch.commit());
}
async function toggleDone(t) {
  const batch = F.writeBatch(db);
  const key = 't_' + t.id;
  if (!t.done) {
    const patch = { done: true, doneDay: S.today, updatedAt: now() };
    let spent = t.spent || 0;
    if (t.timerStart) { spent = L.spentNow(t); patch.spent = Math.round(spent); patch.timerStart = null; }
    batch.update(ref('tasks', t.id), patch);
    const spontPaid = Object.entries((S.days[S.today] || {}).awarded || {})
      .filter(([k, v]) => k.startsWith('t_') && v === L.PTS.spont && S.tasks.find((x) => 't_' + x.id === k && x.createdDay === S.today && !x.main)).length;
    const { pts } = L.taskPoints({ ...t, date: t.date || null }, S.today, spontPaid);
    if (pts > 0) batch.set(ref('days', S.today), { awarded: { [key]: pts }, updatedAt: now() }, { merge: true });
    if (t.est > 0 && spent >= 60) {
      batch.set(ref('meta', 'stats'), { ratios: L.addSample(S.stats.ratios, t.cat, t.est, spent / 60), updatedAt: now() }, { merge: true });
    }
    await act('Validation de la tâche', () => batch.commit());
    if (pts > 0) toast(`+${pts} points`);
  } else {
    batch.update(ref('tasks', t.id), { done: false, doneDay: null, updatedAt: now() });
    const day = t.doneDay && S.days[t.doneDay];
    if (day && day.awarded && key in day.awarded) batch.update(ref('days', t.doneDay), { [`awarded.${key}`]: F.deleteField(), updatedAt: now() });
    await act('Annulation', () => batch.commit());
  }
}
async function deleteTask(t) {
  await act('Suppression', () => F.deleteDoc(ref('tasks', t.id)));
}
// Chrono : un seul à la fois
async function toggleTimer(t) {
  const batch = F.writeBatch(db);
  if (t.timerStart) {
    batch.update(ref('tasks', t.id), { spent: Math.round(L.spentNow(t)), timerStart: null, updatedAt: now() });
  } else {
    S.tasks.filter((x) => x.timerStart && x.id !== t.id).forEach((x) =>
      batch.update(ref('tasks', x.id), { spent: Math.round(L.spentNow(x)), timerStart: null, updatedAt: now() }));
    batch.update(ref('tasks', t.id), { timerStart: Date.now(), updatedAt: now() });
  }
  await act('Chrono', () => batch.commit());
}
async function saveSettings(patch) {
  await act('Réglages', () => F.setDoc(ref('meta', 'settings'), { ...patch, updatedAt: now() }, { merge: true }));
}
// Révisions
async function addRevision(p) {
  if (!p.title || !p.title.trim()) return toast('Donne un nom au chapitre');
  const first = L.firstRevision(S.today);
  await act('Ajout de la révision', () => F.addDoc(col('revisions'), {
    title: L.clampStr(p.title, 200), kind: p.kind === 'coran' ? 'coran' : 'bts', link: L.safeUrl(p.link) || null,
    step: first.step, nextDate: first.nextDate, lastDay: null, count: 0, spent: 0, createdDay: S.today, updatedAt: now()
  }));
  toast(`Première révision : ${L.dayLabel(first.nextDate, S.today).toLowerCase()}`);
}
async function rateRevision(r, rating, spentSec) {
  const nx = L.nextRevision(r.step, rating, S.today);
  const pts = L.revisionPoints(r.nextDate, S.today);
  const batch = F.writeBatch(db);
  batch.update(ref('revisions', r.id), {
    step: nx.step, nextDate: nx.nextDate, lastDay: S.today, count: (r.count || 0) + 1,
    spent: Math.round((r.spent || 0) + spentSec), updatedAt: now()
  });
  batch.set(ref('days', S.today), { awarded: { [`r_${r.id}`]: pts }, updatedAt: now() }, { merge: true });
  await act('Enregistrement de la révision', () => batch.commit());
  toast(`+${pts} points · prochaine ${L.dayLabel(nx.nextDate, S.today).toLowerCase()}`);
}
// Journée validée (pour la série) : tâche principale faite (ou au moins 1 tâche) + toutes les révisions du jour faites
async function updateValidity() {
  const todays = S.tasks.filter((t) => t.date === S.today);
  const main = todays.find((t) => t.main);
  const ok1 = main ? main.done : todays.some((t) => t.done);
  const ok2 = !S.revisions.some((r) => r.nextDate <= S.today);
  const valid = ok1 && ok2;
  const cur = (S.days[S.today] || {}).valid;
  if (!!cur === valid) return;
  if (!valid && cur === undefined) return;
  await act('Série', () => F.setDoc(ref('days', S.today), { valid, updatedAt: now() }, { merge: true }));
}

// =====================================================================
// Thème
// =====================================================================
function applyTheme(pref, save = true) {
  try { localStorage.setItem('theme', pref); } catch {}
  const dark = pref === 'dark' || (pref === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  document.querySelector('meta[name="theme-color"]').setAttribute('content', dark ? '#0F1115' : '#2563EB');
  if (save && S.user) saveSettings({ theme: pref });
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
  let p = 'auto'; try { p = localStorage.getItem('theme') || 'auto'; } catch {}
  if (p === 'auto') applyTheme('auto', false);
});
function isDark() { return document.documentElement.getAttribute('data-theme') === 'dark'; }

// =====================================================================
// Calculs d'affichage
// =====================================================================
function pointsTotal() {
  let t = 0;
  for (const d of Object.values(S.days)) for (const v of Object.values(d.awarded || {})) t += v;
  return t;
}
const dayPoints = (k) => Object.values((S.days[k] || {}).awarded || {}).reduce((a, b) => a + b, 0);
const validDays = () => Object.entries(S.days).filter(([, d]) => d.valid).map(([k]) => k);
const dueRevisions = () => S.revisions.filter((r) => r.nextDate <= S.today).sort((a, b) => a.nextDate.localeCompare(b.nextDate));

// =====================================================================
// Rendu
// =====================================================================
function render() {
  if (!S.user) return;
  document.querySelectorAll('.focus').forEach((n) => n.remove());
  if (S.session) return app.replaceChildren(viewSession());
  const views = { today: viewToday, edt: viewEdt, revisions: viewRevisions, inbox: viewInbox, points: viewPoints, bilan: viewBilan, settings: viewSettings };
  const v = (views[S.view] || viewToday)();
  const showFab = ['today', 'inbox', 'edt'].includes(S.view);
  app.replaceChildren(...[v, showFab ? h('button', { class: 'fab', 'aria-label': 'Ajouter une tâche', onclick: () => openTaskSheet() }, icon('plus', 26, 2.5)) : null, nav()].filter(Boolean));
  if (S.focus) document.body.append(renderFocus());
  tick();
}
function go(view) { S.view = view; window.scrollTo(0, 0); render(); }
function nav() {
  const inboxCount = S.tasks.filter((t) => !t.date && !t.done).length;
  const revCount = dueRevisions().length;
  const b = (id, label, ic, badge) => h('button', { class: S.view === id ? 'on' : '', onclick: () => go(id) },
    icon(ic, 22), label, badge ? h('span', { class: 'badge' }, badge) : null);
  return h('nav', { class: 'tabs' }, h('div', { class: 'in' },
    b('today', "Aujourd'hui", 'sun'), b('edt', 'EDT', 'cal'), b('revisions', 'Révisions', 'book', revCount), b('inbox', 'Réception', 'inbox', inboxCount)));
}
function topBar(sub, title, extra) {
  return h('div', { class: 'top' },
    h('div', { class: 'grow' }, h('div', { class: 'sub' }, sub), h('h1', null, title)),
    h('div', { class: 'row' }, extra));
}
function backBar(title, to = 'today') {
  return h('div', { class: 'row', style: 'gap:12px' },
    h('button', { class: 'icon-btn', 'aria-label': 'Retour', onclick: () => go(to) }, icon('left', 18)),
    h('h1', { style: 'margin:0;font-size:26px' }, title));
}

// ---------- Aujourd'hui ----------
function viewToday() {
  const todays = S.tasks.filter((t) => t.date === S.today);
  const main = todays.find((t) => t.main);
  const rest = todays.filter((t) => !t.main && !t.done).sort(sortTasks);
  const done = todays.filter((t) => !t.main && t.done);
  const doneCount = todays.filter((t) => t.done).length;
  const pct = todays.length ? Math.round((doneCount / todays.length) * 100) : 0;
  const revs = dueRevisions();
  const isSunday = L.parseDay(S.today).getDay() === 0;
  const week = L.mondayOf(S.today);

  return h('div', { class: 'page' },
    topBar(L.longDate(S.today), "Aujourd'hui", [
      h('button', { class: 'chip-pts', 'aria-label': 'Mes points', onclick: () => go('points') }, icon('star', 16), pointsTotal()),
      h('button', { class: 'icon-btn', 'aria-label': 'Changer de thème', onclick: () => applyTheme(isDark() ? 'light' : 'dark') }, icon(isDark() ? 'sun' : 'moon')),
      h('button', { class: 'icon-btn', 'aria-label': 'Réglages', onclick: () => go('settings') }, icon('gear', 18))
    ]),
    S.settings.weekGoal && S.settings.weekGoalWeek === week ? h('div', { class: 'banner', style: 'cursor:default' }, icon('star', 16), h('span', null, 'Objectif de la semaine : ', h('b', null, S.settings.weekGoal))) : null,
    isSunday && S.settings.bilanWeek !== week ? h('button', { class: 'banner', onclick: () => go('bilan') }, icon('cal', 18), h('span', { class: 'grow' }, 'C\'est dimanche : fais ton bilan de la semaine (5 min)'), icon('right', 16)) : null,
    todays.length ? h('div', { class: 'progress' },
      h('div', { class: 'row small muted', style: 'justify-content:space-between;font-weight:500' }, h('span', null, `${doneCount} sur ${todays.length} faites`), h('span', null, `${pct} %`)),
      h('div', { class: 'bar' }, h('div', { style: `width:${pct}%` }))) : null,
    h('div', { style: 'display:flex;flex-direction:column;gap:10px' },
      h('div', { class: 'label accent' }, 'Tâche principale'),
      main ? mainCard(main) : h('div', { class: 'empty-main' }, todays.length ? 'Touche l\'étoile d\'une tâche pour en faire ta tâche principale.' : 'Rien de prévu. Ajoute ta première tâche avec le bouton +.')),
    rest.length || done.length ? h('div', null,
      h('div', { class: 'label', style: 'margin-bottom:4px' }, 'Le reste de la journée'),
      rest.map(taskRow),
      done.length ? h('button', { class: 'btn ghost sm', style: 'margin-top:6px;padding:0', onclick: () => { S.showDone = !S.showDone; render(); } },
        S.showDone ? `Masquer les tâches faites (${done.length})` : `Voir les tâches faites (${done.length})`) : null,
      S.showDone ? done.map(taskRow) : null) : null,
    revs.length ? h('div', { style: 'display:flex;flex-direction:column;gap:8px' },
      h('div', { class: 'label' }, 'Révisions du jour'),
      h('div', { class: 'cards2' }, revs.map(revCard))) : null
  );
}
function sortTasks(a, b) {
  return (a.time || '99').localeCompare(b.time || '99') || (a.createdDay || '').localeCompare(b.createdDay || '');
}
function taskMeta(t) {
  const parts = [catDot(t.cat), (CATS[t.cat] || CATS.perso).name];
  if (t.time) parts.push(' · ' + t.time.replace(':', ' h '));
  if (t.est) parts.push(' · ' + L.fmtMin(t.est));
  const sp = L.spentNow(t);
  if (sp >= 60 || t.timerStart) parts.push(h('span', null, ' · ', h('span', { 'data-tick': t.id }, L.fmtClock(sp)), ' passées'));
  if (t.source === 'pronote') parts.push(h('span', { class: 'tag blue' }, 'Pronote'));
  if ((t.reports || 0) >= 2) parts.push(h('span', { class: 'tag orange' }, `reportée ${t.reports}×`));
  if (t.link) parts.push(h('a', { href: t.link, target: '_blank', rel: 'noopener noreferrer', onclick: (e) => e.stopPropagation() }, 'lien'));
  return h('div', { class: 'meta' }, parts);
}
function checkBtn(t, big) {
  return h('button', { class: `check${t.done ? ' on' : ''}${big ? ' big' : ''}`, 'aria-label': t.done ? 'Marquer comme pas faite' : 'Marquer comme faite', onclick: () => toggleDone(t) },
    t.done ? icon('check', big ? 16 : 14, 3) : null);
}
function mainCard(t) {
  return h('div', { class: `main-card${t.done ? ' done' : ''}` },
    checkBtn(t, true),
    h('div', { class: 'grow' },
      h('div', { class: 't', onclick: () => openTaskSheet(t) }, t.title),
      taskMeta(t),
      !t.done ? h('div', { class: 'row', style: 'flex-wrap:wrap' },
        h('button', { class: `timer-btn${t.timerStart ? ' on' : ''}`, onclick: () => toggleTimer(t) }, icon(t.timerStart ? 'pause' : 'play', 14),
          t.timerStart ? h('span', null, 'En cours · ', h('span', { 'data-tick': t.id }, L.fmtClock(L.spentNow(t)))) : (t.est ? `Démarrer · ${L.fmtMin(t.est)} estimées` : 'Démarrer le chrono')),
        h('button', { class: 'timer-btn', onclick: () => openFocus(t) }, icon('focus', 14), 'Focus')) : null));
}
function taskRow(t) {
  return h('div', { class: `task${t.done ? ' done' : ''}` },
    checkBtn(t),
    h('div', { class: 'grow' }, h('div', { class: 't', onclick: () => openTaskSheet(t) }, t.title), taskMeta(t)),
    !t.done ? h('button', { class: `mini${t.timerStart ? ' on' : ''}`, 'aria-label': t.timerStart ? 'Arrêter le chrono' : 'Démarrer le chrono', onclick: () => toggleTimer(t) }, icon(t.timerStart ? 'pause' : 'clock', 18)) : null,
    !t.done && t.date ? h('button', { class: 'mini', 'aria-label': 'Faire de cette tâche la tâche principale', onclick: () => setMain(t) }, icon('star', 18)) : null);
}
function revCard(r) {
  const late = r.nextDate < S.today ? ` · en retard de ${L.diffDays(r.nextDate, S.today)} j` : '';
  return h('button', { class: `rev-card bg-${r.kind}`, onclick: () => startSession(r) },
    h('span', { class: 't' }, r.title),
    h('span', { class: 's' }, `${r.kind === 'coran' ? 'Coran' : 'BTS'} · ${L.stepLabel(r.step)}${late}`));
}

// ---------- Réception + À venir ----------
function viewInbox() {
  const inbox = S.tasks.filter((t) => !t.date && !t.done);
  const upcoming = S.tasks.filter((t) => t.date && t.date > S.today && !t.done).sort((a, b) => a.date.localeCompare(b.date) || sortTasks(a, b));
  const groups = {};
  upcoming.forEach((t) => { (groups[t.date] = groups[t.date] || []).push(t); });
  return h('div', { class: 'page' },
    topBar(inbox.length ? `${inbox.length} idée${inbox.length > 1 ? 's' : ''} à trier` : 'Tout est trié', 'Réception'),
    inbox.length ? inbox.map((t) => h('div', { class: 'card' },
      h('div', { style: 'font-size:15px;font-weight:500;overflow-wrap:anywhere;cursor:pointer', onclick: () => openTaskSheet(t) }, t.title),
      h('div', { class: 'row' },
        h('button', { class: 'pill sm on', onclick: () => updTask(t.id, { date: S.today }) }, "Aujourd'hui"),
        h('button', { class: 'pill sm', onclick: () => updTask(t.id, { date: L.addDays(S.today, 1) }) }, 'Demain'),
        h('button', { class: 'pill sm', onclick: () => pickDate(t.date || S.today, (d) => updTask(t.id, { date: d })) }, 'Une date'),
        h('button', { class: 'mini', style: 'margin-left:auto', 'aria-label': 'Supprimer', onclick: () => deleteTask(t) }, icon('trash', 16)))))
      : h('div', { class: 'empty-main' }, 'Note ici tout ce qui te passe par la tête avec le bouton +, sans choisir de date.'),
    upcoming.length ? h('div', { style: 'display:flex;flex-direction:column;gap:6px' },
      h('div', { class: 'label', style: 'margin-top:8px' }, 'À venir'),
      Object.entries(groups).map(([d, ts]) => h('div', null,
        h('div', { class: 'small', style: 'font-weight:600;margin-top:8px' }, L.dayLabel(d, S.today)),
        ts.map(taskRow)))) : null);
}

// ---------- Révisions ----------
function viewRevisions() {
  const due = dueRevisions();
  const later = S.revisions.filter((r) => r.nextDate > S.today).sort((a, b) => a.nextDate.localeCompare(b.nextDate));
  return h('div', { class: 'page' },
    topBar(due.length ? `${due.length} à faire aujourd'hui` : 'Rien à réviser aujourd\'hui', 'Révisions'),
    h('div', { class: 'row', style: 'flex-wrap:wrap' },
      h('button', { class: 'btn sm', onclick: () => openRevisionSheet({ kind: 'bts' }) }, icon('plus', 16), 'Cours BTS'),
      h('button', { class: 'btn sm line', onclick: () => openRevisionSheet({ kind: 'coran' }) }, icon('plus', 16), 'Coran'),
      h('button', { class: 'btn sm line', onclick: () => openExamSheet() }, icon('cal', 16), 'Contrôle')),
    due.length ? h('div', { class: 'cards2' }, due.map(revCard)) : h('div', { class: 'empty-main' }, 'Après un cours, appuie sur « J\'ai vu ce cours » dans l\'EDT ou ajoute un chapitre ici. Les révisions arrivent toutes seules à J+1, J+3, J+7, J+14 et J+30.'),
    later.length ? h('div', null,
      h('div', { class: 'label', style: 'margin:8px 0 4px' }, 'Prochaines révisions'),
      later.map((r) => h('div', { class: 'line-item' },
        h('span', { class: 'row grow' }, h('span', { class: 'dot', style: `background:var(--${r.kind === 'coran' ? 'coran' : 'bts'})` }), h('span', { style: 'overflow-wrap:anywhere' }, r.title)),
        h('span', { class: 'muted small', style: 'white-space:nowrap' }, `${L.dayLabel(r.nextDate, S.today)} · ${L.stepLabel(r.step)}`),
        h('button', { class: 'mini', 'aria-label': 'Modifier', onclick: () => openRevisionSheet(r) }, icon('gear', 16))))) : null);
}

// ---------- Session de révision ----------
function startSession(r) { S.session = { id: r.id, start: null, spent: 0 }; render(); }
function sessionSpent() { const s = S.session; return s.spent + (s.start ? (Date.now() - s.start) / 1000 : 0); }
function viewSession() {
  const r = S.revisions.find((x) => x.id === S.session.id);
  if (!r) { S.session = null; return viewToday(); }
  const close = () => { S.session = null; render(); };
  const toggle = () => { const s = S.session; if (s.start) { s.spent = sessionSpent(); s.start = null; } else s.start = Date.now(); render(); };
  const rate = async (rating) => { const sp = sessionSpent(); S.session = null; render(); await rateRevision(r, rating, sp); };
  const prev = (rating) => { const n = L.nextRevision(r.step, rating, S.today); return `dans ${L.diffDays(S.today, n.nextDate)} j`; };
  const stepIdx = Math.min(r.step, 4);
  return h('div', { class: 'page', style: 'padding-bottom:40px' },
    h('div', { class: 'row', style: 'justify-content:space-between' },
      h('button', { class: 'icon-btn', 'aria-label': 'Retour', onclick: close }, icon('left', 18)),
      h('div', { class: 'small muted', style: 'font-weight:600' }, `${dueRevisions().length} révision(s) aujourd'hui`)),
    h('div', null,
      h('div', { class: 'row small muted' }, h('span', { class: 'dot', style: `background:var(--${r.kind === 'coran' ? 'coran' : 'bts'})` }), `${r.kind === 'coran' ? 'Coran' : 'BTS'} · ajouté le ${L.longDate(r.createdDay).toLowerCase()}`),
      h('h1', null, r.title)),
    h('div', { class: 'steps' }, L.STEPS.map((n, i) => h('div', { class: i < stepIdx ? 'done' : i === stepIdx ? 'cur' : '' }, h('i'), `J+${n}`))),
    h('div', { class: 'tip' }, r.kind === 'coran'
      ? h('span', null, h('b', null, 'Récite de mémoire d\'abord. '), 'Vérifie ensuite, et reprends les passages où tu as hésité.')
      : h('span', null, h('b', null, 'Relis 5 min, puis ferme le cours. '), 'Refais un exo ou explique le chapitre à voix haute, de tête.')),
    r.link ? h('a', { class: 'link-card', href: r.link, target: '_blank', rel: 'noopener noreferrer' },
      h('span', { class: 'ic' }, icon('book', 22)),
      h('span', { class: 'grow' }, h('div', { style: 'font-size:16px;font-weight:600' }, r.kind === 'coran' ? 'Écouter / lire' : 'Ouvrir le cours'), h('div', { class: 'xs muted', style: 'overflow-wrap:anywhere' }, new URL(r.link).host)),
      icon('ext', 18)) : null,
    r.kind === 'coran' && HIFZ_URL && !r.link ? h('a', { class: 'link-card', href: HIFZ_URL, target: '_blank', rel: 'noopener noreferrer' }, h('span', { class: 'ic' }, icon('book', 22)), h('span', { class: 'grow', style: 'font-weight:600' }, 'Écouter dans Hifz'), icon('ext', 18)) : null,
    h('div', { class: 'card', style: 'flex-direction:row;align-items:center;justify-content:space-between;background:var(--bg2);border:none' },
      h('div', null, h('div', { class: 'xs muted', style: 'font-weight:500' }, 'Temps passé'), h('div', { class: 'big-clock', 'data-session': '1' }, L.fmtClock(sessionSpent()))),
      h('button', { class: 'btn sm', onclick: toggle }, icon(S.session.start ? 'pause' : 'play', 14), S.session.start ? 'Pause' : 'Démarrer')),
    h('div', { style: 'display:flex;flex-direction:column;gap:10px;margin-top:8px' },
      h('div', { style: 'font-size:14px;font-weight:600' }, 'C\'était comment ?'),
      h('div', { class: 'rates' },
        h('button', { class: 'r-dur', onclick: () => rate('dur') }, h('b', null, 'Dur'), h('span', null, prev('dur'))),
        h('button', { class: 'r-moyen', onclick: () => rate('moyen') }, h('b', null, 'Moyen'), h('span', null, prev('moyen'))),
        h('button', { class: 'r-facile', onclick: () => rate('facile') }, h('b', null, 'Facile'), h('span', null, prev('facile'))))));
}

// ---------- EDT (Pronote via ton serveur) ----------
// Import de l'EDT : fichier .ics exporté de Pronote, ou lien iCal (si Pronote autorise la lecture depuis le site)
async function importIcsText(text, source) {
  const all = L.parseIcs(text);
  if (!all.length) throw new Error("Aucun cours trouvé dans ce fichier. Vérifie que c'est bien l'export iCal (.ics) de l'emploi du temps Pronote.");
  return importLessons(all, source);
}
async function importLessons(all, source) {
  const min = L.addDays(L.mondayOf(S.today), -7), max = L.addDays(L.mondayOf(S.today), 7 * 30);
  const weeks = Object.entries(L.groupByWeek(all)).filter(([wk]) => wk >= min && wk <= max);
  const batch = F.writeBatch(db);
  for (const [wk, ls] of weeks) {
    batch.set(ref('edt', wk), {
      lessons: ls.slice(0, 150).map((l) => ({ id: l.id, subject: l.subject, start: l.start, end: l.end, rooms: l.rooms, teachers: l.teachers, canceled: l.canceled })),
      source: source === 'lien' ? 'lien' : 'fichier', updatedAt: now()
    });
  }
  await batch.commit();
  return { count: weeks.reduce((n, [, ls]) => n + ls.length, 0), weeks: weeks.length };
}
async function handleIcsFile(f) {
    if (!f) return;
    if (f.size > 5 * 1024 * 1024) return showError('Import EDT', new Error('Fichier trop gros (5 Mo max).'));
    S.edt.loading = true; S.edt.error = null; render();
    try { const r = await importIcsText(await f.text(), 'fichier'); toast(`${r.count} cours importés (${r.weeks} semaines)`); }
    catch (e) { S.edt.error = e.message; showError('Import EDT', e); }
    finally { S.edt.loading = false; render(); }
}
// Bouton « Importer un fichier .ics » : un vrai champ fichier (plus fiable sur téléphone)
function icsButton(cls = 'btn sm') {
  const inp = h('input', { type: 'file', accept: '.ics,text/calendar', 'aria-label': 'Fichier iCal de l\'emploi du temps', style: 'position:absolute;width:1px;height:1px;opacity:0;overflow:hidden' });
  inp.addEventListener('change', () => { const f = inp.files && inp.files[0]; inp.value = ''; handleIcsFile(f); });
  return h('label', { class: cls, style: 'position:relative;cursor:pointer' }, inp, 'Importer un fichier .ics');
}
function pickIcsFile() {
  const inp = h('input', { type: 'file', accept: '.ics,text/calendar', style: 'display:none' });
  inp.addEventListener('change', () => { const f = inp.files && inp.files[0]; inp.remove(); handleIcsFile(f); });
  document.body.append(inp);
  inp.click();
}
async function refreshFromLink(silent) {
  const url = S.settings.icalUrl;
  if (!url) return pickIcsFile();
  S.edt.loading = true; S.edt.error = null; if (!silent) render();
  try {
    let res;
    try { res = await fetch(url, { cache: 'no-store' }); }
    catch (e) { throw new Error("Pronote bloque la lecture directe de ce lien depuis le site (sécurité CORS du navigateur). Utilise plutôt « Importer un fichier .ics » : télécharge l'export iCal dans Pronote puis choisis le fichier."); }
    if (!res.ok) throw new Error(`Pronote a répondu ${res.status}. Le lien iCal a peut-être changé : recopie-le depuis Pronote.`);
    const r = await importIcsText(await res.text(), 'lien');
    try { localStorage.setItem('icalOk', S.today); } catch {}
    if (!silent) toast(`${r.count} cours mis à jour`);
  } catch (e) {
    try { localStorage.removeItem('icalOk'); } catch {}
    S.edt.error = e.message; if (!silent) showError('Mise à jour de l\'EDT', e);
  } finally { S.edt.loading = false; render(); }
}
// Import direct depuis la page Pronote : le lien #import=<données> est fabriqué dans l'onglet Pronote.
// Rien n'est écrit sans confirmation (un lien piégé ne peut pas remplacer l'EDT en silence).
let hashImportDone = false;
function checkHashImport() {
  if (hashImportDone || !location.hash.startsWith('#import=')) return;
  hashImportDone = true;
  const raw = location.hash.slice(8);
  history.replaceState(null, '', location.pathname + location.search);
  let rows;
  try {
    const b64 = raw.replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(b64);
    rows = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
  } catch (e) { return showError('Import depuis Pronote', new Error('Lien d\'import illisible.')); }
  const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
  const lessons = (Array.isArray(rows) ? rows : []).slice(0, 2000).filter((r) => Array.isArray(r) && Number.isFinite(r[0]) && Number.isFinite(r[1]) && r[1] > r[0])
    .map((r, i) => ({ id: `p${r[0]}-${i}`, start: r[0], end: r[1], subject: (str(r[2], 110) || 'Cours') + (r[6] ? ' (DS)' : ''), teachers: r[3] ? [str(r[3], 80)] : [], rooms: r[4] ? [str(r[4], 40)] : [], canceled: !!r[7], status: str(r[5], 60) }));
  if (!lessons.length) return showError('Import depuis Pronote', new Error('Aucun cours dans le lien.'));
  const first = L.dayKey(new Date(lessons[0].start)), last = L.dayKey(new Date(lessons[lessons.length - 1].start));
  const ov = sheet(h('h2', null, 'Importer ton emploi du temps ?'),
    h('div', { class: 'muted', style: 'line-height:1.5' }, `${lessons.length} cours venant de Pronote, du ${L.longDate(first).toLowerCase()} au ${L.longDate(last).toLowerCase()}. Les semaines concernées seront remplacées.`),
    h('button', { class: 'btn', onclick: async () => {
      ov.remove();
      try { const r = await importLessons(lessons, 'fichier'); toast(`${r.count} cours importés (${r.weeks} semaines)`); go('edt'); }
      catch (e) { showError('Import depuis Pronote', e); }
    } }, 'Importer'),
    h('button', { class: 'btn ghost', onclick: () => ov.remove() }, 'Annuler'));
}

// Mise à jour automatique une fois par jour si le lien a déjà marché sur cet appareil
setTimeout(() => {
  try { const ok = localStorage.getItem('icalOk'); if (ok && ok !== S.today && S.user && S.settings.icalUrl) refreshFromLink(true); } catch {}
}, 4000);
function viewEdt() {
  const e = S.edt;
  const days = Array.from({ length: 6 }, (_, i) => L.addDays(e.weekStart, i));
  const wkData = S.edtWeeks[e.weekStart];
  const lessons = ((wkData && wkData.lessons) || []).filter((l) => L.dayKey(new Date(l.start)) === e.sel).sort((a, b) => a.start - b.start);
  const tasks = S.tasks.filter((t) => t.date === e.sel).sort(sortTasks);
  const hhmm = (ms) => { const d = new Date(ms); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
  const free = L.freeSlots(lessons, 30);
  const items = [...lessons.map((l) => ({ type: 'l', at: l.start, l })), ...free.map((f) => ({ type: 'f', at: f.start, f }))].sort((a, b) => a.at - b.at);
  const setWeek = (n) => { e.weekStart = L.addDays(e.weekStart, 7 * n); e.sel = e.weekStart; render(); };
  const hasAny = Object.keys(S.edtWeeks).length > 0;
  return h('div', { class: 'page' },
    topBar(L.longDate(e.sel), 'Emploi du temps', [
      h('button', { class: 'icon-btn', 'aria-label': S.settings.icalUrl ? 'Mettre à jour depuis Pronote' : 'Importer un fichier .ics', onclick: () => refreshFromLink(false), disabled: e.loading }, icon('refresh', 18))]),
    h('div', { class: 'daybar' },
      h('button', { class: 'icon-btn', style: 'width:36px;height:36px', 'aria-label': 'Semaine précédente', onclick: () => setWeek(-1) }, icon('left', 16)),
      h('div', { class: 'days' }, days.map((d) => h('button', { class: `${d === e.sel ? 'on' : ''} ${d === S.today ? 'today' : ''}`, onclick: () => { e.sel = d; render(); } },
        h('span', null, L.shortDay(d)), h('b', null, L.parseDay(d).getDate())))),
      h('button', { class: 'icon-btn', style: 'width:36px;height:36px', 'aria-label': 'Semaine suivante', onclick: () => setWeek(1) }, icon('right', 16))),
    !hasAny && !(S.sync && S.sync.ok) ? h('div', { class: 'card' }, h('b', null, 'Importe ton emploi du temps'),
      h('div', { class: 'small muted', style: 'line-height:1.5' }, 'Dans Pronote : onglet Emploi du temps → icône iCal (exporter) → télécharge le fichier .ics. Puis choisis-le ici. À refaire quand l\'EDT change.'),
      icsButton()) : null,
    e.error ? h('div', { class: 'card', style: 'border-color:var(--danger)' }, h('b', { class: 'danger-text' }, 'L\'emploi du temps n\'a pas pu être mis à jour'), h('div', { class: 'small', style: 'overflow-wrap:anywhere' }, e.error)) : null,
    e.loading ? h('div', { class: 'muted small' }, 'Import en cours…') : null,
    items.length ? h('div', { style: 'display:flex;flex-direction:column;gap:10px' }, items.map((it) => it.type === 'f'
      ? h('div', { class: 'slot' }, h('div', { class: 'h' }, hhmm(it.f.start)), h('div', { class: 'free' }, `Libre · ${L.fmtMin(it.f.min)}`))
      : lessonRow(it.l, hhmm))) : (hasAny && !e.loading ? h('div', { class: 'empty-main' }, wkData ? 'Pas de cours ce jour-là.' : 'Pas de cours importé pour cette semaine.') : null),
    h('div', null,
      h('div', { class: 'label', style: 'margin:8px 0 4px' }, `Tâches · ${L.dayLabel(e.sel, S.today)}`),
      tasks.length ? tasks.map(taskRow) : h('div', { class: 'muted small' }, 'Aucune tâche ce jour-là.')),
    syncLine(),
    wkData && wkData.updatedAt && wkData.updatedAt.toDate ? h('div', { class: 'xs muted row' }, icon('refresh', 13), `${wkData.source === 'pronote' ? 'Synchronisé' : 'Importé'} ${wkData.updatedAt.toDate().toLocaleString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`) : null);
}
// État de la synchro automatique (GitHub Actions, toutes les heures)
function syncLine() {
  const y = S.sync;
  if (!y) return null;
  const when = (t) => (t && t.toDate ? t.toDate().toLocaleString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'jamais');
  if (y.ok) return h('div', { class: 'xs muted' }, `Synchro Pronote automatique toutes les heures · dernière réussie : ${when(y.lastSuccess)}`);
  return h('div', { class: 'card', style: 'border-color:var(--danger)' },
    h('b', { class: 'danger-text' }, 'La synchro automatique avec Pronote a échoué'),
    h('div', { class: 'small', style: 'overflow-wrap:anywhere' }, y.error || 'Erreur inconnue'),
    h('div', { class: 'xs muted' }, `Essai : ${when(y.lastRun)} · dernière réussie : ${when(y.lastSuccess)}. Détails : GitHub → dépôt ma-journee → Actions.`));
}
function lessonRow(l, hhmm) {
  const day = L.dayKey(new Date(l.start));
  return h('div', { class: 'slot' },
    h('div', { class: 'h' }, hhmm(l.start)),
    h('div', { class: `lesson${l.canceled ? ' canceled' : ''}`, style: l.color && !l.canceled ? `background:${cssColor(l.color)}` : null },
      h('div', { class: 'row', style: 'flex-wrap:wrap' }, h('span', { class: 't' }, l.subject || 'Cours'),
        l.canceled ? h('span', { class: 'tag red' }, l.status || 'Annulé') : (l.status ? h('span', { class: 'tag orange' }, l.status) : null),
        l.test ? h('span', { class: 'tag blue' }, 'Contrôle') : null),
      h('div', { class: 'xs', style: 'color:var(--soft)' }, [`${hhmm(l.start)} – ${hhmm(l.end)}`, (l.rooms || []).join(', '), (l.teachers || []).join(', ')].filter(Boolean).join(' · ')),
      !l.canceled ? h('div', { class: 'row', style: 'flex-wrap:wrap' },
        day <= S.today ? h('button', { class: 'pill sm', onclick: () => openRevisionSheet({ kind: 'bts', title: l.subject || '', fromLesson: true }) }, icon('book', 14), 'J\'ai vu ce cours') : null,
        l.test ? h('button', { class: 'pill sm', onclick: () => openExamSheet({ title: l.subject, date: day }) }, icon('cal', 14), 'Planifier mes révisions') : null) : null));
}
// Couleur Pronote (#RRGGBB) adoucie ; toute autre valeur est ignorée
function cssColor(c) {
  if (!/^#[0-9a-fA-F]{6}$/.test(c)) return 'var(--bg2)';
  return isDark() ? `${c}33` : `${c}26`;
}

// ---------- Points ----------
function viewPoints() {
  const total = pointsTotal();
  const vd = validDays();
  const st = L.streak(vd, S.today), best = Math.max(L.bestStreak(vd), st);
  const ws = L.mondayOf(S.today);
  const week = Array.from({ length: 7 }, (_, i) => L.addDays(ws, i));
  const today = (S.days[S.today] || {}).awarded || {};
  const labelFor = (k) => {
    if (k.startsWith('r_')) { const r = S.revisions.find((x) => 'r_' + x.id === k); return `Révision${r ? ' : ' + r.title : ''}`; }
    const t = S.tasks.find((x) => 't_' + x.id === k); return t ? t.title : 'Tâche supprimée';
  };
  // Calendrier d'assiduité : 18 semaines
  const start = L.addDays(L.mondayOf(S.today), -7 * 17);
  const cells = [];
  for (let i = 0; i < 18 * 7; i++) {
    const d = L.addDays(start, i);
    const p = dayPoints(d);
    const lvl = d > S.today ? '' : p >= 40 ? 'l3' : p >= 20 ? 'l2' : p > 0 ? 'l1' : '';
    cells.push(h('i', { class: lvl, title: `${d} : ${p} pts` }));
  }
  const ratios = S.stats.ratios || {};
  return h('div', { class: 'page', style: 'padding-bottom:30px' },
    backBar('Mes points'),
    h('div', { class: 'cards2' },
      h('div', { class: 'stat blue' }, h('span', { class: 'small muted' }, 'Total'), h('b', null, total), h('span', { class: 'small muted' }, `+${dayPoints(S.today)} aujourd'hui`)),
      h('div', { class: 'stat' }, h('span', { class: 'small muted' }, 'Série'), h('b', null, `${st} j`), h('span', { class: 'small muted' }, `Record : ${best}`))),
    h('div', { class: 'small muted', style: 'line-height:1.45' }, 'Une journée compte dans la série quand ta tâche principale est faite et toutes tes révisions du jour aussi.'),
    h('div', null, h('div', { class: 'label', style: 'margin-bottom:8px' }, 'Cette semaine'),
      h('div', { style: 'display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px' }, week.map((d) => {
        const p = dayPoints(d);
        const bg = (S.days[d] || {}).valid ? 'var(--accent)' : p > 0 ? '#93B4F8' : 'var(--line2)';
        return h('div', { style: 'display:flex;flex-direction:column;align-items:center;gap:6px' }, h('div', { style: `width:100%;height:36px;border-radius:10px;background:${bg}` }), h('span', { class: 'xs muted' }, L.shortDay(d)));
      }))),
    h('div', null, h('div', { class: 'label', style: 'margin-bottom:8px' }, 'Assiduité (18 semaines)'), h('div', { class: 'heat' }, cells)),
    h('div', null, h('div', { class: 'label', style: 'margin-bottom:4px' }, "Aujourd'hui"),
      Object.keys(today).length ? Object.entries(today).map(([k, v]) => h('div', { class: 'line-item' }, h('span', { style: 'overflow-wrap:anywhere' }, labelFor(k)), h('b', { style: 'color:var(--accent-strong)' }, `+${v}`)))
        : h('div', { class: 'muted small' }, 'Pas encore de points aujourd\'hui.')),
    h('div', { style: 'display:flex;flex-direction:column;gap:8px' }, h('div', { class: 'label' }, 'Tes estimations'),
      Object.keys(CATS).map((c) => {
        const r = ratios[c]; const ratio = L.ratioFor(ratios, c);
        return h('div', { class: 'row small' }, catDot(c), h('span', { class: 'grow' }, CATS[c].name),
          h('span', { class: 'muted' }, r ? `${r.n} mesure(s)` : 'pas de mesure'),
          h('b', { style: 'width:52px;text-align:right' }, ratio ? `×${ratio.toFixed(1).replace('.', ',')}` : '–'));
      }),
      h('div', { class: 'small muted', style: 'line-height:1.45' }, 'Lance le chrono sur tes tâches : après 3 mesures dans une catégorie, le site corrige tes estimations quand tu ajoutes une tâche.')),
    h('div', { class: 'card', style: 'background:var(--bg2);border:none' }, h('b', { class: 'small' }, 'Barème'),
      h('div', { class: 'small muted', style: 'line-height:1.6' }, `Tâche principale +${L.PTS.main} · Tâche prévue +${L.PTS.planned} · Tâche spontanée +${L.PTS.spont} (max ${L.PTS.spontMax}/jour, ${L.PTS.spontMinEst} min estimées minimum) · Révision à temps +${L.PTS.revision}, en retard +${L.PTS.revisionLate}`)),
    h('button', { class: 'btn line', onclick: () => go('bilan') }, 'Faire le bilan de la semaine'));
}

// ---------- Bilan de la semaine ----------
function viewBilan() {
  const ws = L.mondayOf(S.today);
  const end = L.addDays(ws, 6);
  const inWeek = (d) => d && d >= ws && d <= end;
  const done = S.tasks.filter((t) => t.done && inWeek(t.doneDay));
  const pts = Array.from({ length: 7 }, (_, i) => dayPoints(L.addDays(ws, i))).reduce((a, b) => a + b, 0);
  const revsDone = S.revisions.filter((r) => inWeek(r.lastDay)).length;
  const reported = S.tasks.filter((t) => !t.done && (t.reports || 0) >= 2).sort((a, b) => b.reports - a.reports).slice(0, 5);
  const timeSpent = done.reduce((a, t) => a + (t.spent || 0), 0) / 60;
  const nextWeek = L.addDays(ws, 7);
  const goalInput = h('input', { class: 'input', placeholder: 'Ex : finir le CR du TP réseau', maxlength: '150', value: S.settings.weekGoalWeek === nextWeek ? S.settings.weekGoal || '' : '' });
  return h('div', { class: 'page', style: 'padding-bottom:30px' },
    backBar('Bilan de la semaine', 'points'),
    h('div', { class: 'cards2' },
      h('div', { class: 'stat' }, h('span', { class: 'small muted' }, 'Tâches faites'), h('b', null, done.length)),
      h('div', { class: 'stat' }, h('span', { class: 'small muted' }, 'Points'), h('b', null, pts)),
      h('div', { class: 'stat' }, h('span', { class: 'small muted' }, 'Révisions'), h('b', null, revsDone)),
      h('div', { class: 'stat' }, h('span', { class: 'small muted' }, 'Temps chronométré'), h('b', { style: 'font-size:24px' }, L.fmtMin(timeSpent)))),
    reported.length ? h('div', { class: 'card' }, h('b', null, 'Tu repousses souvent :'),
      reported.map((t) => h('div', { class: 'line-item' }, h('span', { style: 'overflow-wrap:anywhere' }, t.title), h('span', { class: 'tag orange' }, `${t.reports}×`))),
      h('div', { class: 'small muted', style: 'line-height:1.45' }, 'Découpe-les en plus petites tâches, fais-en ta tâche principale, ou supprime-les si elles ne comptent plus.')) : null,
    h('label', { class: 'field' }, h('span', null, 'Ta tâche la plus importante de la semaine prochaine'), goalInput),
    h('button', { class: 'btn', onclick: async () => { await saveSettings({ weekGoal: L.clampStr(goalInput.value.trim(), 150), weekGoalWeek: nextWeek, bilanWeek: ws }); toast('Bilan enregistré'); go('today'); } }, 'Enregistrer le bilan'));
}

// ---------- Réglages ----------
function viewSettings() {
  const theme = (() => { try { return localStorage.getItem('theme') || 'auto'; } catch { return 'auto'; } })();
  const urlInput = h('input', { class: 'input', type: 'url', placeholder: 'Lien iCal Pronote (optionnel)', value: S.settings.icalUrl || '' });
  const JS = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
  return h('div', { class: 'page', style: 'padding-bottom:30px' },
    backBar('Réglages'),
    h('div', { class: 'field' }, h('span', null, 'Thème'), h('div', { class: 'pills' },
      [['auto', 'Auto'], ['light', 'Clair'], ['dark', 'Sombre']].map(([v, l]) => h('button', { class: `pill${theme === v ? ' on' : ''}`, onclick: () => { applyTheme(v); render(); } }, l)))),
    h('div', { class: 'field' }, h('span', null, 'Emploi du temps Pronote'),
      h('div', { class: 'small muted', style: 'line-height:1.5' }, 'Pronote → onglet Emploi du temps → icône iCal. Télécharge le fichier .ics et importe-le, ou colle le lien iCal : le site essaiera de se mettre à jour tout seul (ça ne marche que si Pronote l\'autorise).'),
      icsButton(),
      urlInput,
      h('div', { class: 'row' },
        h('button', { class: 'btn sm line', onclick: async () => {
          const raw = urlInput.value.trim();
          const u = L.safeUrl(raw);
          if (raw && (!u || !u.startsWith('https://'))) return showError('Lien iCal', new Error('Le lien doit commencer par https://'));
          await saveSettings({ icalUrl: u || '' });
          S.settings.icalUrl = u || '';
          if (u) { toast('Lien enregistré, test…'); refreshFromLink(false); } else toast('Lien retiré');
        } }, 'Enregistrer le lien et tester'))),
    h('div', { style: 'display:flex;flex-direction:column;gap:8px' },
      h('div', { class: 'label' }, 'Tâches récurrentes'),
      S.recurring.length ? S.recurring.map((r) => h('div', { class: 'line-item' },
        h('span', { class: 'row grow' }, catDot(r.cat), h('span', { style: 'overflow-wrap:anywhere' }, r.title)),
        h('span', { class: 'xs muted' }, (r.days || []).slice().sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((d) => JS[d]).join(' ') + (r.est ? ' · ' + L.fmtMin(r.est) : '')),
        h('button', { class: 'mini', 'aria-label': 'Supprimer la tâche récurrente', onclick: () => act('Suppression', () => F.deleteDoc(ref('recurring', r.id))) }, icon('trash', 16))))
        : h('div', { class: 'small muted' }, 'Ex : « Salle » le lundi, le mercredi et le vendredi.'),
      h('button', { class: 'btn sm line', onclick: openRecurringSheet }, icon('plus', 16), 'Ajouter une tâche récurrente')),
    h('div', { style: 'display:flex;flex-direction:column;gap:8px' },
      h('div', { class: 'label' }, 'Compte'),
      h('div', { class: 'small muted' }, `Connecté : ${S.user.email || S.user.uid}`),
      h('div', { class: 'row', style: 'flex-wrap:wrap' },
        h('button', { class: 'btn sm line', onclick: exportJson }, 'Exporter mes données'),
        h('button', { class: 'btn sm danger', onclick: () => act('Déconnexion', () => A.signOut(auth)) }, 'Se déconnecter'))));
}
function exportJson() {
  const data = { exportedAt: new Date().toISOString(), tasks: S.tasks, revisions: S.revisions, recurring: S.recurring, days: S.days, stats: S.stats, settings: S.settings };
  const blob = new Blob([JSON.stringify(data, (k, v) => (v && typeof v.toDate === 'function' ? v.toDate().toISOString() : v), 2)], { type: 'application/json' });
  const a = h('a', { download: `ma-journee-${S.today}.json` });
  a.href = URL.createObjectURL(blob); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// =====================================================================
// Feuilles (modales)
// =====================================================================
function sheet(...content) {
  const ov = h('div', { class: 'overlay', onclick: (e) => { if (e.target === ov) ov.remove(); } },
    h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true' }, h('div', { class: 'grab' }), content));
  document.body.append(ov);
  const first = ov.querySelector('input:not([type=date]),textarea');
  if (first) setTimeout(() => first.focus(), 50);
  return ov;
}
function pickDate(initial, cb) {
  const inp = h('input', { class: 'input', type: 'date', value: initial, min: S.today });
  const ov = sheet(h('h2', null, 'Choisir une date'), inp,
    h('button', { class: 'btn', onclick: () => { if (inp.value) { cb(inp.value); ov.remove(); } } }, 'Valider'));
}
const EST_CHOICES = [5, 15, 30, 45, 60, 90, 120];

// Ajout / modification de tâche
function openTaskSheet(t) {
  const isNew = !t;
  const st = { date: isNew ? S.today : t.date, cat: isNew ? 'bts' : t.cat, est: isNew ? 30 : t.est, main: isNew ? false : t.main, time: isNew ? null : t.time };
  const title = h('input', { class: 'input', placeholder: 'Ex : réviser maths demain 18h 30min #bts', maxlength: '200', value: isNew ? '' : t.title });
  const link = h('input', { class: 'input', type: 'url', placeholder: 'Lien (optionnel)', value: isNew ? '' : t.link || '' });
  const hint = h('div', { class: 'hint hidden' });
  const dateBox = h('div', { class: 'pills' }), catBox = h('div', { class: 'pills' }), estBox = h('div', { class: 'pills' }), sugg = h('div');
  const drawDate = () => {
    const opts = [[S.today, "Aujourd'hui"], [L.addDays(S.today, 1), 'Demain'], [null, 'Réception']];
    const custom = st.date && !opts.some(([d]) => d === st.date);
    dateBox.replaceChildren(...[...opts.map(([d, l]) => h('button', { class: `pill${st.date === d ? ' on' : ''}`, onclick: () => { st.date = d; drawAll(); } }, l)),
      h('button', { class: `pill${custom ? ' on' : ''}`, onclick: () => pickDate(st.date || S.today, (d) => { st.date = d; drawAll(); }) }, custom ? L.dayLabel(st.date, S.today) : 'Choisir…'),
      st.time ? h('span', { class: 'pill', style: 'cursor:default' }, `à ${st.time.replace(':', ' h ')}`, h('button', { class: 'mini', style: 'width:22px;height:22px', 'aria-label': "Retirer l'heure", onclick: () => { st.time = null; drawAll(); } }, '×')) : null].filter(Boolean));
  };
  const drawCat = () => catBox.replaceChildren(...Object.entries(CATS).map(([c, v]) => h('button', { class: `pill${st.cat === c ? ' on' : ''}`, onclick: () => { st.cat = c; drawAll(); } }, catDot(c), v.name)));
  const drawEst = () => {
    estBox.replaceChildren(...[...EST_CHOICES.map((m) => h('button', { class: `pill sm${st.est === m ? ' on' : ''}`, onclick: () => { st.est = m; drawAll(); } }, L.fmtMin(m))),
      !EST_CHOICES.includes(st.est) && st.est ? h('span', { class: 'pill sm on' }, L.fmtMin(st.est)) : null].filter(Boolean));
    const ratio = L.ratioFor(S.stats.ratios, st.cat);
    const s = L.suggestEst(st.est, ratio);
    sugg.replaceChildren(ratio && s && s !== st.est ? h('button', { class: 'hint', style: 'border:none;text-align:left;width:100%', onclick: () => { st.est = s; drawAll(); } },
      `En ${CATS[st.cat].name}, tu mets ×${ratio.toFixed(1).replace('.', ',')} le temps prévu → prévois plutôt ${L.fmtMin(s)} (toucher pour appliquer)`) : '');
  };
  const mainBtn = h('button', { class: 'pill' });
  const drawMain = () => { mainBtn.className = `pill${st.main ? ' on' : ''}`; mainBtn.replaceChildren(icon('star', 14), 'Tâche principale'); };
  mainBtn.onclick = () => { st.main = !st.main; drawMain(); };
  const drawAll = () => { drawDate(); drawCat(); drawEst(); drawMain(); };
  title.addEventListener('input', () => {
    if (!isNew) return;
    const p = L.parseQuick(title.value, S.today);
    const bits = [];
    if (p.date) { st.date = p.date; bits.push(L.dayLabel(p.date, S.today)); }
    if (p.time) { st.time = p.time; bits.push(p.time.replace(':', ' h ')); }
    if (p.est) { st.est = p.est; bits.push(L.fmtMin(p.est)); }
    if (p.cat) { st.cat = p.cat; bits.push(CATS[p.cat].name); }
    hint.classList.toggle('hidden', !bits.length);
    hint.textContent = bits.length ? `Compris : ${bits.join(' · ')}` : '';
    drawAll();
  });
  drawAll();
  const save = async () => {
    const raw = title.value;
    const cleanTitle = isNew ? L.parseQuick(raw, S.today).title || raw.trim() : raw.trim();
    if (!cleanTitle) return toast('Écris un titre');
    const l = link.value.trim();
    if (l && !L.safeUrl(l)) return showError('Lien', new Error('Le lien doit commencer par https:// ou http://'));
    ov.remove();
    if (isNew) return addTask({ title: cleanTitle, date: st.date, cat: st.cat, est: st.est, main: st.main && !!st.date, time: st.time, link: l });
    const batch = F.writeBatch(db);
    const patch = { title: L.clampStr(cleanTitle, 200), date: st.date || null, cat: st.cat, est: st.est || 0, main: st.main && !!st.date, time: st.time || null, link: L.safeUrl(l) || null, updatedAt: now() };
    if (patch.main) clearMainOn(batch, patch.date, t.id);
    batch.update(ref('tasks', t.id), patch);
    await act('Modification', () => batch.commit());
  };
  title.addEventListener('keydown', (e) => { if (e.key === 'Enter') save(); });
  const ov = sheet(
    h('h2', null, isNew ? 'Nouvelle tâche' : 'Modifier la tâche'),
    h('label', { class: 'field' }, h('span', null, "Qu'est-ce que tu dois faire ?"), title), hint,
    h('div', { class: 'field' }, h('span', null, 'Quand ?'), dateBox),
    h('div', { class: 'field' }, h('span', null, 'Catégorie'), catBox),
    h('div', { class: 'field' }, h('span', null, 'Temps estimé'), estBox, sugg),
    h('div', { class: 'pills' }, mainBtn), link,
    h('button', { class: 'btn', onclick: save }, isNew ? 'Ajouter' : 'Enregistrer'),
    !isNew ? h('div', { class: 'row' },
      h('button', { class: 'btn sm line grow', onclick: () => { ov.remove(); openRevisionSheet({ kind: 'bts', title: t.title }); } }, icon('book', 14), 'En faire une révision'),
      h('button', { class: 'btn sm danger', onclick: () => { ov.remove(); deleteTask(t); } }, icon('trash', 14), 'Supprimer')) : null);
}

// Révision : ajout / modification
function openRevisionSheet(r) {
  const isNew = !r.id;
  const kind = r.kind || 'bts';
  const title = h('input', { class: 'input', maxlength: '200', placeholder: kind === 'coran' ? 'Ex : Al-Mulk, versets 1 à 15' : 'Ex : Regex PHP', value: r.title || '' });
  const link = h('input', { class: 'input', type: 'url', placeholder: kind === 'coran' ? 'Lien pour écouter (optionnel)' : 'Lien de la page du cours', value: r.link || (isNew && kind === 'bts' ? COURSE_SITE : '') });
  const save = async () => {
    const l = link.value.trim();
    if (l && !L.safeUrl(l)) return showError('Lien', new Error('Le lien doit commencer par https:// ou http://'));
    if (!title.value.trim()) return toast('Donne un nom');
    ov.remove();
    if (isNew) return addRevision({ title: title.value.trim(), kind, link: l });
    await act('Modification de la révision', () => F.updateDoc(ref('revisions', r.id), { title: L.clampStr(title.value.trim(), 200), link: L.safeUrl(l) || null, updatedAt: now() }));
  };
  const ov = sheet(
    h('h2', null, isNew ? (kind === 'coran' ? 'Nouvelle révision de Coran' : (r.fromLesson ? 'J\'ai vu ce cours' : 'Nouveau chapitre à réviser')) : 'Modifier la révision'),
    h('label', { class: 'field' }, h('span', null, kind === 'coran' ? 'Sourate / passage' : 'Chapitre'), title),
    h('label', { class: 'field' }, h('span', null, kind === 'coran' ? 'Lien (optionnel)' : 'Page du cours (colle le lien exact du chapitre)'), link),
    isNew ? h('div', { class: 'small muted' }, 'Révisions prévues à J+1, J+3, J+7, J+14 puis J+30.') : null,
    h('button', { class: 'btn', onclick: save }, isNew ? 'Programmer les révisions' : 'Enregistrer'),
    !isNew ? h('button', { class: 'btn sm danger', onclick: () => { ov.remove(); act('Suppression', () => F.deleteDoc(ref('revisions', r.id))); } }, icon('trash', 14), 'Supprimer cette révision') : null);
}

// Contrôle : révisions J-7, J-3, J-1
function openExamSheet(p = {}) {
  const title = h('input', { class: 'input', maxlength: '120', placeholder: 'Ex : Maths – suites', value: p.title || '' });
  const date = h('input', { class: 'input', type: 'date', min: S.today, value: p.date || L.addDays(S.today, 7) });
  const save = async () => {
    if (!title.value.trim() || !date.value) return toast('Remplis le nom et la date');
    const ds = L.examDates(date.value, S.today);
    if (!ds.length) return toast('Le contrôle est trop proche pour planifier des révisions');
    ov.remove();
    const batch = F.writeBatch(db);
    ds.forEach((x) => batch.set(F.doc(col('tasks')), taskData({ title: `Réviser ${title.value.trim()} (contrôle J-${x.n})`, cat: 'bts', est: x.n === 1 ? 60 : 45, date: x.date, source: 'exam' })));
    await act('Planification du contrôle', () => batch.commit());
    toast(`${ds.length} séance(s) de révision ajoutée(s)`);
  };
  const ov = sheet(h('h2', null, 'Préparer un contrôle'),
    h('label', { class: 'field' }, h('span', null, 'Matière / chapitre'), title),
    h('label', { class: 'field' }, h('span', null, 'Date du contrôle'), date),
    h('div', { class: 'small muted' }, 'Le site ajoute des séances de révision 7 jours, 3 jours et la veille du contrôle.'),
    h('button', { class: 'btn', onclick: save }, 'Planifier'));
}

// Tâche récurrente
function openRecurringSheet() {
  const st = { cat: 'perso', est: 60, days: [] };
  const title = h('input', { class: 'input', maxlength: '200', placeholder: 'Ex : Salle : tractions + dips' });
  const daysBox = h('div', { class: 'pills' }), catBox = h('div', { class: 'pills' }), estBox = h('div', { class: 'pills' });
  const order = [1, 2, 3, 4, 5, 6, 0], names = { 0: 'Dim', 1: 'Lun', 2: 'Mar', 3: 'Mer', 4: 'Jeu', 5: 'Ven', 6: 'Sam' };
  const draw = () => {
    daysBox.replaceChildren(...order.map((d) => h('button', { class: `pill sm${st.days.includes(d) ? ' on' : ''}`, onclick: () => { st.days = st.days.includes(d) ? st.days.filter((x) => x !== d) : [...st.days, d]; draw(); } }, names[d])));
    catBox.replaceChildren(...Object.entries(CATS).map(([c, v]) => h('button', { class: `pill sm${st.cat === c ? ' on' : ''}`, onclick: () => { st.cat = c; draw(); } }, catDot(c), v.name)));
    estBox.replaceChildren(...EST_CHOICES.map((m) => h('button', { class: `pill sm${st.est === m ? ' on' : ''}`, onclick: () => { st.est = m; draw(); } }, L.fmtMin(m))));
  };
  draw();
  const ov = sheet(h('h2', null, 'Tâche récurrente'),
    h('label', { class: 'field' }, h('span', null, 'Titre'), title),
    h('div', { class: 'field' }, h('span', null, 'Jours'), daysBox),
    h('div', { class: 'field' }, h('span', null, 'Catégorie'), catBox),
    h('div', { class: 'field' }, h('span', null, 'Temps estimé'), estBox),
    h('button', { class: 'btn', onclick: async () => {
      if (!title.value.trim() || !st.days.length) return toast('Titre et au moins un jour');
      ov.remove();
      await act('Ajout de la tâche récurrente', () => F.addDoc(col('recurring'), { title: L.clampStr(title.value.trim(), 200), cat: st.cat, est: st.est, days: st.days, active: true, updatedAt: now() }));
      // Si aujourd'hui fait partie des jours : on crée la tâche du jour tout de suite
      if (st.days.includes(L.parseDay(S.today).getDay())) await addTask({ title: title.value.trim(), cat: st.cat, est: st.est, date: S.today, source: 'recurring' });
    } }, 'Ajouter'));
}

// Report du matin
function openReport() {
  const list = h('div', { style: 'display:flex;flex-direction:column;gap:10px' });
  const draw = () => {
    const od = overdueTasks();
    if (!od.length) { ov.remove(); saveSettings({ lastReportDay: S.today }); return; }
    list.replaceChildren(...od.map((t) => h('div', { class: 'card' },
      h('div', null, h('div', { style: 'font-weight:600;overflow-wrap:anywhere' }, t.title),
        h('div', { class: 'meta' }, catDot(t.cat), CATS[t.cat] ? CATS[t.cat].name : '', ` · prévue ${L.dayLabel(t.date, S.today).toLowerCase()}`, t.reports ? ` · reportée ${t.reports}×` : '')),
      h('div', { style: 'display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px' },
        h('button', { class: 'btn sm', onclick: async () => { await updTask(t.id, { date: S.today, reports: (t.reports || 0) + 1 }); t.date = S.today; draw(); } }, "Aujourd'hui"),
        h('button', { class: 'btn sm line', onclick: () => pickDate(L.addDays(S.today, 1), async (d) => { await updTask(t.id, { date: d, reports: (t.reports || 0) + 1, main: false }); t.date = d; draw(); }) }, 'Décaler'),
        h('button', { class: 'btn sm line', onclick: async () => { await deleteTask(t); t.date = null; t.done = true; draw(); } }, 'Supprimer')))));
  };
  const count = overdueTasks().length;
  const ov = sheet(
    h('h2', { style: 'font-size:24px' }, `Bonjour${S.user.displayName ? ' ' + S.user.displayName.split(' ')[0] : ''}`),
    h('div', { class: 'muted', style: 'line-height:1.5' }, `${count} tâche${count > 1 ? 's' : ''} n'${count > 1 ? 'ont' : 'a'} pas été faite${count > 1 ? 's' : ''}. Qu'est-ce que tu en fais ?`),
    list,
    h('button', { class: 'btn', onclick: async () => {
      const batch = F.writeBatch(db);
      overdueTasks().forEach((t) => batch.update(ref('tasks', t.id), { date: S.today, reports: (t.reports || 0) + 1, main: false, updatedAt: now() }));
      batch.set(ref('meta', 'settings'), { lastReportDay: S.today, updatedAt: now() }, { merge: true });
      ov.remove();
      await act('Report des tâches', () => batch.commit());
    } }, "Tout garder pour aujourd'hui"),
    h('button', { class: 'btn ghost', onclick: () => { ov.remove(); saveSettings({ lastReportDay: S.today }); } }, 'Plus tard'));
  draw();
}

// =====================================================================
// Mode Focus (Pomodoro 25 / 5 lié au chrono de la tâche)
// =====================================================================
async function openFocus(t) {
  if (!t.timerStart) await toggleTimer(t);
  S.focus = { id: t.id, phase: 'work', end: Date.now() + 25 * 60000 };
  render();
}
function renderFocus() {
  document.querySelectorAll('.focus').forEach((n) => n.remove());
  const f = S.focus;
  const t = S.tasks.find((x) => x.id === f.id);
  const stop = async () => { S.focus = null; if (t && t.timerStart) await toggleTimer(t); render(); };
  return h('div', { class: 'focus', role: 'dialog', 'aria-modal': 'true' },
    h('div', { class: 'label accent' }, f.phase === 'work' ? 'Concentration' : 'Pause'),
    h('div', { style: 'font-size:18px;font-weight:600;max-width:420px;overflow-wrap:anywhere' }, t ? t.title : ''),
    h('div', { class: 'clock', 'data-focus': '1' }, L.fmtClock((f.end - Date.now()) / 1000)),
    h('div', { class: 'muted small' }, f.phase === 'work' ? '25 min de travail, puis 5 min de pause. Le temps compte pour la tâche.' : 'Lève-toi, bois de l\'eau. Le chrono de la tâche est en pause.'),
    h('div', { class: 'row' },
      t && !t.done ? h('button', { class: 'btn', onclick: async () => { S.focus = null; await toggleDone(t); render(); } }, icon('check', 18, 3), 'Tâche finie') : null,
      h('button', { class: 'btn line', onclick: stop }, 'Quitter')));
}
async function focusTick() {
  const f = S.focus;
  if (!f || Date.now() < f.end) return;
  const t = S.tasks.find((x) => x.id === f.id);
  try { navigator.vibrate && navigator.vibrate([200, 100, 200]); } catch {}
  if (f.phase === 'work') { S.focus = { ...f, phase: 'break', end: Date.now() + 5 * 60000 }; if (t && t.timerStart) await toggleTimer(t); }
  else { S.focus = { ...f, phase: 'work', end: Date.now() + 25 * 60000 }; if (t && !t.timerStart) await toggleTimer(t); }
  render();
}

// =====================================================================
// Mise à jour des chronos chaque seconde (sans tout redessiner)
// =====================================================================
function tick() {
  document.querySelectorAll('[data-tick]').forEach((el) => {
    const t = S.tasks.find((x) => x.id === el.getAttribute('data-tick'));
    if (t) el.textContent = L.fmtClock(L.spentNow(t));
  });
  const s = document.querySelector('[data-session]');
  if (s && S.session) s.textContent = L.fmtClock(sessionSpent());
  const f = document.querySelector('[data-focus]');
  if (f && S.focus) f.textContent = L.fmtClock((S.focus.end - Date.now()) / 1000);
}
setInterval(() => { tick(); focusTick(); }, 1000);

// =====================================================================
// Installation sur le téléphone (PWA) + hors-ligne
// =====================================================================
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch((e) => showError('Mode hors-ligne (service worker)', e));
}
