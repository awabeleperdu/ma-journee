# Ma journée : guide d'installation

Site : **https://awabeleperdu.github.io/ma-journee/**

## Déjà fait

- Projet Firebase **ma-journee-259b1** (plan gratuit Spark, séparé de Hifz) : connexion Google activée, base Firestore à Paris (europe-west9) en mode production, règles de `firestore.rules` publiées, appli web enregistrée, domaine `awabeleperdu.github.io` autorisé.
- `config.js` est rempli avec la configuration de ce projet.
- Le code est sur GitHub, servi par GitHub Pages depuis la racine du dépôt.
- Emploi du temps : synchro automatique toutes les heures via GitHub Actions (gratuit, sans serveur).

Fichiers du dépôt :

```
index.html, app.js, logic.js, config.js, styles.css, theme.js, sw.js, manifest.webmanifest, icons/
firestore.rules      → règles Firestore (déjà publiées ; à recoller dans la console si tu les modifies)
connecteur/          → connecteur Claude (MCP), hébergé sur Render comme le connecteur Gmail
sync/ + .github/     → synchro automatique de l'EDT Pronote (GitHub Actions)
```

⚠️ Si ton navigateur traduit les pages GitHub, il peut afficher des noms de fichiers traduits (« logique.js » au lieu de `logic.js`). Les vrais noms sont ceux ci-dessus.

## Étape 3 : installer sur le téléphone + sécurité de la clé

- **Android (Chrome)** : menu ⋮ → *Installer l'application*.
- **iPhone (Safari)** : bouton Partager → *Sur l'écran d'accueil*.

**Sécurité (5 min, à faire)** : la clé `apiKey` n'est pas secrète, mais on la limite à ton site :
https://console.cloud.google.com → choisis le projet `ma-journee` → *API et services* → *Identifiants* → clique sur la clé « Browser key » → *Restrictions relatives aux applications* : **Sites Web** → ajoute `https://awabeleperdu.github.io/*` et `https://ma-journee-259b1.firebaseapp.com/*` → Enregistrer.

**Optionnel : toi seul peux créer un compte.** Aujourd'hui, n'importe qui peut se connecter, mais il ne voit QUE ses propres données (vide), jamais les tiennes. Si tu veux fermer complètement :
dans `firestore.rules`, remplace
`return request.auth != null && request.auth.uid == uid;`
par
`return request.auth != null && request.auth.uid == uid && uid == 'TON_UID';`
(ton UID est dans Firebase → Authentication → Utilisateurs), puis republie les règles.

## Emploi du temps : synchro automatique avec Pronote

GitHub Actions (gratuit, dossier `sync/` + `.github/workflows/edt.yml`) récupère ton emploi du temps Pronote **toutes les heureseures** (10 semaines à l'avance, cours annulés et DS compris) et le met dans le site. Seulement l'EDT : ni notes, ni devoirs.

Mise en place (une seule fois), dans GitHub → dépôt `ma-journee` → Settings → Secrets and variables → Actions → **New repository secret** :

1. `FIREBASE_SA` : le contenu JSON complet de la clé de compte de service Firebase (le même que pour Render).
2. `PRONOTE_PIN` : un code à 4 chiffres que tu choisis.
3. `PRONOTE_QR` : sur Pronote (navigateur), clique l'icône **QR code** en haut à côté de ton nom, tape le PIN choisi, puis scanne le QR code avec l'appareil photo de ton téléphone : copie le texte obtenu (il commence par `{"jeton":`) et colle-le ici. Le QR code expire au bout de quelques minutes : fais l'étape 4 juste après.
4. Onglet **Actions** → « Synchro EDT Pronote » → **Run workflow**.

Ensuite tout est automatique. L'état de la synchro (dernière réussite ou erreur) s'affiche en bas de l'onglet EDT du site. Le jeton Pronote est renouvelé à chaque passage et rangé dans une partie de la base qu'aucun client ne peut lire ; ton mot de passe n'est jamais utilisé.

Si un jour la synchro échoue avec une erreur de connexion, refais les étapes 3 et 4 (nouveau QR code).
GitHub met en pause les tâches planifiées d'un dépôt public sans aucun commit pendant 60 jours : si ça arrive, un clic sur « Enable workflow » dans l'onglet Actions suffit.

Secours : onglet EDT → « Importer un fichier .ics ».

## Connecteur Claude (dossier `connecteur/`)

Il permet à Claude d'ajouter, déplacer, cocher ou supprimer tes tâches, de programmer des révisions et des contrôles, de lire ton EDT importé et tes points, depuis n'importe quel appareil.
Il tourne sur Render (gratuit), comme ton connecteur Gmail. Variables d'environnement dans Render (jamais dans GitHub) :

- `MCP_SECRET` : longue chaîne aléatoire (32 caractères minimum). L'adresse du connecteur sera `https://<ton-service>.onrender.com/<MCP_SECRET>/mcp`.
- `FIREBASE_SA` : le contenu JSON complet de la clé de compte de service Firebase (console Firebase → Paramètres du projet → Comptes de service → Générer une nouvelle clé privée). Cette clé donne un accès total au projet : ne la mets nulle part ailleurs, et supprime le fichier téléchargé une fois collé dans Render.
- `OWNER_EMAIL` : l'adresse Google avec laquelle tu te connectes au site.
- `PYTHON_VERSION` : `3.12.7`

Render : Root Directory `connecteur`, Build `pip install -r requirements.txt`, Start `python server.py`, offre Free.
Puis dans Claude : Paramètres → Connecteurs → Ajouter un connecteur personnalisé → colle l'adresse ci-dessus.

Le plan gratuit de Render met le service en veille après 15 min sans requête : la première action après une pause peut prendre 30 à 60 secondes.

---

## Mettre à jour le site

Après une modification, change `VERSION` dans `web/sw.js` (`'v1'` → `'v2'`…), sinon le téléphone peut garder l'ancienne version en cache. Ferme et rouvre l'appli deux fois.

## Ce que fait la sécurité

- **Firestore** : chaque compte ne peut lire et écrire que `users/SON_UID/…`. Chaque champ est vérifié (type, taille, valeurs autorisées, liens en `https://` uniquement). Tout le reste est refusé. 44 tests passés dans l'émulateur Firebase.
- **Site** : aucun texte saisi n'est injecté comme du HTML (pas de faille XSS), les liens `javascript:` sont bloqués, une politique CSP limite les scripts à ton site et à Firebase.
- **Connecteur Claude** : protégé par l'adresse secrète (`MCP_SECRET`), n'écrit que dans l'espace de ton compte (`OWNER_EMAIL`), vérifie chaque valeur (dates, heures, catégories, liens en https) avant d'écrire. La clé Firebase reste dans les variables secrètes de Render.
- Les points sont calculés sur ton téléphone : techniquement tu pourrais tricher… mais seulement contre toi-même.

## Dépannage rapide

| Message en rouge | Solution |
|---|---|
| `permission-denied` | Les règles ne sont pas publiées → étape 1.4 |
| `auth/unauthorized-domain` | Ajoute le domaine → étape 2.5 |
| « Configuration manquante » | `config.js` pas rempli → étape 1.6 |
| EDT : « Pronote bloque la lecture directe » | Normal : utilise « Importer un fichier .ics » |
