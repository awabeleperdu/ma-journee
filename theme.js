// Applique le thème avant l'affichage (évite le flash blanc en mode sombre).
(function () {
  var pref = 'auto';
  try { pref = localStorage.getItem('theme') || 'auto'; } catch (e) {}
  var dark = pref === 'dark' || (pref === 'auto' && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
})();
