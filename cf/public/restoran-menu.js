/* ==========================================================================
   restoran-menu.js — Sistem (Bölgeler + Kurallar) · Profil (PIN) · Destek
   Mobil Mini App'in menü öğelerinin web karşılığı.
   ========================================================================== */
(function () {
  'use strict';
  var RP = window.RP;
  var esc = RP.esc;

  function kart(baslik, icerik, ek) {
    return '<div class="card" style="padding:12px;margin-bottom:10px"><b>' + esc(baslik) + '</b>' +
      '<div style="margin-top:8px">' + icerik + '</div></div>' + (ek || '');
  }

  /* ---------------- Sistem ---------------- */
  RP.gorunumler.sistem = function (hedef, alt) {
    RP.baslik('Sistem', alt);
    var a = RP.ayar || {};
    var bolgeler = (a.regions || []).map(function (b) {
      return '<span class="p-badge">' + esc(b) + '</span>';
    }).join(' ');
    var k = a.rules || {};
    var kural = function (ad, metin) {
      if (!metin) return '';
      return '<div class="rs-det"><span>' + esc(ad) + '</span><b style="white-space:pre-wrap;text-align:right;max-width:70%">' +
        esc(metin) + '</b></div>';
    };
    hedef.innerHTML =
      kart('Çalışma saatleri',
        '<p class="note" style="margin:0">Açılış <b>' + esc(a.open_time || '—') + '</b> · Kapanış <b>' +
        esc(a.close_time || '—') + '</b> · Paket başına limit <b>' + esc(a.limit || 3) + '</b></p>') +
      kart('Bölgeler', '<div class="vchips">' + (bolgeler || '<span class="note">Tanımlı değil</span>') + '</div>',
        '<p class="note">Bölgeleri yalnız yönetici düzenler; burada salt okunur.</p>') +
      kart('Kurallar',
        (kural('Mesafeler', k.mesafeler) + kural('İptal durumları', k.iptal) + kural('Telefon', k.telefon) +
          kural('Genel', k.genel)) || '<p class="note">Kural metni tanımlı değil</p>') +
      kart('Fiyatlandırma',
        '<p class="note" style="margin:0">0–3 km <b>' + esc(a.base_tl || 0) + ' TL</b> · 10 km üzeri her km <b>' +
        esc(a.extra_per_km || 0) + ' TL</b>. Kesin ücret, kurye km girdiğinde tarifeden hesaplanır.</p>');
  };

  /* ---------------- Profil ---------------- */
  RP.gorunumler.profil = function (hedef, alt) {
    RP.baslik('Profil', alt);
    var ad = '';
    try { ad = localStorage.getItem('rs_ad') || ''; } catch (e) {}
    hedef.innerHTML =
      kart('Hesap',
        '<div class="rs-det"><span>Ad</span><b>' + esc(ad || '—') + '</b></div>' +
        '<div class="rs-det"><span>Telefon</span><b>' + esc((RP.ayar || {}).__telefon || '—') + '</b></div>' +
        '<p class="note">Telefon/ad değişikliği için yöneticinize başvurun.</p>') +
      kart('PIN değiştir',
        '<div class="fld"><label>Mevcut PIN</label><input class="p-in" id="rs-p0" type="password" inputmode="numeric" maxlength="4"></div>' +
        '<div class="fld"><label>Yeni PIN</label><input class="p-in" id="rs-p1" type="password" inputmode="numeric" maxlength="4"></div>' +
        '<div class="fld"><label>Yeni PIN (tekrar)</label><input class="p-in" id="rs-p2" type="password" inputmode="numeric" maxlength="4"></div>' +
        '<button class="p-btn pri" id="rs-pkaydet">PIN Kaydet</button>');
    RP.$('rs-pkaydet').onclick = function () {
      var p0 = (RP.$('rs-p0').value || '').trim();
      var p1 = (RP.$('rs-p1').value || '').trim();
      var p2 = (RP.$('rs-p2').value || '').trim();
      if (!/^\d{4}$/.test(p1)) { RP.toast('Yeni PIN 4 haneli olmalı', 'hata'); return; }
      if (p1 !== p2) { RP.toast('PIN’ler uyuşmuyor', 'hata'); return; }
      RP.istek('POST', '/api/pin/degistir', { old_pin: p0, new_pin: p1 }).then(function () {
        RP.toast('PIN güncellendi');
        return RP.istek('POST', '/api/pin/dogrula', { pin: p1 }).then(function (r) {
          try { localStorage.setItem('rs_pin', r.token); } catch (e) {}
        });
      }).catch(function (e) { RP.toast(e.message || 'PIN değişmedi', 'hata'); });
    };
    RP.istek('GET', '/api/oturum').then(function (s) {
      var u = (s && s.user) || {};
      if (u.phone) RP.ayar.__telefon = u.phone;
      if (u.name) { try { localStorage.setItem('rs_ad', u.name); } catch (e) {} }
      var el = hedef.querySelectorAll('.rs-det b');
      if (el && el[0]) el[0].textContent = u.name || '—';
      if (el && el[1]) el[1].textContent = u.phone || '—';
    }).catch(function () {});
  };

  /* ---------------- Destek ---------------- */
  RP.gorunumler.destek = function (hedef, alt) {
    RP.baslik('Destek', alt);
    hedef.innerHTML = kart('Yöneticiler', '<div id="rs-destek"><p class="note">Yükleniyor…</p></div>',
      '<p class="note">Acil durumda telefonla ulaşın.</p>');
    RP.istek('GET', '/api/destek').then(function (d) {
      var items = d.items || [];
      RP.$('rs-destek').innerHTML = items.length ? items.map(function (y) {
        return '<div class="satir" style="margin-top:8px"><div class="m"><b>' + esc(y.name) + '</b>' +
          '<small>' + esc(y.phone || 'telefon yok') + '</small></div>' +
          (y.phone ? '<a class="p-btn" href="tel:' + esc(y.phone) + '">☎ Ara</a>' : '') + '</div>';
      }).join('') : '<p class="note">Kayıt yok</p>';
    }).catch(function () { RP.$('rs-destek').innerHTML = '<p class="note">Alınamadı</p>'; });
  };
})();