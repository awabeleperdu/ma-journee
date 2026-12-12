"""
Connecteur MCP « Ma journée » : permet à Claude de lire et modifier tes tâches,
révisions et ton emploi du temps importé, sur TON compte uniquement.
Hébergé sur Render (gratuit), comme le connecteur Gmail.

Variables d'environnement (dans Render, JAMAIS dans GitHub) :
  MCP_SECRET     chemin secret de l'URL -> https://<app>.onrender.com/<MCP_SECRET>/mcp  (32 caractères ou plus)
  FIREBASE_SA    contenu JSON de la clé de compte de service Firebase (projet ma-journee-259b1)
  OWNER_EMAIL    l'adresse Google avec laquelle tu te connectes au site
"""
import functools
import json
import os
import re
import sys
import traceback
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

import firebase_admin
from firebase_admin import auth, credentials, firestore
from mcp.server.fastmcp import FastMCP

TZ = ZoneInfo("Europe/Paris")
PORT = int(os.environ.get("PORT", "8766"))
SECRET = os.environ.get("MCP_SECRET", "").strip()
OWNER_EMAIL = os.environ.get("OWNER_EMAIL", "").strip().lower()


def die(msg):
    print("[ERREUR] " + msg, flush=True)
    sys.exit(1)


if len(SECRET) < 32 or not re.fullmatch(r"[A-Za-z0-9_-]+", SECRET):
    die("MCP_SECRET manquant ou trop court (32 caractères minimum, lettres/chiffres/_/-).")
if not OWNER_EMAIL:
    die("OWNER_EMAIL manquant.")
try:
    sa = json.loads(os.environ.get("FIREBASE_SA", ""))
    firebase_admin.initialize_app(credentials.Certificate(sa))
except Exception as e:
    die(f"FIREBASE_SA invalide : colle le contenu JSON complet de la clé de compte de service ({e}).")
db = firestore.client()

CATS = {"bts": "BTS", "projets": "Projets perso", "perso": "Perso"}
STEPS = [1, 3, 7, 14, 30]
PTS = {"main": 15, "planned": 10, "spont": 5, "revision": 5, "revisionLate": 2, "spontMax": 4, "spontMinEst": 5}
DAY_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
TIME_RE = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")
JOURS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"]

_uid = None


def uid():
    """UID Firebase du propriétaire (trouvé par son e-mail)."""
    global _uid
    if not _uid:
        try:
            _uid = auth.get_user_by_email(OWNER_EMAIL).uid
        except auth.UserNotFoundError:
            raise ValueError(f"Aucun compte {OWNER_EMAIL} sur le site : connecte-toi d'abord une fois sur le site avec Google.")
    return _uid


def col(name):
    return db.collection("users").document(uid()).collection(name)


def today():
    return datetime.now(TZ).date()


def k(d: date) -> str:
    return d.isoformat()


def parse_day(s: str | None, field="date") -> str | None:
    """Accepte AAAA-MM-JJ, 'aujourdhui', 'demain', 'après-demain', un jour de la semaine, ou 'reception'."""
    if s is None:
        return None
    t = s.strip().lower().replace("’", "'")
    if t in ("", "reception", "réception", "aucune", "none", "null"):
        return None
    if t in ("aujourd'hui", "aujourdhui", "auj", "today"):
        return k(today())
    if t in ("demain", "tomorrow"):
        return k(today() + timedelta(days=1))
    if t in ("après-demain", "apres-demain"):
        return k(today() + timedelta(days=2))
    if t in JOURS:
        n = (JOURS.index(t) - today().weekday()) % 7 or 7
        return k(today() + timedelta(days=n))
    if DAY_RE.match(t):
        date.fromisoformat(t)  # valide la date
        return t
    raise ValueError(f"{field} invalide : « {s} ». Utilise AAAA-MM-JJ, « demain », un jour de la semaine ou « reception ».")


def clean_title(t: str) -> str:
    t = (t or "").strip()
    if not t:
        raise ValueError("Le titre est vide.")
    return t[:200]


def clean_link(u: str | None) -> str | None:
    if not u:
        return None
    u = u.strip()
    if not re.match(r"^https?://\S+$", u) or len(u) > 500:
        raise ValueError("Le lien doit commencer par https:// (500 caractères max).")
    return u


