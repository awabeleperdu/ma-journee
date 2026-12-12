# Ma journée : guide d'installation

Site : **https://awabeleperdu.github.io/ma-journee/**

## Déjà fait

- Projet Firebase **ma-journee-259b1** (plan gratuit Spark, séparé de Hifz) : connexion Google activée, base Firestore à Paris (europe-west9) en mode production, règles de `firestore.rules` publiées, appli web enregistrée, domaine `awabeleperdu.github.io` autorisé.
- `config.js` est rempli avec la configuration de ce projet.
- Le code est sur GitHub, servi par GitHub Pages depuis la racine du dépôt.
- Pas de serveur pour l'emploi du temps : il s'importe depuis Pronote (fichier iCal .ics).

Fichiers du dépôt :

```
index.html, app.js, logic.js, config.js, styles.css, theme.js, sw.js, manifest.webmanifest, icons/
firestore.rules      → règles Firestore (déjà publiées ; à recoller dans la console si tu les modifies)
connecteur/          → connecteur Claude (MCP), hébergé sur Render comme le connecteur Gmail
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

## Emploi du temps (sans serveur)

Dans Pronote : onglet **Emploi du temps** → icône **iCal** (exporter) → télécharge le fichier `.ics`.
Dans le site : onglet **EDT** (ou ⚙️ Réglages) → **Importer un fichier .ics**. À refaire quand ton EDT change.
Tu peux aussi coller le lien iCal dans Réglages : le site essaie de se mettre à jour tout seul, mais ça ne marche que si Pronote autorise la lecture depuis un autre site (sinon un message rouge le dit, et tu restes sur l'import de fichier).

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
