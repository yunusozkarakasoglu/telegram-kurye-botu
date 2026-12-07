/* ==========================================================================
   giris-sifirla.js — “PIN’imi unuttum” akışı (WhatsApp doğrulamalı)
   1) telefon → 2) WhatsApp kodu → 3) yeni PIN → giriş ekranı
   Uçlar: GET /api/sifirla/durum · POST /api/sifirla/baslat · /kod · /kaydet
   WhatsApp yapılandırılmadıysa buton pasif: “yöneticinizden isteyin”.
   ========================================================================== */
(function () {
  'use strict';
  var G = null;
  var $ = function (id) { return document.getElementById(id); };
  var D = { challenge: '', tel: '', reset: '' };

  function hata(id, m) { var el = $(id); if (el) el.textContent = m || ''; }

  function adim(id) {
    ['g-adim1', 'g-adim2', 's-adim1', 's-adim2', 's-adim3'].forEach(function (k) {
      var el = $(k); if (el) el.hidden = (k !== id);
    });
  }

  function aktifMi() {
    G.istek('GET', '/api/sifirla/durum').then(function (d) {
      var b = $('g-unuttum');
      if (!b) return;
      if (!d.aktif) {
        b.disabled = true;
        b.textContent = 'PIN’imi unuttum (yöneticinizden isteyin)';
      }
    }).catch(function () {
      var b = $('g-unuttum');
      if (b) { b.disabled = true; b.textContent = 'PIN’imi unuttum (şu an kullanılamıyor)'; }
    });
  }

  function baslat(tel) {
    hata('s-hata', '');
    return G.istek('POST', '/api/sifirla/baslat', { phone: tel }).then(function (r) {
      D.challenge = r.challenge; D.tel = tel;
      var not = $('s-kod-not');
      if (not) not.textContent = 'WhatsApp’tan gönderilen 4 haneli kodu girin (' + (r.phone || '') + ').';
      adim('s-adim2');
      var k = $('s-kod'); if (k) { k.value = ''; k.focus(); }
    }).catch(function (e) { hata('s-hata', e.message || 'Kod gönderilemedi.'); throw e; });
  }

  function koduDogrula(kod) {
    hata('s-kod-hata', '');
    return G.istek('POST', '/api/sifirla/kod', { challenge: D.challenge, kod: kod }).then(function (r) {
      D.reset = r.reset;
      adim('s-adim3');
      var p = $('s-yeni'); if (p) p.focus();
    }).catch(function (e) { hata('s-kod-hata', e.message || 'Kod doğrulanamadı.'); throw e; });
  }

  function pinKaydet(pin) {
    hata('s-pin-hata', '');
    return G.istek('POST', '/api/sifirla/kaydet', { reset: D.reset, pin: pin }).then(function () {
      adim('g-adim1');
      var t = $('g-tel'); if (t && D.tel) t.value = D.tel;
      var h = $('g-hata'); if (h) h.textContent = 'PIN’iniz güncellendi. Yeni PIN ile giriş yapın.';
      var p = $('g-pin'); if (p) { p.value = ''; p.focus(); }
    }).catch(function (e) { hata('s-pin-hata', e.message || 'PIN kaydedilemedi.'); throw e; });
  }

  function bagla() {
    var unuttum = $('g-unuttum');
    if (unuttum) unuttum.onclick = function () {
      adim('s-adim1');
      var t = $('s-tel');
      if (t) {
        try { t.value = $('g-tel').value || localStorage.getItem('g_tel') || ''; } catch (e) {}
        t.focus();
      }
    };
    var f1 = $('s-form');
    if (f1) f1.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var tel = ($('s-tel').value || '').replace(/\D/g, '');
      if (tel.length < 10) { hata('s-hata', 'Telefon numarasını tam girin.'); return; }
      try { localStorage.setItem('g_tel', tel); } catch (e) {}
      baslat(tel).catch(function () {});
    });
    var f2 = $('s-kod-form');
    if (f2) f2.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var kod = ($('s-kod').value || '').replace(/\D/g, '');
      if (kod.length !== 4) { hata('s-kod-hata', 'Kod 4 haneli olmalı.'); return; }
      koduDogrula(kod).catch(function () {});
    });
    var f3 = $('s-pin-form');
    if (f3) f3.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var p1 = ($('s-yeni').value || '').trim();
      var p2 = ($('s-yeni2').value || '').trim();
      if (!/^\d{4}$/.test(p1)) { hata('s-pin-hata', 'PIN 4 haneli olmalı.'); return; }
      if (p1 !== p2) { hata('s-pin-hata', 'PIN’ler aynı değil.'); return; }
      pinKaydet(p1).catch(function () {});
    });
    var vaz = $('s-vazgec'), geri = $('s-geri1');
    if (vaz) vaz.onclick = function () { adim('g-adim1'); };
    if (geri) geri.onclick = function () { adim('s-adim1'); };
    aktifMi();
  }

  document.addEventListener('DOMContentLoaded', function () {
    G = window.GIRIS;
    if (!G) return;
    window.SIFIRLA_GIZLE = function (gizle) {
      if (!gizle) { adim('s-adim1'); return; }
      ['s-adim1', 's-adim2', 's-adim3'].forEach(function (k) {
        var el = $(k); if (el) el.hidden = true;
      });
    };
    bagla();
  });
})();