def clean_cat(c: str | None) -> str:
    c = (c or "bts").strip().lower()
    alias = {"projet": "projets", "cours": "bts", "école": "bts", "ecole": "bts"}
    c = alias.get(c, c)
    if c not in CATS:
        raise ValueError(f"Catégorie invalide : {c}. Choix : bts, projets, perso.")
    return c


def clean_time(h: str | None) -> str | None:
    if not h:
        return None
    h = h.strip().lower().replace("h", ":")
    if h.endswith(":"):
        h += "00"
    parts = h.split(":")
    h = f"{int(parts[0]):02d}:{int(parts[1] or 0):02d}" if len(parts) == 2 and parts[0].isdigit() else h
    if not TIME_RE.match(h):
        raise ValueError("Heure invalide : utilise HH:MM (ex. 18:30).")
    return h


def fmt_task(t: dict) -> str:
    bits = [f"[{t['id']}]", "✓" if t.get("done") else "○", t.get("title", "")]
    meta = [CATS.get(t.get("cat"), "Perso")]
    if t.get("main"):
        meta.insert(0, "★ principale")
    if t.get("time"):
        meta.append(t["time"])
    if t.get("est"):
        meta.append(f"{t['est']} min")
    if t.get("spent"):
        meta.append(f"{round(t['spent'] / 60)} min passées")
    if t.get("reports"):
        meta.append(f"reportée {t['reports']}×")
    if t.get("source") and t["source"] != "manual":
        meta.append(t["source"])
    return " ".join(bits) + " (" + ", ".join(meta) + ")"


def safe(fn):
    @functools.wraps(fn)
    def wrapper(*a, **kw):
        try:
            return fn(*a, **kw)
        except ValueError as e:
            return f"ERREUR : {e}"
        except Exception as e:
            traceback.print_exc()
            return f"ERREUR : {type(e).__name__}: {e}"
    return wrapper


def task_doc(title, cat, d, time_, est, main, source="manual", link=None):
    return {
        "title": title, "cat": cat, "date": d, "time": time_, "main": bool(main and d), "done": False, "doneDay": None,
        "createdDay": k(today()), "est": max(0, min(1440, int(est or 0))), "spent": 0, "timerStart": None,
        "reports": 0, "source": source, "link": link, "updatedAt": firestore.SERVER_TIMESTAMP,
    }


def clear_main(batch, d, except_id=None):
    for s in col("tasks").where("date", "==", d).where("main", "==", True).stream():
        if s.id != except_id:
            batch.update(s.reference, {"main": False, "updatedAt": firestore.SERVER_TIMESTAMP})


# ---------- MCP ----------
kwargs = dict(host="0.0.0.0" if os.environ.get("PORT") else "127.0.0.1", port=PORT, streamable_http_path=f"/{SECRET}/mcp", stateless_http=True)
try:
    from mcp.server.transport_security import TransportSecuritySettings
    kwargs["transport_security"] = TransportSecuritySettings(enable_dns_rebinding_protection=False)
except Exception:
    pass
INSTR = ("Connecteur du site « Ma journée » d'Amir (tâches du jour, révisions espacées BTS et Coran, emploi du temps importé de Pronote, points). "
         "Les dates sont en heure de Paris. Avant de placer une tâche à une heure précise, regarde emploi_du_temps pour éviter les cours. "
         "Les id entre crochets servent à modifier, cocher ou supprimer.")
try:
    mcp = FastMCP("Ma journée", instructions=INSTR, **kwargs)
except TypeError:
    kwargs.pop("transport_security", None)
    mcp = FastMCP("Ma journée", instructions=INSTR, **kwargs)


