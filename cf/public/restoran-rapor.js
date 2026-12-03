/* ==========================================================================
   restoran-rapor.js — Rapor: Paket | Ödeme sekmeleri, aralık, kurye dökümü, toplu ödeme
   Uçlar: /restoran/rapor, /restoran/odemeler, /restoran/odemeler/kurye, /restoran/odeme
   ========================================================================== */
(function () {
  'use strict';
  var RP = window.RP;
  var esc = RP.esc, money = RP.money, saat = RP.saat;

  var sekme = 'paket';                 // paket | odeme
  var aralik = 'today';
  var ozelFrom = '', ozelTo = '';
  var acikKurye = 0;                   // ödeme dökümü açık olan kurye

  var ARALIKLAR = [['today', 'Bugün'], ['week', 'Bu hafta'], ['month', 'Bu ay'], ['all', 'Tümü'], ['custom', 'Aralık']];

  function qs() {
    var q = '?range=' + encodeURIComponent(aralik);
    if (aralik === 'custom') {
      if (ozelFrom) q += '&from=' + encodeURIComponent(ozelFrom);
      if (ozelTo) q += '&to=' + encodeURIComponent(ozelTo);
    }
    return q;
  }
  function kpi(etiket, deger, alt) {
    return '<div class="kpi"><div class="l">' + esc(etiket) + '</div><div class="v">' + esc(deger) + '</div>' +
      (alt ? '<div class="sm" style="color:#9aa0a6;font-size:11px">' + esc(alt) + '</div>' : '') + '</div>';
  }

  /* ---------------- üst çubuk ---------------- */
  function ustBar() {
    return '<div class="p-tabs">' +
      [['paket', 'Paket'], ['odeme', 'Ödeme']].map(function (t) {
        return '<button data-s="' + t[0] + '" class="' + (sekme === t[0] ? 'on' : '') + '">' + t[1] + '</button>';
      }).join('') +
      '<span style="flex:1"></span>' +
      ARALIKLAR.map(function (a) {
        return '<button data-a="' + a[0] + '" class="' + (aralik === a[0] ? 'on' : '') + '">' + a[1] + '</button>';
      }).join('') + '</div>' +
      (aralik === 'custom'
        ? '<div class="filters" style="margin-bottom:8px"><label class="note">Başlangıç</label>' +
          '<input type="date" id="rs-from" value="' + esc(ozelFrom) + '">' +
          '<label class="note">Bitiş</label><input type="date" id="rs-to" value="' + esc(ozelTo) + '">' +
          '<button class="p-btn pri" id="rs-uygula">Uygula</button></div>'
        : '');
  }

  function bagla(hedef, alt) {
    Array.prototype.forEach.call(hedef.querySelectorAll('[data-s]'), function (b) {
      b.onclick = function () { sekme = b.getAttribute('data-s'); acikKurye = 0; RP.gorunumler.rapor(hedef, alt); };
    });
    Array.prototype.forEach.call(hedef.querySelectorAll('[data-a]'), function (b) {
      b.onclick = function () { aralik = b.getAttribute('data-a'); acikKurye = 0; RP.gorunumler.rapor(hedef, alt); };
    });
    var uy = RP.$('rs-uygula');
    if (uy) uy.onclick = function () {
      ozelFrom = (RP.$('rs-from') || {}).value || '';
      ozelTo = (RP.$('rs-to') || {}).value || '';
      if (!ozelFrom) { RP.toast('Başlangıç tarihi seçin', 'hata'); return; }
      RP.gorunumler.rapor(hedef, alt);
    };
  }

  /* ---------------- paket sekmesi ---------------- */
  function paketCiz(d) {
    var o = d.ozet || {};
    var bolge = d.bolgeler || [];
    var enBuyuk = bolge.reduce(function (m, x) { return Math.max(m, x.adet || 0); }, 1);
    return '<div class="kpis k4">' +
        kpi('Toplam paket', o.paket) + kpi('Teslim', o.teslim) + kpi('İptal', o.iptal) +
        kpi('Toplam km', o.km) +
      '</div><div class="kpis k3" style="margin-top:8px">' +
        kpi('Paket/Km', o.paket_km == null ? '—' : o.paket_km) +
        kpi('Ort. süre', o.paket_sure_sn ? Math.round(o.paket_sure_sn / 60) + ' dk' : '—') +
        kpi('Ciro', money(o.ciro_tl)) +
      '</div>' +
      '<div class="sh-title" style="margin-top:14px"><h3>BÖLGE DAĞILIMI</h3></div>' +
      '<div class="card" style="padding:10px">' +
        (bolge.length ? bolge.map(function (b, i) {
          var yuzde = Math.round(((b.adet || 0) / enBuyuk) * 100);
          return '<div class="brow2"><span class="bname">' + (i + 1) + '. ' + esc(b.ad) + '</span>' +
            '<span class="bbar"><i class="' + (i === 0 ? 'top' : '') + '" style="width:' + yuzde + '%"></i></span>' +
            '<span class="bval">' + (b.adet || 0) + '</span></div>';
        }).join('') : '<p class="note">Veri yok</p>') +
      '</div>';
  }

  /* ---------------- ödeme sekmesi ---------------- */
  function odemeCiz(d) {
    var o = d.ozet || {};
    var kuryeler = (d.kuryeler || []).filter(function (k) { return (k.tutar || 0) > 0 || (k.kalan_tutar || 0) > 0; });
    var h = '<div class="kpis k4">' +
        kpi('Paket', o.paket, (o.iptal_hakedis || 0) + ' iptal hakedişi') +
        kpi('Ödendi', money(o.odenen_tl), (o.odenen_adet || 0) + ' paket') +
        kpi('Ödenmedi', money(o.kalan_tl), (o.odenmeyen_adet || 0) + ' paket') +
        kpi('Toplam', money(o.toplam_tl), (o.toplam_paket || 0) + ' paket') +
      '</div>' +
      '<div class="rs-alt" style="margin:10px 0">' +
        '<button class="p-btn pri" id="rs-toplu">✔ Tümünü ödendi işaretle</button>' +
        '<span class="sp"></span><span class="note">' + esc((d.aralik || {}).etiket || '') + '</span></div>';

    if (!kuryeler.length) return h + '<div class="empty">Bu aralıkta ödeme kaydı yok</div>';
    h += kuryeler.map(function (k) {
      var acik = Number(acikKurye) === Number(k.courier);
      return '<div class="rs-kurye' + (acik ? ' on' : '') + '">' +
        '<div class="rs-kurye-hd" data-k="' + k.courier + '">' +
          '<b>' + esc(k.name || k.courier_name || 'Kurye') + '</b>' +
          '<span class="p-badge">' + (k.adet || 0) + ' paket</span>' +
          '<span class="p-badge">Toplam ' + money(k.tutar) + '</span>' +
          '<span class="p-badge g">Ödenen ' + money(k.odenen_tutar) + '</span>' +
          (k.kalan_tutar ? '<span class="p-badge r">Kalan ' + money(k.kalan_tutar) + '</span>' : '') +
          '<span style="flex:1"></span><span class="kucuk">' + (acik ? '▲' : '▼') + '</span>' +
        '</div>' +
        (acik ? '<div class="rs-kurye-bd" id="rs-kd"><div class="empty">Yükleniyor…</div></div>' : '') +
      '</div>';
    }).join('');

    return h;
  }

  function kuryeDokum(kuryeId) {
    var kap = RP.$('rs-kd');
    if (!kap) return;
    RP.istek('GET', '/api/restoran/odemeler/kurye?courier=' + encodeURIComponent(kuryeId) + '&' + qs().slice(1))
      .then(function (d) {
        var o = d.ozet || {};
        var items = d.items || [];
        kap.innerHTML =
          '<div class="kpis k3" style="margin:8px 0">' +
            kpi('Toplam', money(o.toplam_tl)) + kpi('Ödenen', money(o.odenen_tl)) + kpi('Kalan', money(o.kalan_tl)) +
          '</div>' +
          (o.kalan_tl ? '<button class="p-btn pri" id="rs-kurye-ode">✔ Bu kuryeyi ödendi işaretle</button>' : '') +
          '<div class="tw" style="margin-top:8px"><table class="p-tbl rs-tablo"><thead><tr>' +
            '<th>Talep</th><th>Bölge</th><th class="num">Tutar</th><th>Durum</th><th>Tarih</th></tr></thead><tbody>' +
            items.map(function (p) {
              return '<tr><td>#' + esc(p.batch) + '-' + esc(p.number) + '</td>' +
                '<td>' + esc(p.region || '—') + '</td>' +
                '<td class="num">' + money(p.courier_fee) + '</td>' +
                '<td>' + (p.cancelled_at ? '<span class="p-badge r">İptal</span>'
                  : p.payment_received === 1 ? '<span class="p-badge g">Ödendi</span>'
                  : '<span class="p-badge a">Ödenmedi</span>') + '</td>' +
                '<td class="kucuk">' + saat(p.delivered_at || p.cancelled_at) + '</td></tr>';
            }).join('') + '</tbody></table></div>';
        var b = RP.$('rs-kurye-ode');
        if (b) b.onclick = function () {
          RP.istek('POST', '/api/restoran/odeme', { courier: Number(kuryeId) }).then(function (r) {
            RP.toast((r.count || 0) + ' paket ödendi işaretlendi');
            RP.gorunumler.rapor(RP.$('rs-govde'), 'Paket, km ve ödeme özeti');
          }).catch(function (e) { RP.toast(e.message || 'İşaretlenemedi', 'hata'); });
        };
      }).catch(function (e) {
        kap.innerHTML = '<div class="empty">Alınamadı: ' + esc(e.message) + '</div>';
      });
  }

  /* ---------------- ekran ---------------- */
  RP.gorunumler.rapor = function (hedef, alt) {
    RP.baslik('Rapor', alt);
    hedef.innerHTML = ustBar() + '<div id="rs-rapor"><div class="empty">Yükleniyor…</div></div>';
    bagla(hedef, alt);

    var istek = sekme === 'paket'
      ? RP.istek('GET', '/api/restoran/rapor' + qs()).then(function (d) {
        RP.$('rs-rapor').innerHTML = paketCiz(d);
      })
      : RP.istek('GET', '/api/restoran/odemeler' + qs()).then(function (d) {
        RP.$('rs-rapor').innerHTML = odemeCiz(d);
        Array.prototype.forEach.call(document.querySelectorAll('[data-k]'), function (el) {
          el.onclick = function () {
            var id = Number(el.getAttribute('data-k'));
            acikKurye = Number(acikKurye) === id ? 0 : id;
            RP.gorunumler.rapor(hedef, alt);
          };
        });
        var top = RP.$('rs-toplu');
        if (top) top.onclick = function () {
          RP.onay('Toplu ödeme', 'Bu aralıktaki tüm ödenmemiş paketler "ödendi" işaretlenecek. Onaylıyor musunuz?', 'İşaretle')
            .then(function (evet) {
              if (!evet) return;
              RP.istek('POST', '/api/restoran/odeme', { all: true }).then(function (r) {
                RP.toast((r.count || 0) + ' paket ödendi işaretlendi');
                RP.gorunumler.rapor(hedef, alt);
              }).catch(function (e) { RP.toast(e.message || 'İşaretlenemedi', 'hata'); });
            });
        };
        if (acikKurye) kuryeDokum(acikKurye);
      });

    istek.catch(function (e) {
      RP.$('rs-rapor').innerHTML = '<div class="empty">Alınamadı: ' + esc(e.message) + '</div>';
    });
  };
})();