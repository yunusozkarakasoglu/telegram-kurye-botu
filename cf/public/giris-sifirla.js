/* ==========================================================================
   giris-sifirla.js — “PIN’imi unuttum” (basit akış)
   telefon → WhatsApp’a MEVCUT PIN gönderilir → “gönderildi” bildirimi → giriş ekranı.
   Uçlar: GET /api/sifirla/durum · POST /api/sifirla/baslat
   WhatsApp yapılandırılmadıysa buton pasif: “yöneticinizden isteyin”.
   ========================================================================== */
(function () {
  'use strict';
  var G = null, sonTel = '';
  var $ = function (id) { return document.getElementById(id); };

  function hata(id, m) { var el = $(id); if (el) el.textContent = m || ''; }

  function adim(id) {
    ['g-adim1', 's-adim1', 's-adim2'].forEach(function (k) {
      var el = $(k); if (el) el.hidden = (k !== id);
    });
  }

  function durum() {
    G.istek('GET', '/api/sifirla/durum').then(function (d) {
      var b = $('g-unuttum');
      if (b && !d.aktif) {
        b.disabled = true;
        b.textContent = 'PIN’imi unuttum (yöneticinizden isteyin)';
      }
    }).catch(function () {
      var b = $('g-unuttum');
      if (b) { b.disabled = true; b.textContent = 'PIN’imi unuttum (şu an kullanılamıyor)'; }
    });
  }

  function girisEkrani() {
    adim('g-adim1');
    var t = $('g-tel');
    if (t && sonTel) t.value = sonTel;
    var p = $('g-pin');
    if (p) { p.value = ''; p.focus(); }
    var h = $('g-hata');
    if (h) h.textContent = sonTel ? 'PIN’iniz WhatsApp’a gönderildi. Gelen PIN ile giriş yapın.' : '';
  }

  function gonder(tel) {
    hata('s-hata', '');
    var btn = $('s-gonder');
    if (btn) { btn.disabled = true; btn.textContent = 'Gönderiliyor…'; }
    return G.istek('POST', '/api/sifirla/baslat', { phone: tel }).then(function (r) {
      sonTel = tel;
      var ozet = $('s-ozet');
      if (ozet) {
        ozet.textContent = (r.gecici ? 'Yeni PIN’iniz' : 'Mevcut PIN’iniz') +
          ' WhatsApp’tan ' + (r.phone || 'numaranıza') + ' gönderildi.';
      }
      adim('s-adim2');
    }).catch(function (e) {
      hata('s-hata', e.status === 429 ? 'Yeni mesaj için birkaç saniye bekleyin.' : (e.message || 'Gönderilemedi.'));
      throw e;
    }).then(function () {
      if (btn) { btn.disabled = false; btn.textContent = 'PIN’imi gönder'; }
    });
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
    var f = $('s-form');
    if (f) f.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var tel = ($('s-tel').value || '').replace(/\D/g, '');
      if (tel.length < 10) { hata('s-hata', 'Telefon numarasını tam girin.'); return; }
      try { localStorage.setItem('g_tel', tel); } catch (e) {}
      gonder(tel).catch(function () {});
    });
    var don = $('s-don');
    if (don) don.onclick = girisEkrani;
    var tekrar = $('s-tekrar');
    if (tekrar) tekrar.onclick = function () {
      if (sonTel) gonder(sonTel).catch(function () {});
    };
    var vaz = $('s-vazgec');
    if (vaz) vaz.onclick = function () { adim('g-adim1'); };
    durum();
  }

  document.addEventListener('DOMContentLoaded', function () {
    G = window.GIRIS;
    if (!G) return;
    window.SIFIRLA_GIZLE = function () { /* adımlar kendi içinde yönetilir */ };
    bagla();
  });
})();