@mcp.tool()
@safe
def lister_taches(date_debut: str = "aujourdhui", date_fin: str | None = None, inclure_faites: bool = True) -> str:
    """Liste les tâches entre deux dates (AAAA-MM-JJ, « aujourdhui », « demain », un jour de la semaine).
    Sans date_fin : un seul jour. Ajoute aussi les tâches en retard (non faites, date passée) et la boîte de réception (sans date)."""
    d1 = parse_day(date_debut) or k(today())
    d2 = parse_day(date_fin) if date_fin else d1
    if d2 < d1:
        d1, d2 = d2, d1
    if (date.fromisoformat(d2) - date.fromisoformat(d1)).days > 62:
        raise ValueError("Période trop longue (2 mois max).")
    docs = [dict(id=s.id, **s.to_dict()) for s in col("tasks").where("date", ">=", d1).where("date", "<=", d2).stream()]
    out = []
    cur = date.fromisoformat(d1)
    while k(cur) <= d2:
        day = sorted([t for t in docs if t.get("date") == k(cur) and (inclure_faites or not t.get("done"))],
                     key=lambda t: (not t.get("main"), t.get("time") or "99", t.get("title", "")))
        out.append(f"{JOURS[cur.weekday()].capitalize()} {k(cur)} : " + ("aucune tâche" if not day else ""))
        out += ["  " + fmt_task(t) for t in day]
        cur += timedelta(days=1)
    # Une seule requête (pas d'index composite nécessaire), filtrée ici
    pending = [dict(id=s.id, **s.to_dict()) for s in col("tasks").where("done", "==", False).stream()]
    late = sorted([t for t in pending if t.get("date") and t["date"] < k(today())], key=lambda t: t["date"])
    if late:
        out.append("En retard :")
        out += [f"  {fmt_task(t)} — prévue le {t['date']}" for t in late]
    inbox = [t for t in pending if not t.get("date")]
    if inbox:
        out.append("Boîte de réception (sans date) :")
        out += ["  " + fmt_task(t) for t in inbox]
    return "\n".join(out)


@mcp.tool()
@safe
def ajouter_tache(titre: str, date: str = "aujourdhui", heure: str | None = None, duree_min: int = 30,
                  categorie: str = "bts", principale: bool = False, lien: str | None = None) -> str:
    """Ajoute une tâche. date : AAAA-MM-JJ, « aujourdhui », « demain », un jour de la semaine, ou « reception » (sans date).
    heure : HH:MM (optionnel). duree_min : temps estimé en minutes. categorie : bts, projets ou perso.
    principale=True en fait LA tâche principale de ce jour (une seule par jour)."""
    d = parse_day(date)
    data = task_doc(clean_title(titre), clean_cat(categorie), d, clean_time(heure), duree_min, principale, link=clean_link(lien))
    batch = db.batch()
    if data["main"]:
        clear_main(batch, d)
    ref = col("tasks").document()
    batch.set(ref, data)
    batch.commit()
    return f"Tâche ajoutée [{ref.id}] : {data['title']} — {d or 'boîte de réception'}" + (f" à {data['time']}" if data["time"] else "") + (" (principale)" if data["main"] else "")


@mcp.tool()
@safe
def modifier_tache(id: str, titre: str | None = None, date: str | None = None, heure: str | None = None,
                   duree_min: int | None = None, categorie: str | None = None, principale: bool | None = None,
                   lien: str | None = None) -> str:
    """Modifie une tâche (seuls les champs donnés changent). date « reception » = retirer la date.
    heure « aucune » = retirer l'heure. Déplacer une tâche en retard à une autre date compte comme un report."""
    ref = col("tasks").document(id)
    snap = ref.get()
    if not snap.exists:
        raise ValueError(f"Tâche {id} introuvable.")
    t = snap.to_dict()
    patch = {"updatedAt": firestore.SERVER_TIMESTAMP}
    if titre is not None:
        patch["title"] = clean_title(titre)
    if date is not None:
        nd = parse_day(date)
        patch["date"] = nd
        if t.get("date") and t["date"] < k(today()) and not t.get("done") and nd != t["date"]:
            patch["reports"] = int(t.get("reports") or 0) + 1
        if not nd:
            patch["main"] = False
    if heure is not None:
        patch["time"] = None if heure.strip().lower() in ("", "aucune", "none") else clean_time(heure)
    if duree_min is not None:
        patch["est"] = max(0, min(1440, int(duree_min)))
    if categorie is not None:
        patch["cat"] = clean_cat(categorie)
    if lien is not None:
        patch["link"] = clean_link(lien) if lien.strip() else None
    batch = db.batch()
    final_date = patch.get("date", t.get("date"))
    if principale is not None:
        patch["main"] = bool(principale and final_date)
        if patch["main"]:
            clear_main(batch, final_date, except_id=id)
    batch.update(ref, patch)
    batch.commit()
    return "Tâche modifiée : " + fmt_task({"id": id, **t, **{kk: v for kk, v in patch.items() if kk != "updatedAt"}})


