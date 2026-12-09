/* ==========================================================================
   restoran-rapor.js — Rapor: Paket | Ödeme sekmeleri, aralık, kurye dökümü, toplu ödeme
   Uçlar: /restoran/rapor, /restoran/odemeler, /restoran/odemeler/kurye, /restoran/odeme
   ========================================================================== */
(function () {
  'use strict';
  var RP = window.RP;
  var esc = RP.esc, money = RP.money, saat = RP.saat;

  var sekme = 'paket';                 // paket | odeme
  var aralik = 'today';   // range parametresi (qs) — FILTRE.zaman'dan türetilir
  var ozelFrom = '', ozelTo = '';
  var acikKurye = 0;                   // ödeme dökümü açık olan kurye

  /* Filtre durumu (09.12 kararı): tek "Filtrele" düğmesi + sheet
     Zaman: tümü|bugun|hafta|ozel (varsayılan bugun) · Ödeme: tumu|odendi|odenmedi (varsayılan odenmedi) · Grupla: kurye */
  var FILTRE = { zaman: 'bugun', odeme: 'odenmedi', grupla: 'kurye' };
  var ARALIK_ETIKET = { tumu: 'Tümü', bugun: 'Bugün', hafta: 'Bu hafta', ay: 'Bu ay', ozel: 'Özel aralık' };
  var ODEME_ETIKET = { tumu: 'Tümü', odendi: 'Ödendi', odenmedi: 'Ödenmedi' };

  function qs() {
    aralik = FILTRE.zaman === 'bugun' ? 'today' : FILTRE.zaman === 'hafta' ? 'week'
      : FILTRE.zaman === 'ay' ? 'month' : FILTRE.zaman === 'ozel' ? 'custom' : 'all';
    var q = '?range=' + encodeURIComponent(aralik);
    if (FILTRE.zaman === 'ozel') {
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
      '<button id="rs-filtre" class="p-btn pri" title="Filtre">⚙︎ Filtre · ' +
        esc(ARALIK_ETIKET[FILTRE.zaman] || 'Bugün') + ' ▾</button></div>' +
      '<div id="rs-filtre-panel" hidden style="background:var(--card);border:1px solid var(--line2);' +
        'border-radius:12px;padding:10px;margin:0 0 10px">' + filtrePanel() + '</div>' +
      (sekme === 'odeme'
        ? '<div style="margin:0 0 8px"><input id="rs-ara" placeholder="Paket no veya bölge ara…" ' +
          'style="height:36px;width:100%"></div>'
        : '');
  }

  /** Satır içi filtre paneli (hedef tasarım) */
  function filtrePanel() {
    var Z = [['bugun', 'Bugün'], ['hafta', 'Bu hafta'], ['ay', 'Bu ay'], ['tumu', 'Tümü']];
    return '<div style="display:flex;flex-wrap:wrap;gap:10px;align-items:flex-start">' +
      '<div style="min-width:150px">' +
        '<div class="note" style="margin-bottom:4px">Grupla:</div>' +
        '<label style="display:flex;gap:6px;align-items:center;font-size:12px">' +
          'Kuryeye göre <input type="checkbox" id="rs-grupla" checked style="width:auto;height:auto"></label>' +
      '</div>' +
      '<div>' +
        '<div class="note" style="margin-bottom:4px">Zaman:</div>' +
        '<div class="filters" style="gap:6px">' + Z.map(function (z) {
          return '<button class="p-btn' + (FILTRE.zaman === z[0] ? ' pri' : '') + '" data-z="' + z[0] + '">' + z[1] + '</button>';
        }).join('') + '</div>' +
      '</div>' +
      '<div>' +
        '<div class="note" style="margin-bottom:4px">Aralık:</div>' +
        '<div class="filters" style="gap:6px;align-items:center">' +
          '<input type="date" id="rs-from" value="' + esc(ozelFrom) + '" style="height:34px;width:135px">' +
          '<span class="note">—</span>' +
          '<input type="date" id="rs-to" value="' + esc(ozelTo) + '" style="height:34px;width:135px">' +
        '</div>' +
      '</div>' +
      '<div style="margin-left:auto;display:flex;gap:6px;align-self:flex-end">' +
        '<button class="p-btn" id="rs-f-temizle">Temizle</button>' +
        '<button class="p-btn pri" id="rs-f-uygula">Uygula</button>' +
      '</div></div>';
  }

  function filtrePanelBagla(hedef, alt) {
    var sec = function (z) { FILTRE.zaman = z; ozelFrom = ''; ozelTo = ''; RP.gorunumler.rapor(hedef, alt); };
    Array.prototype.forEach.call(RP.$('rs-govde').querySelectorAll('[data-z]'), function (b) {
      b.onclick = function () { sec(b.getAttribute('data-z')); };
    });
    var temiz = RP.$('rs-f-temizle');
    if (temiz) temiz.onclick = function () { FILTRE.zaman = 'bugun'; FILTRE.odeme = 'odenmedi'; ozelFrom = ''; ozelTo = ''; RP.gorunumler.rapor(hedef, alt); };
    var uy = RP.$('rs-f-uygula');
    if (uy) uy.onclick = function () {
      ozelFrom = (RP.$('rs-from') || {}).value || '';
      ozelTo = (RP.$('rs-to') || {}).value || '';
      if ((ozelFrom || ozelTo) && !ozelFrom) { RP.toast('Başlangıç tarihi seçin', 'hata'); return; }
      FILTRE.zaman = (ozelFrom || ozelTo) ? 'ozel' : FILTRE.zaman;
      RP.gorunumler.rapor(hedef, alt);
    };
  }

  /** Filtre sheet: zaman + ödeme + grupla (grupla sabit: kuryeye göre) */
  function filtreSheet(hedef, alt) {
    var Z = [['tumu', 'Tümü'], ['bugun', 'Bugün'], ['hafta', 'Bu hafta'], ['ozel', 'Özel aralık 📅']];
    var O = [['tumu', 'Tümü'], ['odendi', 'Ödendi'], ['odenmedi', 'Ödenmedi']];
    function cipler(liste, secili, alan) {
      return liste.map(function (x) {
        return '<button class="p-btn' + (secili === x[0] ? ' pri' : '') + '" data-f="' + alan + '" data-v="' + x[0] + '">' + x[1] + '</button>';
      }).join(' ');
    }
    RP.modal('<h2>Filtrele</h2>' +
      '<div class="f"><label class="note">Zaman</label><div class="filters">' + cipler(Z, FILTRE.zaman, 'zaman') + '</div>' +
        '<div id="rs-ozel"' + (FILTRE.zaman === 'ozel' ? '' : ' hidden') + ' class="filters" style="margin-top:6px">' +
          '<input type="date" id="rs-from" value="' + esc(ozelFrom) + '"><span class="note">—</span>' +
          '<input type="date" id="rs-to" value="' + esc(ozelTo) + '">' +
        '</div></div>' +
      '<div class="f"><label class="note">Ödeme</label><div class="filters">' + cipler(O, FILTRE.odeme, 'odeme') + '</div></div>' +
      '<div class="f"><label class="note">Grupla</label><div class="filters">' +
        '<button class="p-btn pri">Kuryeye göre</button></div></div>' +
      '<div class="acts"><button class="p-btn pri" id="rs-f-uygula">Uygula</button>' +
        '<button class="p-btn" id="rs-f-kapat">Vazgeç</button></div>');

    Array.prototype.forEach.call(RP.$('rs-modal').querySelectorAll('[data-f]'), function (b) {
      b.onclick = function () {
        FILTRE[b.getAttribute('data-f')] = b.getAttribute('data-v');
        if (b.getAttribute('data-f') === 'zaman') {
          var oz = RP.$('rs-ozel'); if (oz) oz.hidden = FILTRE.zaman !== 'ozel';
        }
        Array.prototype.forEach.call(RP.$('rs-modal').querySelectorAll('[data-f="' + b.getAttribute('data-f') + '"]'), function (x) {
          x.classList.toggle('pri', x === b);
        });
      };
    });
    RP.$('rs-f-kapat').onclick = RP.modalKapat;
    RP.$('rs-f-uygula').onclick = function () {
      ozelFrom = (RP.$('rs-from') || {}).value || '';
      ozelTo = (RP.$('rs-to') || {}).value || '';
      if (FILTRE.zaman === 'ozel' && !ozelFrom) { RP.toast('Başlangıç tarihi seçin', 'hata'); return; }
      RP.modalKapat();
      acikKurye = 0;
      RP.gorunumler.rapor(hedef, alt);
    };
  }

  function bagla(hedef, alt) {
    Array.prototype.forEach.call(hedef.querySelectorAll('[data-s]'), function (b) {
      b.onclick = function () { sekme = b.getAttribute('data-s'); acikKurye = 0; RP.gorunumler.rapor(hedef, alt); };
    });
    var f = RP.$('rs-filtre');
    if (f) f.onclick = function () {
      var p = RP.$('rs-filtre-panel');
      if (p) p.hidden = !p.hidden;
    };
    filtrePanelBagla(hedef, alt);
    var ara = RP.$('rs-ara');
    if (ara) ara.oninput = function () {
      var q = (ara.value || '').toLowerCase().trim();
      Array.prototype.forEach.call(RP.$('rs-govde').querySelectorAll('.rs-kurye, .rs-tablo tbody tr'), function (el) {
        el.hidden = q && (el.textContent || '').toLowerCase().indexOf(q) < 0;
      });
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
    if (FILTRE.odeme === 'odenmedi') kuryeler = kuryeler.filter(function (k) { return (k.kalan_tutar || 0) > 0; });
    if (FILTRE.odeme === 'odendi') kuryeler = kuryeler.filter(function (k) { return (k.odenen_tutar || 0) > 0 && (k.kalan_tutar || 0) === 0; });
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
          '<b>' + esc(k.ad || k.name || k.courier_name || 'Kurye') + '</b>' +
          '<span class="p-badge">' + (k.paket || k.adet || 0) + ' paket</span>' +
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
            '<th>Tarih</th><th>Paket No</th><th>Kurye Adı</th><th>Bölge</th><th class="num">Tutar</th><th>Durum</th></tr></thead><tbody>' +
            items.map(function (p) {
              return '<tr><td class="kucuk">' + saat(p.delivered_at || p.cancelled_at) + '</td>' +
                '<td>#' + esc(p.batch) + '-' + esc(p.number) + '</td>' +
                '<td>' + esc(p.courier_name || d.ad || '—') + '</td>' +
                '<td>' + esc(p.region || '—') + '</td>' +
                '<td class="num">' + money(p.courier_fee) + '</td>' +
                '<td>' + (p.cancelled_at ? '<span class="p-badge r">İptal</span>'
                  : p.payment_received === 1 ? '<span class="p-badge g">Ödendi</span>'
                  : '<span class="p-badge a">Bekliyor</span>') + '</td></tr>';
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