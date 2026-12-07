/* ==========================================================================
   giris-sifirla.js — “Şifremi unuttum” (basit akış)
   Telefon → mevcut şifre (PIN) WhatsApp’a gönderilir → üstte bildirim → giriş ekranı.
   Doğrulamalar: boş/eksik numara, harf-işaret, sistemde kayıt yok.
   ========================================================================== */
(function () {
  'use strict';
  var G = null, sonTel = '', bildirimZaman = 0;
  var $ = function (id) { return document.getElementById(id); };

  var MESAJ = {
    bicim: 'Telefon numarası 05553332211 şeklinde olmalıdır.',
    rakam: 'Sadece rakam girişi olmalıdır.',
    yok: 'Sistemde bu şekilde kayıt bulunamadı.',
    kapali: 'WhatsApp gönderimi şu an kapalı. Yöneticinize başvurun.',
    bekle: 'Yeni mesaj için birkaç saniye bekleyin.',
  };

  function hata(id, m) { var el = $(id); if (el) el.textContent = m || ''; }

  function adim(id) {
    ['g-adim1', 'g-adim2', 's-adim1'].forEach(function (k) {
      var el = $(k); if (el) el.hidden = (k !== id);
    });
  }

  /** Üstte yeşil bildirim: “Şifreniz WhatsApp’a gönderildi · 05xx…”. */
  function bildir(alt) {
    var k = $('g-bildirim');
    if (!k) return;
    $('g-bildirim-alt').textContent = alt || '';
    k.hidden = false;
    bildirimZaman = Date.now();
    try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { window.scrollTo(0, 0); }
    setTimeout(function () {
      if (Date.now() - bildirimZaman >= 7000) k.hidden = true;
    }, 7200);
  }

  function girisEkrani(mesaj) {
    adim('g-adim1');
    var t = $('g-tel');
    if (t && sonTel) t.value = sonTel;
    var p = $('g-pin');
    if (p) { p.value = ''; p.focus(); }
    hata('g-hata', mesaj ||
      (sonTel ? 'Şifreniz WhatsApp’a gönderildi. Mesaj gelmezse sohbete “merhaba” yazıp tekrar deneyin.' : ''));
    hata('s-hata', '');
  }

  /** Numara doğrulaması: yalnız rakam, 11 hane, 05 ile başlar. */
  function numaraKontrol(tel, hataId) {
    if (/[^\d]/.test(tel)) { hata(hataId, MESAJ.rakam); return null; }
    if (!/^05\d{9}$/.test(tel)) { hata(hataId, MESAJ.bicim); return null; }
    return tel;
  }

  function gonder(telGiris) {
    hata('s-hata', '');
    var tel = numaraKontrol(String(telGiris || '').trim(), 's-hata');
    if (!tel) return Promise.reject(new Error('bicim'));
    var btn = $('s-gonder');
    if (btn) { btn.disabled = true; btn.textContent = 'Gönderiliyor…'; }
    return G.istek('POST', '/api/sifirla/baslat', { phone: tel }).then(function (r) {
      sonTel = tel;
      try { localStorage.setItem('g_tel', tel); } catch (e) {}
      bildir((r && r.phone ? r.phone : '') + (r && r.gecici ? ' · yeni şifre' : ''));
      girisEkrani('');
    }).catch(function (e) {
      if (e.status === 404) hata('s-hata', MESAJ.yok);
      else if (e.status === 429) hata('s-hata', MESAJ.bekle);
      else if (e.status === 503) hata('s-hata', MESAJ.kapali);
      else if (e.code === 'wa_token') hata('s-hata', 'WhatsApp bağlantısının süresi doldu. Yöneticinizden şifre isteyin.');
      else if (e.status === 422) hata('s-hata', MESAJ.bicim);
      else hata('s-hata', e.message || 'Gönderilemedi.');
      throw e;
    }).then(function () {
      if (btn) { btn.disabled = false; btn.textContent = 'Gönder'; }
    }, function () {
      if (btn) { btn.disabled = false; btn.textContent = 'Gönder'; }
    });
  }

  function bagla() {
    var unuttum = $('g-unuttum');
    if (unuttum) unuttum.onclick = function () {
      adim('s-adim1');
      hata('s-hata', '');
      var t = $('s-tel');
      if (t) {
        try { t.value = $('g-tel').value || localStorage.getItem('g_tel') || ''; } catch (e) {}
        t.focus();
      }
    };

    // harf/işaret yazılırsa uyarı + otomatik temizleme
    ['g-tel', 's-tel'].forEach(function (id) {
      var el = $(id);
      if (!el) return;
      el.addEventListener('input', function () {
        var ham = el.value || '';
        var temiz = ham.replace(/\D/g, '').slice(0, 11);
        if (temiz !== ham) {
          el.value = temiz;
          hata(id === 'g-tel' ? 'g-hata' : 's-hata', MESAJ.rakam);
        } else if (document.getElementById(id === 'g-tel' ? 'g-hata' : 's-hata').textContent === MESAJ.rakam) {
          hata(id === 'g-tel' ? 'g-hata' : 's-hata', '');
        }
      });
    });
    var pin = $('g-pin');
    if (pin) pin.addEventListener('input', function () {
      pin.value = (pin.value || '').replace(/\D/g, '').slice(0, 4);
    });

    var f = $('s-form');
    if (f) f.addEventListener('submit', function (ev) {
      ev.preventDefault();
      gonder($('s-tel').value).catch(function () {});
    });
    var vaz = $('s-vazgec');
    if (vaz) vaz.onclick = function () { girisEkrani(''); };
  }

  document.addEventListener('DOMContentLoaded', function () {
    G = window.GIRIS;
    if (!G) return;
    window.SIFIRLA_GIZLE = function () { /* adımlar kendi içinde yönetilir */ };
    window.SIFIRLA_BILDIR = bildir;
    window.SIFIRLA_AC = function () { var b = $('g-unuttum'); if (b) b.click(); };
    bagla();
  });

  // Doğrulama mesajları giris.js'te de kullanılır
  window.NUMARA_MESAJ = MESAJ;
})();