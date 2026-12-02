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
  var filtre = 'all';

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

  /* ---------------- detay ---------------- */
  function detay(p) {
    var satir = function (l, v) {
      return '<div class="rs-det"><span>' + esc(l) + '</span><b>' + v + '</b></div>';
    };
    var kapali = !!p.cancelled_at || !!p.delivered_at;
    var icerik =
      '<h2>#' + esc(p.batch) + '-' + esc(p.number) + ' · ' + esc(p.restaurant || '') + '</h2>' +
      '<div class="rs-detay">' +
      satir('Durum', durumRozet(p)) +
      satir('Kurye', esc(p.courier_name || '—')) +
      satir('Bölge', esc(p.region || '—')) +
      satir('Ödeme', esc(p.payment || '—')) +
      satir('Mesafe', p.distance_km == null ? '—' : esc(p.distance_km) + ' km') +
      satir('Ücret', p.fee_tl == null ? '—' : money(p.fee_tl)) +
      satir('Oluşturma', saat(p.created_at)) +
      satir('Kabul', saat(p.accepted_at)) +
      satir('Alım', saat(p.picked_up_at)) +
      satir('Teslim', saat(p.delivered_at)) +
      satir('İptal', saat(p.cancelled_at)) +
      (p.cancelled_at ? satir('İptal eden', esc((p.cancelled_by_name || '—') + (p.cancelled_by_role ? ' (' + p.cancelled_by_role + ')' : ''))) : '') +
      satir('Restoran notu', esc(p.note || '—')) +
      satir('Kurye notu', esc(p.courier_note || '—')) +
      '</div>' +
      '<div class="acts" style="margin-top:12px">' +
      (!kapali ? '<button class="p-btn dng" id="rs-iptal">Siparişi iptal et</button>' : '') +
      '<button class="p-btn" id="rs-kapat">Kapat</button></div>';
    RP.modal(icerik);
    RP.$('rs-kapat').onclick = RP.modalKapat;
    var ip = RP.$('rs-iptal');
    if (ip) ip.onclick = function () { iptalFormu(p); };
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
      '<div class="p-tabs">' + FILTRE.map(function (f) {
        return '<button data-f="' + f[0] + '" class="' + (filtre === f[0] ? 'on' : '') + '">' + f[1] + '</button>';
      }).join('') + '<span style="flex:1"></span><button class="p-btn" id="rs-yenile">↻ Yenile</button></div>' +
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

    Array.prototype.forEach.call(hedef.querySelectorAll('[data-f]'), function (b) {
      b.onclick = function () { filtre = b.getAttribute('data-f'); RP.gorunumler.paketler(hedef, alt); };
    });
    RP.$('rs-yenile').onclick = function () { RP.gorunumler.paketler(hedef, alt); };

    RP.istek('GET', '/api/restoran/paketlerim?filter=' + encodeURIComponent(filtre)).then(function (d) {
      var items = d.items || [];
      RP._paketler = items;
      if (!items.length) { RP.$('rs-liste').innerHTML = '<div class="empty">Kayıt yok</div>'; return; }
      RP.$('rs-liste').innerHTML =
        '<div class="tw"><table class="p-tbl rs-tablo"><thead><tr>' +
        '<th>Talep</th><th>Durum</th><th>Kurye</th><th>Bölge</th><th>Ödeme</th>' +
        '<th class="num">Km</th><th class="num">Ücret</th><th>Oluşturma</th><th>Teslim</th></tr></thead><tbody>' +
        items.map(function (p, i) {
          return '<tr data-p="' + i + '" style="cursor:pointer"><td><b>#' + esc(p.batch) + '-' + esc(p.number) + '</b></td>' +
            '<td>' + durumRozet(p) + '</td>' +
            '<td>' + esc(p.courier_name || '—') + '</td>' +
            '<td>' + esc(p.region || '—') + '</td>' +
            '<td>' + esc(p.payment || '—') + '</td>' +
            '<td class="num">' + (p.distance_km == null ? '—' : esc(p.distance_km)) + '</td>' +
            '<td class="num">' + (p.fee_tl == null ? '—' : money(p.fee_tl)) + '</td>' +
            '<td class="kucuk">' + saat(p.created_at) + '</td>' +
            '<td class="kucuk">' + saat(p.delivered_at) + '</td></tr>';
        }).join('') + '</tbody></table></div>' +
        '<p class="note">Satıra tıkla → paket kartı (detay + iptal).</p>';
      Array.prototype.forEach.call(document.querySelectorAll('[data-p]'), function (tr) {
        tr.onclick = function () { detay(items[Number(tr.getAttribute('data-p'))]); };
      });
    }).catch(function (e) {
      RP.$('rs-liste').innerHTML = '<div class="empty">Alınamadı: ' + esc(e.message) + '</div>';
    });
  };
})();