/* ==========================================================================
   kurye-profil.js — Kurye profil sekmesi
   Üç alan: Ad Soyad · Telefon · PIN. Her satır düzenlenebilir; PIN değiştirilebilir.
   Uçlar: PATCH /api/profil (ad+telefon) · POST /api/pin/degistir (eski+yeni PIN)
   ========================================================================== */
(function () {
  'use strict';
  var KY = window.KY, S = KY.S;
  var $ = KY.$, esc = KY.esc;

  var ALANLAR = [
    { anahtar: 'name', etiket: 'Ad Soyad', ipucu: 'Ad Soyad', tip: 'text' },
    { anahtar: 'phone', etiket: 'Telefon', ipucu: '05xx xxx xx xx', tip: 'tel' },
    { anahtar: 'pin', etiket: 'PIN', ipucu: '', tip: 'pin' }
  ];

  function kisi() {
    return ((S.session || {}).user) || {};
  }

  function satir(a, deger, duzenleniyor) {
    if (duzenleniyor) {
      return '<div class="card ky-pf-satir duzen" data-alan="' + a.anahtar + '">' +
        '<div class="pf-et">' + esc(a.etiket) + '</div>' +
        '<div class="fld"><label for="pf-' + a.anahtar + '">' + esc(a.etiket) + '</label>' +
        '<input id="pf-' + a.anahtar + '" type="' + (a.tip === 'pin' ? 'password' : a.tip) + '"' +
        (a.tip === 'pin' ? ' inputmode="numeric" maxlength="4" autocomplete="new-password"' : ' autocomplete="off"') +
        ' placeholder="' + esc(a.ipucu) + '" value="' + esc(deger || '') + '"></div>' +
        '<div class="acts"><button class="pri" data-kaydet="' + a.anahtar + '">Kaydet</button>' +
        '<button data-vazgec="1">Vazgeç</button></div></div>';
    }
    return '<div class="card ky-pf-satir" data-alan="' + a.anahtar + '">' +
      '<div class="pf-et">' + esc(a.etiket) + '</div>' +
      '<div class="pf-deger">' + esc(deger || (a.anahtar === 'pin' ? '••••' : '—')) + '</div>' +
      '<button class="pf-duz" data-duzenle="' + a.anahtar + '">✎ Düzenle</button></div>';
  }

  /* --- PIN değiştirme: eski + yeni + tekrar --- */
  function pinFormu() {
    return '<div class="card ky-pf-satir duzen" data-alan="pin">' +
      '<div class="fld"><label for="pf-eski">Mevcut PIN</label>' +
      '<input id="pf-eski" type="password" inputmode="numeric" maxlength="4" autocomplete="current-password" placeholder="••••"></div>' +
      '<div class="fld"><label for="pf-yeni">Yeni PIN</label>' +
      '<input id="pf-yeni" type="password" inputmode="numeric" maxlength="4" autocomplete="new-password" placeholder="••••"></div>' +
      '<div class="fld"><label for="pf-yeni2">Yeni PIN (tekrar)</label>' +
      '<input id="pf-yeni2" type="password" inputmode="numeric" maxlength="4" autocomplete="new-password" placeholder="••••"></div>' +
      '<div class="acts"><button class="pri" data-pin-kaydet="1">PIN’i değiştir</button>' +
      '<button data-vazgec="1">Vazgeç</button></div></div>';
  }

  function ciz() {
    if ($('ky-not')) $('ky-not').textContent = '';
    var u = kisi();
    var duz = S.pfDuzen || '';
    var govde = ALANLAR.map(function (a) {
      if (a.anahtar === 'pin') return duz === 'pin' ? pinFormu() : satir(a, '', false);
      return satir(a, a.anahtar === 'phone' ? (u.phone || '') : (u.name || ''), duz === a.anahtar);
    }).join('');

    $('ky-govde').innerHTML =
      '<div class="card ky-pf-ust"><div class="hd"><b>' + esc(u.name || 'Kurye') + '</b>' +
      '<span class="pill">#' + esc(u.id || '') + '</span></div>' +
      '<div class="meta">Bilgilerinizi güncelleyebilir, PIN’inizi değiştirebilirsiniz.</div></div>' +
      '<div class="ky-pf">' + govde + '</div>' +
      '<p class="note" style="margin:10px 2px">Telefon değişirse yeni numarayla giriş yaparsınız. ' +
      'PIN 4 haneli olmalıdır.</p>';

    Array.prototype.forEach.call($('ky-govde').querySelectorAll('[data-duzenle]'), function (b) {
      b.onclick = function () { S.pfDuzen = b.getAttribute('data-duzenle'); ciz(); };
    });
    Array.prototype.forEach.call($('ky-govde').querySelectorAll('[data-vazgec]'), function (b) {
      b.onclick = function () { S.pfDuzen = ''; ciz(); };
    });
    Array.prototype.forEach.call($('ky-govde').querySelectorAll('[data-kaydet]'), function (b) {
      b.onclick = function () { alanKaydet(b.getAttribute('data-kaydet')); };
    });
    var pk = $('ky-govde').querySelector('[data-pin-kaydet]');
    if (pk) pk.onclick = pinKaydet;
  }

  function alanKaydet(alan) {
    var el = $('pf-' + alan);
    var deger = (el && el.value || '').trim();
    var govde = { name: kisi().name || '', phone: kisi().phone || '' };
    if (alan === 'name') {
      if (deger.length < 2) { KY.toast('Ad en az 2 karakter', 'hata'); return; }
      govde.name = deger;
    } else {
      var rakam = deger.replace(/\D/g, '');
      if (rakam.length < 10) { KY.toast('Telefon geçersiz', 'hata'); return; }
      govde.phone = rakam;
    }
    KY.istek('PATCH', '/api/profil', govde).then(function (r) {
      S.session = S.session || {};
      S.session.user = r.user;
      try { localStorage.setItem('ky_ad', r.user.name || ''); } catch (e) {}
      S.pfDuzen = '';
      KY.toast('Kaydedildi ✓');
      ciz();
    }).catch(function (e) { KY.toast(e.message || 'Kaydedilemedi', 'hata'); });
  }

  function pinKaydet() {
    var eski = ($('pf-eski') || {}).value || '';
    var yeni = ($('pf-yeni') || {}).value || '';
    var yeni2 = ($('pf-yeni2') || {}).value || '';
    if (!/^\d{4}$/.test(eski)) { KY.toast('Mevcut PIN 4 hane olmalı', 'hata'); return; }
    if (!/^\d{4}$/.test(yeni)) { KY.toast('Yeni PIN 4 hane olmalı', 'hata'); return; }
    if (yeni !== yeni2) { KY.toast('Yeni PIN’ler aynı değil', 'hata'); return; }
    KY.istek('POST', '/api/pin/degistir', { old_pin: eski, new_pin: yeni }).then(function () {
      S.pfDuzen = '';
      KY.toast('PIN değiştirildi ✓');
      ciz();
    }).catch(function (e) { KY.toast(e.message || 'PIN değişmedi', 'hata'); });
  }

  KY.gorunumler.profil = ciz;
  KY.profilSifirla = function () { S.pfDuzen = ''; };
})();