@mcp.tool()
@safe
def cocher_tache(id: str, faite: bool = True) -> str:
    """Marque une tâche comme faite (faite=True) ou pas faite (faite=False). Donne les points comme sur le site."""
    ref = col("tasks").document(id)
    snap = ref.get()
    if not snap.exists:
        raise ValueError(f"Tâche {id} introuvable.")
    t = snap.to_dict()
    tk = k(today())
    key = "t_" + id
    if faite:
        if t.get("done"):
            return "Déjà faite."
        batch = db.batch()
        patch = {"done": True, "doneDay": tk, "updatedAt": firestore.SERVER_TIMESTAMP}
        if t.get("timerStart"):
            patch["spent"] = round((t.get("spent") or 0) + max(0, datetime.now().timestamp() * 1000 - t["timerStart"]) / 1000)
            patch["timerStart"] = None
        batch.update(ref, patch)
        pts = 0
        if t.get("date") == tk:
            if t.get("main"):
                pts = PTS["main"]
            elif t.get("createdDay") == tk and (t.get("source") or "manual") == "manual":
                day = col("days").document(tk).get()
                awarded = (day.to_dict() or {}).get("awarded", {}) if day.exists else {}
                spont = sum(1 for kk, v in awarded.items() if kk.startswith("t_") and v == PTS["spont"])
                if (t.get("est") or 0) >= PTS["spontMinEst"] and spont < PTS["spontMax"]:
                    pts = PTS["spont"]
            else:
                pts = PTS["planned"]
        if pts:
            batch.set(col("days").document(tk), {"awarded": {key: pts}, "updatedAt": firestore.SERVER_TIMESTAMP}, merge=True)
        batch.commit()
        return f"Faite : {t['title']}" + (f" (+{pts} points)" if pts else "")
    batch = db.batch()
    batch.update(ref, {"done": False, "doneDay": None, "updatedAt": firestore.SERVER_TIMESTAMP})
    if t.get("doneDay"):
        dref = col("days").document(t["doneDay"])
        d = dref.get()
        if d.exists and key in (d.to_dict() or {}).get("awarded", {}):
            batch.update(dref, {f"awarded.{key}": firestore.DELETE_FIELD, "updatedAt": firestore.SERVER_TIMESTAMP})
    batch.commit()
    return f"Remise à faire : {t['title']}"


@mcp.tool()
@safe
def supprimer_tache(id: str) -> str:
    """Supprime définitivement une tâche."""
    ref = col("tasks").document(id)
    snap = ref.get()
    if not snap.exists:
        raise ValueError(f"Tâche {id} introuvable.")
    ref.delete()
    return f"Supprimée : {snap.to_dict().get('title')}"


@mcp.tool()
@safe
def emploi_du_temps(date: str = "aujourdhui") -> str:
    """Cours d'un jour (importés de Pronote dans le site) + créneaux libres de 30 min ou plus entre les cours."""
    d = parse_day(date) or k(today())
    dd = datetime.fromisoformat(d).date()
    monday = dd - timedelta(days=dd.weekday())
    snap = col("edt").document(k(monday)).get()
    if not snap.exists:
        return f"Pas d'emploi du temps importé pour la semaine du {k(monday)}. (Il s'importe depuis le site : Réglages → Importer un fichier .ics.)"
    lessons = []
    for l in (snap.to_dict() or {}).get("lessons", []):
        st = datetime.fromtimestamp(l["start"] / 1000, TZ)
        en = datetime.fromtimestamp(l["end"] / 1000, TZ)
        if st.date() == dd:
            lessons.append((st, en, l))
    lessons.sort(key=lambda x: x[0])
    if not lessons:
        return f"{JOURS[dd.weekday()].capitalize()} {d} : pas de cours."
    out = [f"{JOURS[dd.weekday()].capitalize()} {d} :"]
    active = [x for x in lessons if not x[2].get("canceled")]
    for st, en, l in lessons:
        extra = ", ".join((l.get("rooms") or []) + (l.get("teachers") or []))
        out.append(f"  {st:%H:%M}-{en:%H:%M} {l.get('subject')}" + (f" ({extra})" if extra else "") + (" — ANNULÉ" if l.get("canceled") else (f" — {l['status']}" if l.get("status") else "")))
    for (s1, e1, _), (s2, e2, _) in zip(active, active[1:]):
        gap = (s2 - e1).total_seconds() / 60
        if gap >= 30:
            out.append(f"  Libre {e1:%H:%M}-{s2:%H:%M} ({int(gap)} min)")
    if active:
        out.append(f"  Fin des cours : {active[-1][1]:%H:%M}")
    return "\n".join(out)


