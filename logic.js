// Logique pure (aucun accès au DOM ni à Firebase) : testable à part.

// ---------- Dates (toujours en heure locale, format AAAA-MM-JJ) ----------
export function dayKey(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const j = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${j}`;
}
export function parseDay(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}
export function addDays(key, n) {
  const d = parseDay(key);
  d.setDate(d.getDate() + n);
  return dayKey(d);
}
export function diffDays(a, b) {
  // nombre de jours de a vers b (b - a)
  return Math.round((parseDay(b) - parseDay(a)) / 86400000);
}
export function mondayOf(key) {
  const d = parseDay(key);
  const wd = (d.getDay() + 6) % 7; // 0 = lundi
  d.setDate(d.getDate() - wd);
  return dayKey(d);
}
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
export function dayLabel(key, today = dayKey()) {
  const n = diffDays(today, key);
  if (n === 0) return "Aujourd'hui";
  if (n === 1) return 'Demain';
  if (n === -1) return 'Hier';
  const d = parseDay(key);
  return `${cap(JOURS[d.getDay()])} ${d.getDate()} ${MOIS[d.getMonth()]}`;
}
export function longDate(key) {
  const d = parseDay(key);
  return `${cap(JOURS[d.getDay()])} ${d.getDate()} ${MOIS[d.getMonth()]}`;
}
export const shortDay = (key) => cap(JOURS[parseDay(key).getDay()].slice(0, 3));
function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

// ---------- Durées ----------
export function fmtMin(min) {
  min = Math.round(min || 0);
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60), m = min % 60;
  return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`;
}
export function fmtClock(sec) {
  sec = Math.max(0, Math.floor(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  const mm = String(m).padStart(2, '0'), ss = String(s).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${m}:${ss}`;
}
// Temps passé total d'une tâche (secondes), chrono en cours compris
export function spentNow(task, now = Date.now()) {
  const base = task.spent || 0;
  return task.timerStart ? base + Math.max(0, (now - task.timerStart) / 1000) : base;
}

// ---------- Répétition espacée ----------
export const STEPS = [1, 3, 7, 14, 30];
// step = index de la PROCHAINE révision dans STEPS (0 = J+1)
export function firstRevision(today) {
  return { step: 0, nextDate: addDays(today, STEPS[0]) };
}
// rating : 'dur' | 'moyen' | 'facile'
export function nextRevision(step, rating, today) {
  let s;
  if (rating === 'dur') s = 0;
  else if (rating === 'facile') s = step + 2;
  else s = step + 1;
  let interval;
  if (s < STEPS.length) interval = STEPS[s];
  else interval = STEPS[STEPS.length - 1] * Math.pow(2, s - STEPS.length + 1); // 60, 120, 240…
  interval = Math.min(interval, 365);
  if (rating === 'dur') interval = 2;
  return { step: Math.min(s, 20), nextDate: addDays(today, interval), interval };
}
export function stepLabel(step) {
  return step < STEPS.length ? `J+${STEPS[step]}` : 'Entretien';
}
// Révisions avant un contrôle
export function examDates(examDay, today) {
  return [7, 3, 1].map((n) => ({ n, date: addDays(examDay, -n) })).filter((x) => x.date >= today);
}

// ---------- Points ----------
export const PTS = { main: 15, planned: 10, spont: 5, revision: 5, revisionLate: 2, spontMax: 4, spontMinEst: 5 };
// Combien rapporte une tâche cochée aujourd'hui. spontCount = tâches spontanées déjà payées aujourd'hui.
export function taskPoints(task, today, spontCount) {
  if (task.date !== today) return { pts: 0, kind: 'none' };
  if (task.main) return { pts: PTS.main, kind: 'main' };
  const spontaneous = task.createdDay === today && (task.source || 'manual') === 'manual';
  if (spontaneous) {
    if ((task.est || 0) < PTS.spontMinEst || spontCount >= PTS.spontMax) return { pts: 0, kind: 'spont' };
    return { pts: PTS.spont, kind: 'spont' };
  }
  return { pts: PTS.planned, kind: 'planned' };
}
export function revisionPoints(nextDate, today) {
  return nextDate >= today ? PTS.revision : PTS.revisionLate;
}
// Série : jours validés consécutifs se terminant aujourd'hui (ou hier si aujourd'hui pas encore validé)
export function streak(validDays, today) {
  const set = new Set(validDays);
  let d = set.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (set.has(d)) { n++; d = addDays(d, -1); }
  return n;
}
export function bestStreak(validDays) {
  const sorted = [...new Set(validDays)].sort();
  let best = 0, cur = 0, prev = null;
  for (const d of sorted) {
    cur = prev && diffDays(prev, d) === 1 ? cur + 1 : 1;
    best = Math.max(best, cur);
    prev = d;
  }
  return best;
}

// ---------- Estimations ----------
// ratios : { bts: {est, real, n}, ... } en minutes
export function ratioFor(ratios, cat) {
  const r = ratios && ratios[cat];
  if (!r || r.n < 3 || !r.est) return null;
  return r.real / r.est;
}
export function suggestEst(est, ratio) {
  if (!ratio || !est) return null;
  const v = Math.round((est * ratio) / 5) * 5;
  return Math.max(5, v);
}
export function addSample(ratios, cat, estMin, realMin) {
  const r = { ...(ratios || {}) };
  const c = r[cat] || { est: 0, real: 0, n: 0 };
  r[cat] = { est: c.est + estMin, real: c.real + realMin, n: c.n + 1 };
  return r;
}

// ---------- Saisie rapide en langage naturel ----------
// « réviser maths demain 18h 30min #bts » → { title, date, time, est, cat }
const WD = { dimanche: 0, lundi: 1, mardi: 2, mercredi: 3, jeudi: 4, vendredi: 5, samedi: 6 };
const CAT_TAGS = { bts: 'bts', cours: 'bts', projet: 'projets', projets: 'projets', perso: 'perso', coran: 'perso' };
export function parseQuick(text, today) {
  let t = ' ' + text + ' ';
  const out = { date: null, time: null, est: null, cat: null };
  const eat = (re, fn) => { t = t.replace(re, (...m) => { fn(m); return ' '; }); };

  eat(/\s#(\p{L}+)/giu, (m) => { const c = CAT_TAGS[m[1].toLowerCase()]; if (c) out.cat = c; });
  eat(/\s(après-demain|apres-demain)(?=\s)/gi, () => { out.date = addDays(today, 2); });
  eat(/\s(aujourd'hui|aujourd’hui|auj)(?=\s)/gi, () => { out.date = today; });
  eat(/\s(demain)(?=\s)/gi, () => { out.date = addDays(today, 1); });
  eat(/\s(?:le\s)?(\d{1,2})\/(\d{1,2})(?=\s)/g, (m) => {
    const y = parseDay(today).getFullYear();
    let d = new Date(y, Number(m[2]) - 1, Number(m[1]));
    if (dayKey(d) < today) d = new Date(y + 1, Number(m[2]) - 1, Number(m[1]));
    if (!isNaN(d)) out.date = dayKey(d);
  });
  eat(/\s(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)(?=\s)/gi, (m) => {
    const target = WD[m[1].toLowerCase()];
    const cur = parseDay(today).getDay();
    let n = (target - cur + 7) % 7; if (n === 0) n = 7;
    out.date = addDays(today, n);
  });
  // durée : 30min, 1h30 pendant, 2h de… : on la reconnaît si suivie de « min » ou si de la forme Xh sans « à »
  eat(/\s(\d{1,3})\s?(?:min|mn|minutes?)(?=\s)/gi, (m) => { out.est = Number(m[1]); });
  eat(/\s(?:à|a)\s?(\d{1,2})h(\d{2})?(?=\s)/gi, (m) => { out.time = `${m[1].padStart(2, '0')}:${m[2] || '00'}`; });
  eat(/\s(\d{1,2})h(\d{2})?(?=\s)/gi, (m) => {
    const h = Number(m[1]), mi = Number(m[2] || 0);
    // « 18h » ressemble à une heure, « 1h30 » à une durée
    if (h >= 7 && !out.time) out.time = `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}`;
    else if (out.est == null) out.est = h * 60 + mi;
  });
  out.title = t.replace(/\s+/g, ' ').trim();
  return out;
}

// ---------- Créneaux libres entre les cours ----------
export function freeSlots(lessons, minMin = 30) {
  const ls = lessons.filter((l) => !l.canceled).sort((a, b) => a.start - b.start);
  const out = [];
  for (let i = 0; i < ls.length - 1; i++) {
    const gap = (ls[i + 1].start - ls[i].end) / 60000;
    if (gap >= minMin) out.push({ start: ls[i].end, end: ls[i + 1].start, min: gap });
  }
  return out;
}

// ---------- Sécurité ----------
export function safeUrl(u) {
  if (!u) return null;
  try {
    const url = new URL(String(u).trim());
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch { return null; }
}
export function clampStr(s, max) { return String(s ?? '').slice(0, max); }

// ---------- Import iCal (.ics) de l'emploi du temps Pronote ----------
// Renvoie [{ id, subject, start(ms), end(ms), rooms[], teachers[], canceled }]
function icsUnescape(s) { return s.replace(/\\n/gi, '\n').replace(/\\,/g, ',').replace(/\;/g, ';').replace(/\\\\/g, '\\'); }
function icsDate(value, params) {
  const m = value.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/);
  if (!m) return null;
  const [, y, mo, d, hh = '0', mi = '0', ss = '0', z] = m;
  if (z) return Date.UTC(+y, +mo - 1, +d, +hh, +mi, +ss);
  // Heure « flottante » ou avec TZID (Pronote : Europe/Paris) → heure locale du téléphone
  return new Date(+y, +mo - 1, +d, +hh, +mi, +ss).getTime();
}
export function parseIcs(text) {
  const lines = String(text).replace(/\r\n/g, '\n').replace(/\n[ \t]/g, '').split('\n');
  const out = [];
  let ev = null;
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') { ev = {}; continue; }
    if (line === 'END:VEVENT') {
      if (ev && ev.start && ev.end) {
        const desc = ev.description || '';
        const teachers = [...desc.matchAll(/(?:Professeur|Enseignant|Prof\.?)s?\s*:\s*([^\n]+)/gi)].map((x) => x[1].trim()).slice(0, 4);
        out.push({
          id: String(ev.uid || `${ev.start}-${ev.summary}`).slice(0, 200),
          subject: (ev.summary || 'Cours').trim().slice(0, 120),
          start: ev.start, end: ev.end,
          rooms: ev.location ? ev.location.split(/[,;]/).map((s) => s.trim()).filter(Boolean).slice(0, 4) : [],
          teachers,
          canceled: /CANCELLED/i.test(ev.status || '') || /annul/i.test(ev.summary || '')
        });
      }
      ev = null; continue;
    }
    if (!ev) continue;
    const i = line.indexOf(':');
    if (i < 0) continue;
    const [name, ...params] = line.slice(0, i).split(';');
    const value = line.slice(i + 1);
    switch (name.toUpperCase()) {
      case 'DTSTART': ev.start = icsDate(value, params); break;
      case 'DTEND': ev.end = icsDate(value, params); break;
      case 'SUMMARY': ev.summary = icsUnescape(value); break;
      case 'LOCATION': ev.location = icsUnescape(value); break;
      case 'DESCRIPTION': ev.description = icsUnescape(value); break;
      case 'STATUS': ev.status = value; break;
      case 'UID': ev.uid = value; break;
    }
  }
  return out.sort((a, b) => a.start - b.start);
}
// Regroupe les cours par semaine (clé = lundi AAAA-MM-JJ)
export function groupByWeek(lessons) {
  const weeks = {};
  for (const l of lessons) {
    const wk = mondayOf(dayKey(new Date(l.start)));
    (weeks[wk] = weeks[wk] || []).push(l);
  }
  return weeks;
}
