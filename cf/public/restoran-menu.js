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

    /* 1) Çalışma saatleri + limit */
    var saatKart = kart('Çalışma saatleri',
      '<div class="rs-det"><span>Açılış</span><b>' + esc(a.open_time || '—') + '</b></div>' +
      '<div class="rs-det"><span>Kapanış</span><b>' + esc(a.close_time || '—') + '</b></div>' +
      '<div class="rs-det"><span>Paket başına limit</span><b>' + esc(a.limit || 3) + '</b></div>' +
      '<div class="rs-det"><span>Öncelik penceresi</span><b>' + esc(a.priority_seconds || 10) + ' sn</b></div>');

    /* 2) Bölgeler */
    var bolgeler = (a.regions || []).map(function (b) {
      return '<span class="p-badge">' + esc(b) + '</span>';
    }).join(' ');
    var bolgeKart = kart('Bölgeler',
      '<div class="vchips">' + (bolgeler || '<span class="note">Tanımlı değil</span>') + '</div>' +
      '<p class="note" style="margin:8px 0 0">Bölgeleri yalnız yönetici düzenler; restoran panelinde salt okunur.</p>');

    /* 3) Fiyatlandırma — km aralıkları + ücretler (yönetici tarifesiyle senkron) */
    var tarife = a.tariff || [];
    var araliklar = a.tariff_intervals || [];
    var satirlar = tarife.map(function (tl, i) {
      var etiket = araliklar[i] || (i === 0 ? '0–3' : '> ' + i + ' km');
      return '<div class="rs-det rs-fiyat"><span>' + esc(etiket) + ' km</span><b>' + esc(tl) + ' TL</b></div>';
    }).join('');
    var fiyatKart = kart('Fiyatlandırma (km aralıkları)',
      '<div class="rs-fiyatlar">' + (satirlar || '<p class="note">Tarife tanımlı değil</p>') + '</div>' +
      '<div class="rs-det" style="margin-top:8px;border-top:1px solid #2a2f34;padding-top:8px">' +
        '<span>10 km üzeri (her km)</span><b>+ ' + esc(a.extra_per_km != null ? a.extra_per_km : 0) + ' TL</b></div>' +
      '<p class="note" style="margin:8px 0 0">Kesin ücret, kurye kilometreyi girdiğinde bu tarifeden hesaplanır: ' +
      'taban ücret + (10 km üzeri her tam km × ek ücret).</p>');

    /* 4) Ödeme tipleri */
    var odemeKart = kart('Ödeme tipleri',
      '<div class="vchips">' + (a.payments || []).map(function (o) {
        return '<span class="p-badge">' + esc(o) + '</span>';
      }).join(' ') + '</div>');

    /* 5) Kurallar — tam metin (yönetici metinleriyle senkron) */
    var k = a.rules || {};
    var ADLAR = [['mesafeler', 'Mesafeler'], ['teslimat', 'Teslimat süresi'], ['iptal', 'İptal durumları'],
      ['cihaz', 'Cihaz / ekipman'], ['sabit', 'Sabit kurallar']];
    var kuralHTML = ADLAR.filter(function (x) { return k[x[0]]; }).map(function (x) {
      return '<div class="rs-kural"><b>' + esc(x[1]) + '</b><p>' + esc(k[x[0]]) + '</p></div>';
    }).join('');
    var kuralKart = kart('Kurallar', kuralHTML || '<p class="note">Kural metni tanımlı değil</p>');

    hedef.innerHTML = saatKart + bolgeKart + fiyatKart + odemeKart + kuralKart;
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
      kart('Hesabımı sil',
        '<p class="note" style="margin:0 0 8px">Hesabınız kapatılır, ad/telefon/PIN gibi kişisel veriler anonimleştirilir. ' +
        'Geçmiş paket ve ödeme kayıtları yasal saklama süresi boyunca (10 yıl) tutulur.</p>' +
        '<div class="fld"><label>PIN (onay için)</label><input class="p-in" id="rs-delpin" type="password" inputmode="numeric" maxlength="4"></div>' +
        '<button class="p-btn" id="rs-del" style="border-color:#5a3b3b;color:#e08a8a">Hesabımı kalıcı olarak sil</button>') +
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
    RP.$('rs-del').onclick = function () {
      var pin = (RP.$('rs-delpin').value || '').trim();
      if (!/^\d{4}$/.test(pin)) { RP.toast('PIN 4 haneli olmalı', 'hata'); return; }
      RP.onay('Hesabı sil', 'Hesabınız silinecek ve kişisel verileriniz anonimleştirilecek. Bu işlem geri alınamaz.', 'Kalıcı sil').then(function (ok) {
        if (!ok) return;
        RP.istek('POST', '/api/hesap/sil', { pin: pin }).then(function (r) {
          RP.toast((r && r.mesaj) || 'Hesabınız silindi');
          setTimeout(function () { try { RP.cikis(); } catch (e) { location.reload(); } }, 1200);
        }).catch(function (e) { RP.toast(e.message || 'Silinemedi', 'hata'); });
      });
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