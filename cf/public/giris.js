/* ==========================================================================
   giris.js — TEK GİRİŞ: telefon + PIN → role göre arayüz yönlendirmesi
   kurye → /kurye · restoran → /restoran · yonetici → /admin
   Token'lar ilgili panelin beklediği anahtarlara yazılır; oturum hatırlanır.
   ========================================================================== */
(function () {
  'use strict';
  var HEDEF = { kurye: '/kurye', restoran: '/restoran', yonetici: '/admin' };
  var $ = function (id) { return document.getElementById(id); };
  var hata = function (m) { var el = $('g-hata'); if (el) el.textContent = m || ''; };

  function istek(method, yol, govde, token) {
    return fetch(yol, {
      method: method,
      headers: Object.assign({ 'Content-Type': 'application/json' }, token ? { 'X-Login-Token': token } : {}),
      credentials: 'same-origin',
      body: govde ? JSON.stringify(govde) : undefined,
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) { var e = new Error(j.error || ('Hata ' + r.status)); e.status = r.status; e.code = j.code; throw e; }
        return j;
      });
    });
  }

  function kaydet(rol, g, pinToken) {
    try {
      if (rol === 'kurye') {
        localStorage.setItem('ky_login', g.token);
        if (pinToken) localStorage.setItem('ky_pin', pinToken);
        if (g.refresh) localStorage.setItem('ky_refresh', g.refresh);
        localStorage.setItem('ky_ad', g.name || '');
      } else if (rol === 'restoran') {
        localStorage.setItem('rs_login', g.token);
        localStorage.setItem('rs_id', String(g.id || ''));
        if (pinToken) localStorage.setItem('rs_pin', pinToken);
        if (g.refresh) localStorage.setItem('rs_refresh', g.refresh);
        localStorage.setItem('rs_ad', g.name || '');
      } else {
        localStorage.setItem('loginToken', g.token);
        localStorage.setItem('loginTokenUser', String(g.id || ''));
        localStorage.removeItem('pinToken');
        localStorage.removeItem('pinTokenUser');
      }
    } catch (e) { /* özel mod */ }
  }

  /** Cihazda geçerli oturum varsa doğrudan role göre git. */
  function hatirlaVeGit() {
    var adaylar = [
      { rol: 'kurye', token: localStorage.getItem('ky_login') },
      { rol: 'restoran', token: localStorage.getItem('rs_login') },
      { rol: 'yonetici', token: localStorage.getItem('loginToken') },
    ].filter(function (a) { return !!a.token; });
    if (!adaylar.length) return Promise.resolve(false);

    return Promise.all(adaylar.map(function (a) {
      return istek('GET', '/api/oturum', null, a.token)
        .then(function (s) { return { rol: s && s.role, aktif: !!(s && s.user) }; })
        .catch(function () { return null; });
    })).then(function (sonuc) {
      for (var i = 0; i < adaylar.length; i++) {
        var s = sonuc[i];
        if (s && s.rol && HEDEF[s.rol]) { git(s.rol); return true; }
      }
      return false;
    });
  }

  function git(rol) {
    var hedef = HEDEF[rol] || '/giris';
    try {
      var istenen = new URLSearchParams(location.search).get('next') || '';
      var IZINLI = ['/vardiya'];
      if (istenen && IZINLI.indexOf(istenen) >= 0) hedef = istenen;                        // kurye alt sayfaları
      else if (istenen && hedef !== '/giris' && istenen.indexOf(hedef) === 0) hedef = istenen; // ?next=/admin yetkiliyse
    } catch (e) {}
    try { location.replace(hedef); } catch (e) { location.href = hedef; }
  }

  /** Oturumu kaydet ve role göre yönlendir (tek adım: telefon + şifre). */
  function oturumTamamla(g, pin) {
    var rol = g.role;
    if (!HEDEF[rol]) throw new Error('Bu hesap için tanımlı arayüz yok.');
    var pinToken = g.pin_token || '';
    var adim = Promise.resolve();
    // İlk girişte şifre değişimi zorunluysa aynı şifre ile onayla (panellerde ek şifre ekranı yok)
    if (g.pin_must_change) {
      adim = istek('POST', '/api/pin/degistir', { old_pin: pin, new_pin: pin }, g.token).catch(function () {});
    }
    return adim.then(function () {
      kaydet(rol, g, pinToken);
      git(rol);
      return g;
    });
  }

  function girisYap(tel, pin) {
    hata('');
    return istek('POST', '/api/giris', { phone: tel, pin: pin }).then(function (g) {
      return oturumTamamla(g, pin);
    });
  }

  // Şifremi unuttum modülü bu yardımcıları kullanır
  window.GIRIS = { istek: istek, kaydet: kaydet, git: git, HEDEF: HEDEF, oturumTamamla: oturumTamamla };

  document.addEventListener('DOMContentLoaded', function () {
    var form = $('g-form');
    hatirlaVeGit().then(function (atlandi) {
      if (atlandi) return;
      var tel = $('g-tel'), pin = $('g-pin');
      try { tel.value = localStorage.getItem('adm_phone') || localStorage.getItem('g_tel') || ''; } catch (e) {}
      if (window.innerWidth > 420 && tel.value) pin.focus(); else tel.focus();
    });
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var tel = ($('g-tel').value || '').replace(/\D/g, '');
      var pin = ($('g-pin').value || '').trim();
      if (!/^05\d{9}$/.test(tel)) { hata('Telefon numarası 05553332211 şeklinde olmalıdır.'); return; }
      if (!/^\d{4}$/.test(pin)) { hata('Şifre 4 haneli olmalı.'); return; }
      var btn = $('g-gir');
      btn.disabled = true; btn.textContent = 'Giriş yapılıyor…';
      try { localStorage.setItem('g_tel', tel); } catch (e) {}
      girisYap(tel, pin).catch(function (e) {
        hata(e.status === 429 ? 'Çok fazla hatalı deneme. 1 dakika sonra tekrar deneyin.' : (e.message || 'Giriş yapılamadı.'));
      }).then(function () { btn.disabled = false; btn.textContent = 'Giriş Yap'; });
    });
  });
})();
