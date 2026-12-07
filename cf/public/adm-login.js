/* ==========================================================================
   adm-login.js — Yönetim paneli giriş kapısı (telefon + 4 haneli PIN)
   Token: localStorage.loginToken (Mini App ile aynı sözleşme, X-Login-Token)
   ========================================================================== */
(function () {
  'use strict';

  var KEY = 'loginToken', UKEY = 'loginTokenUser', PKEY = 'adm_phone';
  var next = null;

  function $(id) { return document.getElementById(id); }
  function token() {
    try { return localStorage.getItem(KEY) || ''; } catch (e) { return ''; }
  }
  function save(t, id) {
    try {
      localStorage.setItem(KEY, t);
      localStorage.setItem(UKEY, String(id));
      localStorage.removeItem('pinToken');
      localStorage.removeItem('pinTokenUser');
    } catch (e) {}
  }
  function clear() {
    try {
      localStorage.removeItem(KEY);
      localStorage.removeItem(UKEY);
      localStorage.removeItem('pinToken');
      localStorage.removeItem('pinTokenUser');
    } catch (e) {}
  }

  function show(msg) {
    // Tek giriş kuralı: yönetici de varsayılan /giris ekranını kullanır.
    var box = $('adm-login');
    if (box && !token()) {
      try { location.replace('/giris?next=/admin'); return; } catch (e) {}
    }
    if (!box) return;
    box.hidden = true;
    box.hidden = false;
    document.body.classList.add('p-noscroll');
    var err = $('adm-lgerr');
    if (err) err.textContent = msg || '';
    var ph = $('adm-lgphone');
    if (ph && !ph.value) {
      try { ph.value = localStorage.getItem(PKEY) || ''; } catch (e) {}
    }
    var pin = $('adm-lgpin');
    if (pin) pin.value = '';
    setTimeout(function () {
      if (ph && !ph.value) ph.focus();
      else if (pin) pin.focus();
    }, 60);
  }

  function hide() {
    var box = $('adm-login');
    if (box) box.hidden = true;
    document.body.classList.remove('p-noscroll');
  }

  function fail(msg) {
    var err = $('adm-lgerr');
    if (err) err.textContent = msg || 'Giriş yapılamadı';
  }

  function submit(ev) {
    if (ev && ev.preventDefault) ev.preventDefault();
    var phone = ($('adm-lgphone') || {}).value || '';
    var pin = ($('adm-lgpin') || {}).value || '';
    var btn = $('adm-lgok');
    phone = String(phone).trim();
    pin = String(pin).trim();
    if (phone.replace(/\D/g, '').length < 3) { fail('Telefon numarasını tam girin'); return; }
    if (!/^\d{4}$/.test(pin)) { fail('PIN 4 haneli olmalı'); return; }
    fail('');
    if (btn) { btn.disabled = true; btn.textContent = 'Giriş yapılıyor…'; }
    API.giris(phone, pin).then(function (r) {
      if (btn) { btn.disabled = false; btn.textContent = 'Giriş Yap'; }
      // Model B: tek giriş — yönetici değilse kendi arayüzüne yönlendir
      if (r && r.role && r.role !== 'yonetici') {
        try {
          if (r.role === 'kurye') {
            localStorage.setItem('ky_login', r.token);
            if (r.pin_token) localStorage.setItem('ky_pin', r.pin_token);
            if (r.refresh) localStorage.setItem('ky_refresh', r.refresh);
            localStorage.setItem('ky_ad', r.name || '');
          } else if (r.role === 'restoran') {
            localStorage.setItem('rs_login', r.token);
            localStorage.setItem('rs_id', String(r.id || ''));
            if (r.pin_token) localStorage.setItem('rs_pin', r.pin_token);
            if (r.refresh) localStorage.setItem('rs_refresh', r.refresh);
            localStorage.setItem('rs_ad', r.name || '');
          }
        } catch (e) {}
        location.replace(r.role === 'kurye' ? '/kurye' : '/restoran');
        return;
      }
      if (!r) { fail('Giriş yapılamadı.'); return; }
      save(r.token, r.id);
      try { localStorage.setItem(PKEY, phone); } catch (e) {}
      if (r.pin_must_change) {
        fail('PIN değiştirmeniz isteniyor. Mini App üzerinden PIN yenileyip tekrar deneyin.');
        return;
      }
      hide();
      if (next) next();
    }).catch(function (e) {
      if (btn) { btn.disabled = false; btn.textContent = 'Giriş Yap'; }
      fail((e && e.message) || 'Giriş yapılamadı');
    });
  }

  function bind() {
    var form = $('adm-login-form');
    if (!form || form.dataset.bound) return;
    form.dataset.bound = '1';
    form.addEventListener('submit', submit);
    var pin = $('adm-lgpin');
    if (pin) pin.addEventListener('keydown', function (e) { if (e.key === 'Enter') submit(e); });
  }

  window.ADMLogin = {
    token: token,
    user: function () {
      try { return localStorage.getItem(UKEY) || ''; } catch (e) { return ''; }
    },
    ensure: function (fn) {
      next = fn || null;
      if (token()) { hide(); if (next) next(); return; }
      bind();
      // Oturum yok → tek giriş ekranı
      try { location.replace('/giris?next=/admin'); return; } catch (e) {}
      show('');
    },
    show: show,
    hide: hide,
    logout: function () {
      clear();
      try { location.replace('/giris'); } catch (e) { location.reload(); }
    }
  };
})();