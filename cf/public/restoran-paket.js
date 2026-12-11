/* ==========================================================================
   restoran-paket.js — Paketlerim: filtre, kart detayı, iptal, kurye iptal bildirimi
   Mobil Mini App ile aynı uçlar: /restoran/paketlerim, /restoran/iptaller,
   /restoran/iptal-onizleme, /paket/:id/iptal
   ========================================================================== */
(function () {
  'use strict';
  var RP = window.RP;
  var esc = RP.esc, money = RP.money, saat = RP.saat;

  var FILTRE = [
    ['all', 'Tümü'], ['open', 'Açık'], ['waiting', 'Bekleyen'], ['active', 'Yolda'],
    ['delivered', 'Teslim'], ['unpaid', 'Ödenmemiş'], ['closed', 'Kapalı'],
  ];
  var filtre = 'open';   // varsayılan: Açık
  var filtreAcik = false;
  function etiketBul(k) {
    for (var i = 0; i < FILTRE.length; i++) if (FILTRE[i][0] === k) return FILTRE[i][1];
    return k;
  }

  function zamanKisa(ts) {
    if (!ts) return '—';
    var d = new Date(Number(ts) * 1000);
    var i = function (n) { return (n < 10 ? '0' : '') + n; };
    return i(d.getDate()) + '.' + i(d.getMonth() + 1) + '.' + String(d.getFullYear()).slice(2) +
      '  ' + i(d.getHours()) + ':' + i(d.getMinutes());
  }

  function gecenSure(p) {
    var bas = p.delivered_at || p.cancelled_at || p.created_at;
    if (!bas) return '—';
    var dk = Math.max(0, Math.floor((Date.now() / 1000 - Number(bas)) / 60));
    if (dk < 60) return dk + ' dk';
    var sa = Math.floor(dk / 60);
    if (sa < 24) return sa + ' sa ' + (dk % 60) + ' dk';
    return Math.floor(sa / 24) + ' g ' + (sa % 24) + ' sa';
  }

  function durumRozet(p) {
    if (p.cancelled_at) return '<span class="p-badge r">İptal</span>';
    if (p.delivered_at) return '<span class="p-badge g">Teslim</span>';
    if (p.courier_name) return '<span class="p-badge b">Yolda</span>';
    return '<span class="p-badge a">Havuzda</span>';
  }
  RP.durumRozet = durumRozet;

  /* ---------------- kurye iptal bildirimleri ---------------- */
  function iptalBildirimleri() {
    return RP.istek('GET', '/api/restoran/iptaller').then(function (d) {
      var items = d.items || [];
      if (!items.length) return '';
      return '<div class="card" style="padding:12px;border-color:#8a7433;background:#2b2718;margin-bottom:10px">' +
        '<b style="color:#f4dfa2">⚠ Kurye siparişi iptal etti</b>' +
        items.map(function (it) {
          return '<div class="rs-rip"><div class="m"><b>#' + esc(it.req_no || it.batch || '') + '</b>' +
            ' <span class="kucuk">' + esc(it.by_name || 'Kurye') + ' · ' + esc(it.reason || '') + '</span>' +
            '<small>Hakediş: ' + money(it.fee || 0) + ' · ' + saat(it.at) + '</small></div>' +
            '<button class="p-btn pri" data-rip="' + it.id + '">Tamam</button></div>';
        }).join('') + '</div>';
    });
  }

  /* ---------------- detay (ortak sipariş kartı) ---------------- */
  function detay(p) {
    RP.modal('<div id="rs-sk"></div>');
    var kok = RP.$('rs-sk');
    kok.innerHTML = SK.html(p, 'restoran');
    SK.baglan(kok, p, 'restoran', {
      iptal: function (x) { iptalFormu(x); },
      cikis: function () { RP.modalKapat(); },
      notDuzenle: function (x, kutu) {
        if (kutu !== 'restoran') return;
        RP.modal('<h2>Restoran notu</h2>' +
          '<div class="fld"><label>Not</label><input class="p-in" id="rs-not" maxlength="200" value="' + RP.esc(x.note || '') + '"></div>' +
          '<div class="acts"><button class="p-btn" id="rs-not-ok">Kaydet</button>' +
          '<button class="p-btn" id="rs-not-no">Vazgeç</button></div>');
        RP.$('rs-not-no').onclick = function () { RP.modalKapat(); };
        RP.$('rs-not-ok').onclick = function () {
          RP.istek('POST', '/api/restoran/paket-not', { id: x.id, note: RP.$('rs-not').value || '' })
            .then(function () { RP.modalKapat(); RP.toast('Not kaydedildi'); RP.yukle(); })
            .catch(function (e) { RP.toast(e.message || 'Not kaydedilemedi', 'hata'); });
        };
      },
    });
  }

  /* ---------------- iptal (gerekçe + hakediş önizleme) ---------------- */
  function iptalFormu(p) {
    var sebepler = RP.ayar.reasons || [];
    var html = '<h2>Siparişi iptal et</h2>' +
      '<p class="note"># ' + esc(p.batch) + '-' + esc(p.number) + ' iptal edilecek. Kurye hakedişi kuralı uygulanır.</p>' +
      '<div class="fld"><label>Gerekçe</label><select class="p-in" id="rs-sebep">' +
      sebepler.map(function (s) { return '<option>' + esc(s) + '</option>'; }).join('') +
      '</select></div>' +
      '<p class="note" id="rs-oniz">hakediş hesaplanıyor…</p>' +
      '<div class="acts"><button class="p-btn dng" id="rs-iptal-ok">İptal et</button>' +
      '<button class="p-btn" id="rs-iptal-no">Vazgeç</button></div>';
    RP.modal(html);
    RP.$('rs-iptal-no').onclick = RP.modalKapat;
    RP.istek('GET', '/api/restoran/iptal-onizleme?paket=' + encodeURIComponent(p.id)).then(function (d) {
      var el = RP.$('rs-oniz');
      if (!el) return;
      el.textContent = 'Kurye hakedişi: ' + money(d.fee || 0) + ' · ' + (d.reason || '') +
        (d.courier_name ? ' · Kurye: ' + d.courier_name : '');
    }).catch(function () {});
    RP.$('rs-iptal-ok').onclick = function () {
      var sebep = RP.$('rs-sebep').value;
      RP.$('rs-iptal-ok').disabled = true;
      RP.istek('POST', '/api/paket/' + encodeURIComponent(p.id) + '/iptal', { reason: sebep }).then(function () {
        RP.modalKapat();
        RP.toast('Sipariş iptal edildi');
        RP.gorunumler.paketler(RP.$('rs-govde'), 'Bugün ve geçmiş paketler');
      }).catch(function (e) {
        RP.$('rs-iptal-ok').disabled = false;
        RP.toast(e.message || 'İptal edilemedi', 'hata');
      });
    };
  }

  /* ---------------- ekran ---------------- */
  RP.gorunumler.paketler = function (hedef, alt) {
    RP.baslik('Paketlerim', alt);
    hedef.innerHTML =
      '<div id="rs-ripler"></div>' +
      '<div class="rs-fbar">' +
        '<button class="rs-fbtn' + (filtreAcik ? ' on' : '') + '" id="rs-fbtn">⚙ Filtre ' +
          (filtreAcik ? '▴' : '▾') + (filtre !== 'open' ? ' · ' + etiketBul(filtre) : '') + '</button>' +
        '<span style="flex:1"></span>' +
        '<button class="rs-fbtn" id="rs-yenile">↻ Yenile</button>' +
      '</div>' +
      (filtreAcik ? '<div class="rs-fpanel">' + FILTRE.map(function (f) {
        return '<button data-f="' + f[0] + '" class="' + (filtre === f[0] ? 'on' : '') + '">' + f[1] + '</button>';
      }).join('') + '</div>' : '') +
      '<div id="rs-liste"><div class="empty">Yükleniyor…</div></div>';

    iptalBildirimleri().then(function (h) {
      var kap = RP.$('rs-ripler');
      if (kap) kap.innerHTML = h || '';
      Array.prototype.forEach.call(document.querySelectorAll('[data-rip]'), function (b) {
        b.onclick = function () {
          RP.istek('POST', '/api/restoran/iptal-tamam', { id: Number(b.getAttribute('data-rip')) })
            .then(function () { RP.toast('Bildirim kapatıldı'); RP.gorunumler.paketler(hedef, alt); })
            .catch(function (e) { RP.toast(e.message, 'hata'); });
        };
      });
    }).catch(function () {});

    var fb = RP.$('rs-fbtn');
    if (fb) fb.onclick = function () { filtreAcik = !filtreAcik; RP.gorunumler.paketler(hedef, alt); };
    Array.prototype.forEach.call(hedef.querySelectorAll('[data-f]'), function (b) {
      b.onclick = function () { filtre = b.getAttribute('data-f'); filtreAcik = false; RP.gorunumler.paketler(hedef, alt); };
    });
    RP.$('rs-yenile').onclick = function () { RP.gorunumler.paketler(hedef, alt); };

    RP.istek('GET', '/api/restoran/paketlerim?filter=' + encodeURIComponent(filtre)).then(function (d) {
      var items = d.items || [];
      RP._paketler = items;
      if (!items.length) { RP.$('rs-liste').innerHTML = '<div class="empty">Kayıt yok</div>'; return; }
      var mobil = (window.matchMedia && window.matchMedia('(max-width:900px)').matches);
      if (mobil) {
        RP.$('rs-liste').innerHTML = '<div class="rs-pk-list">' + items.map(function (p, i) {
          return '<button class="rs-pk" data-p="' + i + '">' +
            '<div class="rs-pk-hd"><b>#' + esc(p.batch) + '-' + esc(p.number) + '</b>' + durumRozet(p) + '</div>' +
            '<div class="rs-pk-md">' +
              '<span>📍 ' + esc(p.region || '—') + '</span>' +
              '<span>' + (p.courier_name ? '🛵 ' + esc(p.courier_name) : '🕒 Kurye bekliyor') + '</span>' +
            '</div>' +
            '<div class="rs-pk-ft">' +
              '<span>' + esc(zamanKisa(p.created_at)) + '</span>' +
              '<span>' + esc(gecenSure(p)) + '</span>' +
              (p.fee_tl != null ? '<b>' + money(p.fee_tl) + '</b>' : '') +
            '</div></button>';
        }).join('') + '</div>' +
        '<p class="note rs-ipucu">Karta dokun → sipariş kartı (detay + iptal).</p>';
        Array.prototype.forEach.call(document.querySelectorAll('[data-p]'), function (b) {
          b.onclick = function () { detay(items[Number(b.getAttribute('data-p'))]); };
        });
        return;
      }
      RP.$('rs-liste').innerHTML =
        '<div class="rs-tablo-wrap"><table class="rs-tablo5"><thead><tr>' +
        '<th>Zaman</th><th>Talep no</th><th>Bölge</th><th>Durum</th><th class="num">Geçen süre</th>' +
        '</tr></thead><tbody>' +
        items.map(function (p, i) {
          return '<tr data-p="' + i + '">' +
            '<td class="zaman">' + esc(zamanKisa(p.created_at)) + '</td>' +
            '<td class="talep"><b>#' + esc(p.batch) + '-' + esc(p.number) + '</b></td>' +
            '<td class="bolge">' + esc(p.region || '—') + '</td>' +
            '<td>' + durumRozet(p) + '</td>' +
            '<td class="num sure">' + esc(gecenSure(p)) + '</td>' +
            '</tr>';
        }).join('') +
        '</tbody></table></div>' +
        '<p class="note rs-ipucu">Satıra tıkla → sipariş kartı (detay + iptal).</p>';
      Array.prototype.forEach.call(document.querySelectorAll('[data-p]'), function (tr) {
        tr.onclick = function () { detay(items[Number(tr.getAttribute('data-p'))]); };
      });
    }).catch(function (e) {
      RP.$('rs-liste').innerHTML = '<div class="empty">Alınamadı: ' + esc(e.message) + '</div>';
    });
  };
})();