@mcp.tool()
@safe
def lister_revisions() -> str:
    """Révisions (BTS et Coran) à faire aujourd'hui ou en retard, puis les prochaines."""
    tk = k(today())
    revs = sorted([dict(id=s.id, **s.to_dict()) for s in col("revisions").stream()], key=lambda r: r["nextDate"])
    if not revs:
        return "Aucune révision programmée."
    lab = lambda r: f"[{r['id']}] {r['title']} ({'Coran' if r.get('kind') == 'coran' else 'BTS'}, J+{STEPS[r['step']] if r['step'] < len(STEPS) else 'entretien'}, prochaine : {r['nextDate']})"
    due = [r for r in revs if r["nextDate"] <= tk]
    later = [r for r in revs if r["nextDate"] > tk]
    return "\n".join(["À faire aujourd'hui :"] + ["  " + lab(r) for r in due] + (["  rien"] if not due else []) + ["Prochaines :"] + ["  " + lab(r) for r in later[:30]])


@mcp.tool()
@safe
def ajouter_revision(titre: str, type: str = "bts", lien: str | None = None) -> str:
    """Programme un chapitre à réviser (type « bts » ou « coran ») : révisions à J+1, J+3, J+7, J+14 puis J+30.
    lien : page du cours (ex. https://bts-ciel-cours.pages.dev/...)."""
    kind = "coran" if (type or "").lower().startswith("cor") else "bts"
    nxt = k(today() + timedelta(days=1))
    ref = col("revisions").document()
    ref.set({"title": clean_title(titre), "kind": kind, "link": clean_link(lien), "step": 0, "nextDate": nxt, "lastDay": None,
             "count": 0, "spent": 0, "createdDay": k(today()), "updatedAt": firestore.SERVER_TIMESTAMP})
    return f"Révision programmée [{ref.id}] : {titre} — première le {nxt}."


@mcp.tool()
@safe
def ajouter_controle(matiere: str, date: str) -> str:
    """Prépare un contrôle : ajoute des séances de révision 7 jours, 3 jours et la veille du contrôle (date AAAA-MM-JJ)."""
    d = parse_day(date)
    if not d:
        raise ValueError("Donne la date du contrôle.")
    exam = datetime.fromisoformat(d).date()
    batch = db.batch()
    made = []
    for n in (7, 3, 1):
        day = exam - timedelta(days=n)
        if day >= today():
            batch.set(col("tasks").document(), task_doc(f"Réviser {clean_title(matiere)} (contrôle J-{n})"[:200], "bts", k(day), None, 60 if n == 1 else 45, False, source="exam"))
            made.append(k(day))
    if not made:
        raise ValueError("Le contrôle est trop proche pour planifier des séances.")
    batch.commit()
    return f"Séances de révision ajoutées le : {', '.join(made)}."


@mcp.tool()
@safe
def mes_points() -> str:
    """Total de points, points du jour et série de jours validés."""
    days = {s.id: s.to_dict() for s in col("days").stream()}
    total = sum(sum((d.get("awarded") or {}).values()) for d in days.values())
    tk = today()
    today_pts = sum((days.get(k(tk), {}).get("awarded") or {}).values())
    valid = {kk for kk, d in days.items() if d.get("valid")}
    cur = tk if k(tk) in valid else tk - timedelta(days=1)
    streak = 0
    while k(cur) in valid:
        streak += 1
        cur -= timedelta(days=1)
    return f"Total : {total} points · aujourd'hui : +{today_pts} · série : {streak} jour(s)."


if __name__ == "__main__":
    print("=" * 50)
    print(" Connecteur Ma journée")
    print(f" Propriétaire : {OWNER_EMAIL}")
    print(f" Chemin MCP : /{SECRET[:4]}.../mcp (port {PORT})")
    print("=" * 50, flush=True)
    mcp.run(transport="streamable-http")
