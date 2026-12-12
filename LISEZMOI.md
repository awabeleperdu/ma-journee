# Ma journée : guide d'installation

Site : **https://awabeleperdu.github.io/ma-journee/**

## Déjà fait

- Projet Firebase **ma-journee-259b1** (plan gratuit Spark, séparé de Hifz) : connexion Google activée, base Firestore à Paris (europe-west9) en mode production, règles de `firestore.rules` publiées, appli web enregistrée, domaine `awabeleperdu.github.io` autorisé.
- `config.js` est rempli avec la configuration de ce projet.
- Le code est sur GitHub, servi par GitHub Pages depuis la racine du dépôt.

Fichiers du dépôt :

```
index.html, app.js, logic.js, config.js, styles.css, theme.js, sw.js, manifest.webmanifest, icons/
firestore.rules      → règles Firestore (déjà publiées ; à recoller dans la console si tu les modifies)
server/              → serveur Pronote pour ton VPS (étape 4)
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

## Étape 4 : serveur Pronote sur le VPS

Il faut : **Node.js 18 ou plus** (`node -v` pour vérifier) et **une adresse en HTTPS** pour le VPS (le navigateur refuse le HTTP). Si tu n'as pas de nom de domaine, un sous-domaine gratuit DuckDNS (https://www.duckdns.org) pointé vers l'IP du VPS marche très bien.

```bash
# 1. Copier le dossier server/ sur le VPS, par ex. dans ~/ma-journee/server
cd ~/ma-journee/server
npm install

# 2. Config
cp env.example .env
nano .env        # remplis FIREBASE_PROJECT_ID, OWNER_UID, ALLOWED_ORIGIN
```

- `FIREBASE_PROJECT_ID` = `ma-journee-259b1`.
- `OWNER_UID` = ton UID (Firebase → Authentication → Utilisateurs, une fois connecté au site au moins une fois).
- `ALLOWED_ORIGIN` = `https://awabeleperdu.github.io` (sans `/ma-journee` ni `/` final).

```bash
# 3. Connexion à Pronote par QR code (ton mot de passe n'est jamais demandé)
node setup.js
# → suis les instructions : QR code Pronote + PIN à 4 chiffres

# 4. Test
node index.js
# dans un autre terminal :
curl http://127.0.0.1:8787/health      # doit répondre {"ok":true}
```

**Le lancer en permanence** : édite `ma-journee-pronote.service` (remplace `UTILISATEUR`), puis :

```bash
sudo cp ma-journee-pronote.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now ma-journee-pronote
journalctl -u ma-journee-pronote -f     # voir les logs et les erreurs
```

**HTTPS avec Caddy** (le plus simple) : installe Caddy (https://caddyserver.com/docs/install), copie `Caddyfile.example` dans `/etc/caddy/Caddyfile` en mettant ton domaine, puis `sudo systemctl reload caddy`. Le certificat est automatique.

Enfin, dans le site : ⚙️ **Réglages** → *Adresse de ton serveur Pronote* → `https://pronote.ton-domaine.fr` → **Enregistrer et tester**. Ouvre l'onglet **EDT**.

Si Pronote finit par refuser la connexion (message « relance node setup.js »), refais simplement `node setup.js` avec un nouveau QR code, puis `sudo systemctl restart ma-journee-pronote`.

---

## Mettre à jour le site

Après une modification, change `VERSION` dans `web/sw.js` (`'v1'` → `'v2'`…), sinon le téléphone peut garder l'ancienne version en cache. Ferme et rouvre l'appli deux fois.

## Ce que fait la sécurité

- **Firestore** : chaque compte ne peut lire et écrire que `users/SON_UID/…`. Chaque champ est vérifié (type, taille, valeurs autorisées, liens en `https://` uniquement). Tout le reste est refusé. 38 tests passés dans l'émulateur Firebase.
- **Site** : aucun texte saisi n'est injecté comme du HTML (pas de faille XSS), les liens `javascript:` sont bloqués, une politique CSP limite les scripts à ton site et à Firebase.
- **Serveur Pronote** : n'écoute qu'en local derrière Caddy (HTTPS), n'accepte que TON compte Firebase (`OWNER_UID`) et que ton site (CORS), limite à 30 requêtes par minute. Le jeton Pronote est stocké dans `data/pronote.json`, lisible seulement par ton utilisateur. Ton mot de passe Pronote n'est jamais stocké.
- Les points sont calculés sur ton téléphone : techniquement tu pourrais tricher… mais seulement contre toi-même.

## Dépannage rapide

| Message en rouge | Solution |
|---|---|
| `permission-denied` | Les règles ne sont pas publiées → étape 1.4 |
| `auth/unauthorized-domain` | Ajoute le domaine → étape 2.5 |
| « Configuration manquante » | `config.js` pas rempli → étape 1.6 |
| EDT : « serveur injoignable » | Vérifie l'adresse https, que le service tourne (`systemctl status ma-journee-pronote`) et Caddy |
| EDT : « compte n'est pas autorisé » | `OWNER_UID` faux dans `.env` |
| EDT : « Jeton invalide » | Recharge la page ; sinon `FIREBASE_PROJECT_ID` faux |
