// 1) Colle ici la config de TON projet Firebase (console Firebase > Paramètres du projet > Tes applications > Web).
//    Ces valeurs ne sont pas secrètes : la sécurité vient des règles Firestore (firestore.rules).
export const firebaseConfig = {
  apiKey: "AIzaSyDZPfuEU9uu0fQuxOSazqKQYzWeLjrw36I",
  authDomain: "ma-journee-259b1.firebaseapp.com",
  projectId: "ma-journee-259b1",
  storageBucket: "ma-journee-259b1.firebasestorage.app",
  messagingSenderId: "1049314566739",
  appId: "1:1049314566739:web:3759392d9163fbf4f39ca6"
};

// 2) Lien vers ton site de cours, proposé par défaut quand tu ajoutes une révision BTS.
export const COURSE_SITE = "https://bts-ciel-cours.pages.dev";

// 3) Lien vers Hifz pour le bouton « Écouter » des révisions de Coran (simple lien, aucune donnée partagée).
//    Laisse vide pour cacher le bouton.
export const HIFZ_URL = "";
