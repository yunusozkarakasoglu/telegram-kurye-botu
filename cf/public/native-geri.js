/* ==========================================================================
   native-geri.js — APK (Capacitor) sistem geri tuşu
   Android geri tuşu WebView geçmişine bağlanır:
     • menü/sheet açık  → history.back() → popstate → katman kapanır
     • önceki sekme var → history.back()
     • geçmiş boş       → uygulamadan çık
   Web'de Capacitor yok → hiçbir şey yapmaz (tarayıcı geri tuşu zaten çalışır).
   ========================================================================== */
(function () {
  'use strict';
  var Cap = window.Capacitor;
  var App = Cap && Cap.Plugins && Cap.Plugins.App;
  if (!App || typeof App.addListener !== 'function') return;

  App.addListener('backButton', function () {
    try {
      if (history.length > 1) { history.back(); return; }
      App.exitApp();
    } catch (e) {
      try { App.exitApp(); } catch (e2) { /* yoksay */ }
    }
  });
})();
