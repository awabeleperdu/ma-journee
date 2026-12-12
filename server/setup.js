// À lancer UNE fois :  node setup.js
// Connecte le serveur à ton compte Pronote avec le QR code (ton mot de passe n'est jamais demandé ni stocké).
import * as pronote from 'pawnote';
import { randomUUID } from 'node:crypto';
import { writeFileSync, mkdirSync, chmodSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';

const rl = createInterface({ input: stdin, output: stdout });
console.log(`
Connexion à Pronote par QR code
-------------------------------
1. Sur Pronote (navigateur), clique sur l'icône QR code en haut (« Code QR pour l'application mobile »).
2. Choisis un code à 4 chiffres : c'est le PIN.
3. Scanne le QR code avec l'appareil photo ou une appli « lecteur de QR code » de ton téléphone.
   Le contenu est un texte qui commence par {"jeton":... ou {"avecPageConnexion":...
4. Copie ce texte en entier et colle-le ici (le QR code expire au bout de quelques minutes).
`);
const raw = (await rl.question('Contenu du QR code : ')).trim();
const pin = (await rl.question('PIN à 4 chiffres : ')).trim();
rl.close();

let qr;
try { qr = JSON.parse(raw); } catch {
  console.error('\nERREUR : le texte collé n\'est pas du JSON valide. Recopie-le en entier, accolades comprises.');
  process.exit(1);
}
if (!/^\d{4}$/.test(pin)) { console.error('\nERREUR : le PIN doit faire exactement 4 chiffres.'); process.exit(1); }

const deviceUUID = randomUUID();
try {
  const session = pronote.createSessionHandle();
  const info = await pronote.loginQrCode(session, { deviceUUID, pin, qr });
  mkdirSync('data', { recursive: true, mode: 0o700 });
  writeFileSync('data/pronote.json', JSON.stringify({ url: info.url, kind: info.kind, username: info.username, token: info.token, deviceUUID }, null, 2), { mode: 0o600 });
  chmodSync('data/pronote.json', 0o600);
  console.log(`\nOK : connecté en tant que ${info.username}. Identifiants de session enregistrés dans data/pronote.json (lisible par toi seul).`);
  console.log('Tu peux maintenant lancer le serveur :  node index.js');
} catch (e) {
  console.error('\nERREUR de connexion à Pronote :', e && (e.message || e.name || e));
  console.error('Causes fréquentes : QR code expiré (régénère-le), mauvais PIN, ou Pronote de ton lycée qui bloque les connexions mobiles.');
  process.exit(1);
}
