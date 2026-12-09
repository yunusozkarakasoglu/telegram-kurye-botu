/* ==========================================================================
   siparis-kart.js — SİPARİŞ KARTI (tek yapı, rol bazlı alanlar)
   Roller: 'restoran' | 'kurye' | 'yonetici'
   - restoran : Restoran satırı YOK · Kurye satırı var · "Restoran notu" düzenlenebilir
   - kurye    : Kurye satırı YOK · Restoran satırı var · MESAFE kutusuna tıklayıp km girer/düzenler
   - yonetici : tüm satırlar + "Yönetici notu" (yalnız burada görünür, düzenlenebilir)
   Kullanım: el.innerHTML = SK.html(paket, rol);  sonra SK.baglan(el, paket, rol, eylemler)
   ========================================================================== */
(function () {
  'use strict';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function para(v) {
    if (v == null) return '—';
    return Number(v).toLocaleString('tr-TR', { maximumFractionDigits: 0 }) + ' ₺';
  }
  function zaman(ts) {
    if (!ts) return '—';
    var d = new Date(Number(ts) * 1000);
    var i = function (n) { return (n < 10 ? '0' : '') + n; };
    return i(d.getDate()) + '/' + i(d.getMonth() + 1) + ' ' + i(d.getHours()) + ':' + i(d.getMinutes());
  }
  function tel(s) { return s ? String(s).replace(/\s/g, '') : ''; }
  function harita(p) {
    if (p.restaurant_lat != null && p.restaurant_lng != null) {
      return 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(p.restaurant_lat + ',' + p.restaurant_lng);
    }
    if (p.restaurant_map_url) return p.restaurant_map_url;
    return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent([p.restaurant, p.region].filter(Boolean).join(' '));
  }

  var SK = window.SK = {};

  /** @param {object} p paket DTO  @param {string} rol restoran|kurye|yonetici */
  SK.html = function (p, rol) {
    var restSatir = rol !== 'restoran';
    var kuryeSatir = rol !== 'kurye';
    var yonetici = rol === 'yonetici';
    var duzenlenebilir = {
      restoran: rol === 'restoran',
      kurye: rol === 'kurye' || yonetici,
      yonetici: yonetici,
    };
    var kapali = !!p.cancelled_at || !!p.delivered_at;
    var km = p.distance_km;

    function satir(etiket, deger, ek) {
      return '<div class="sk-satir"><span>' + esc(etiket) + '</span><b>' + (ek || esc(deger == null || deger === '' ? '—' : deger)) + '</b></div>';
    }
    function notKutu(baslik, metin, anahtar, onayli) {
      if (anahtar === 'yonetici' && !yonetici) return '';
      return '<div class="sk-not"><span>' + esc(baslik) + '</span>' +
        '<div class="kutu"><i>' + esc(metin || '—') + '</i>' +
        (onayli ? '<button class="mini" data-sk="not-anahtar" data-kutu="' + anahtar + '">Düzenle</button>' : '') +
        '</div></div>';
    }

    return '<div class="sk" data-rol="' + esc(rol) + '">' +
      '<div class="sk-ust">SİPARİŞ KARTI</div>' +
      '<div class="sk-hd"><h3>' + esc(p.restaurant || '—') + '</h3><em class="pill">' + esc(p.status || '') + '</em></div>' +

      '<div class="sk-tilelar">' +
        '<div class="t bolge"><span>BÖLGE</span><b>' + esc(p.region || '—') + '</b></div>' +
        '<div class="t odeme"><span>ÖDEME</span><b>' + esc(p.payment || '—') +
          (String(p.odeme_bicimi || '') === 'kredi' ? ' <em class="sk-kredi">ÖN ÖDEMELİ</em>' : '') + '</b></div>' +
      '</div>' +

      '<div class="sk-kutu">' +
        satir('Sipariş no', p.label || ('Talep #' + p.batch + '-' + p.number)) +
        satir('Yetkili', p.restaurant_contact) +
        satir('Oluşturma', null, esc(zaman(p.created_at))) +
        satir('Kabul', null, esc(zaman(p.accepted_at))) +
        satir('Alım', null, esc(zaman(p.picked_up_at))) +
        satir('Teslim', null, esc(zaman(p.delivered_at))) +
        satir('İptal', null, esc(kapali && p.cancelled_at ? zaman(p.cancelled_at) : '—')) +
        (restSatir ? '<div class="sk-satir satirli"><span>Restoran <b>' + esc(p.restaurant || '—') + '</b></span>' +
          '<b><a class="sk-pill" target="_blank" rel="noopener" href="' + esc(harita(p)) + '">📍 Konum</a>' +
          (p.restaurant_phone ? ' <a class="sk-pill ara" href="tel:' + esc(tel(p.restaurant_phone)) + '">📞 Ara</a>' : '') + '</b></div>' : '') +
        (kuryeSatir && p.courier_name ? '<div class="sk-satir satirli"><span>Kurye <b>' + esc(p.courier_name) + '</b></span>' +
          '<b>' + (p.courier_phone ? '<a class="sk-pill ara" href="tel:' + esc(tel(p.courier_phone)) + '">📞 Ara</a>' : '') + '</b></div>' : '') +
      '</div>' +

      '<div class="sk-notlar">' +
        '<div class="sk-notlar-hd">NOT ALANI</div>' +
        notKutu('Restoran notu', p.note, 'restoran', duzenlenebilir.restoran) +
        notKutu('Kurye notu', p.courier_note, 'kurye', duzenlenebilir.kurye) +
        notKutu('Yönetici notu', p.admin_note, 'yonetici', duzenlenebilir.yonetici) +
      '</div>' +

      '<div class="sk-kpi">' +
        '<button class="kpi" data-sk="km" ' + (rol === 'kurye' && !kapali ? '' : 'disabled') + '>' +
          '<span>MESAFE' + (rol === 'kurye' && !kapali ? ' <i>✎</i>' : '') + '</span>' +
          '<b>' + (km == null ? '—' : esc(km) + ' km') + '</b></button>' +
        '<div class="kpi"><span>ÜCRET</span><b>' + para(p.fee_tl) + '</b></div>' +
        '<div class="kpi"><span>HAKEDİŞ</span><b>' + para(p.fee_tl) + '</b></div>' +
      '</div>' +

      '<div class="sk-aksiyon">' +
        (rol === 'kurye' && !kapali && p.picked_up_at && !p.delivered_at
          ? '<button class="teslim" data-sk="teslim">✅ Teslim ettim</button>' : '') +
        (rol === 'restoran' || kapali ? '' : '<button class="aktar" data-sk="aktar">🔁 Aktar</button>') +
        (kapali ? '' : '<button class="iptal" data-sk="iptal">İptal et</button>') +
        '<button class="cikis" data-sk="cikis">Çıkış</button>' +
      '</div>' +
    '</div>';
  };

  /** Olayları bağla. eylemler: {km, aktar, iptal, cikis, notDuzenle(kutu)} */
  SK.baglan = function (kok, p, rol, eylemler) {
    eylemler = eylemler || {};
    Array.prototype.forEach.call(kok.querySelectorAll('[data-sk]'), function (b) {
      b.onclick = function (ev) {
        ev.stopPropagation();
        var a = b.getAttribute('data-sk');
        if (a === 'km' && eylemler.km && !b.disabled) return eylemler.km(p);
        if (a === 'teslim' && eylemler.teslim) return eylemler.teslim(p);
        if (a === 'aktar' && eylemler.aktar) return eylemler.aktar(p);
        if (a === 'iptal' && eylemler.iptal) return eylemler.iptal(p);
        if (a === 'cikis' && eylemler.cikis) return eylemler.cikis(p);
        if (a === 'not-anahtar' && eylemler.notDuzenle) return eylemler.notDuzenle(p, b.getAttribute('data-kutu'));
      };
    });
  };

  /** Ortak CSS (panel/kurye sayfaları bir kez ekler) */
  SK.css = '.sk{display:flex;flex-direction:column;gap:9px}' +
    '.sk-ust{font-size:10.5px;letter-spacing:1.3px;color:#7d8b85}' +
    '.sk-hd{display:flex;align-items:center;gap:8px}.sk-hd h3{margin:0;font-size:17px;font-weight:700;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.sk-hd .pill{font-size:11px;border:1px solid #2bb673;color:#7ee2b0;border-radius:20px;padding:3px 10px;font-style:normal;background:rgba(43,182,115,.12)}' +
    '.sk-tilelar{display:grid;grid-template-columns:1fr 1fr;gap:8px}' +
    '.sk-tilelar .t{border-radius:10px;padding:7px 10px;display:flex;flex-direction:column;gap:1px}' +
    '.sk-tilelar .t span{font-size:9.5px;letter-spacing:1px;opacity:.8}' +
    '.sk-tilelar .t b{font-size:14.5px}' +
    '.sk-tilelar .bolge{background:#1f7a4d;color:#eafff4}.sk-tilelar .odeme{background:#8a6a2a;color:#fff6e2}' +
    '.sk-kutu{background:#131a1d;border:1px solid #26313a;border-radius:10px;padding:5px 11px}' +
    '.sk-satir{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:4px 0;font-size:12.5px}' +
    '.sk-satir>span{color:#7d8b85}.sk-satir>b{font-weight:600;text-align:right;display:flex;gap:6px;align-items:center;justify-content:flex-end;flex-wrap:wrap}' +
    '.sk-satir.satirli>span{color:#cfe3f5}.sk-satir.satirli>span b{color:#fff}' +
    '.sk-pill{display:inline-flex;align-items:center;gap:4px;height:26px;padding:0 10px;border-radius:14px;background:#1e2a22;border:1px solid #3d5a46;color:#dcefe0;font-size:11.5px;text-decoration:none}' +
    '.sk-pill.ara{background:#e9c15a;border-color:#e9c15a;color:#1a1405}' +
    '.sk-notlar{display:flex;flex-direction:column;gap:6px}' +
    '.sk-notlar-hd{font-size:10px;letter-spacing:1.2px;color:#7d8b85}' +
    '.sk-not{display:flex;flex-direction:column;gap:3px}' +
    '.sk-not>span{font-size:11.5px;color:#9aa5a0}' +
    '.sk-not .kutu{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:32px;border:1px dashed #2f3a36;border-radius:8px;padding:5px 9px}' +
    '.sk-not .kutu i{font-style:normal;font-size:12.5px;color:#cfe3f5;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.sk-not .mini{height:26px;min-height:26px;padding:0 9px;border-radius:7px;background:#1e2a22;border:1px solid #3d5a46;color:#dcefe0;font-size:11px}' +
    '.sk-kpi{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}' +
    '.sk-kpi .kpi{background:#16202a;border:1px solid #26333d;border-radius:10px;padding:7px 9px;display:flex;flex-direction:column;gap:2px;text-align:left;color:#cfe3f5}' +
    '.sk-kpi .kpi span{font-size:9.5px;letter-spacing:.8px;color:#7d8b85}.sk-kpi .kpi span i{font-style:normal;color:#8fc79a}' +
    '.sk-kpi .kpi b{font-size:14px;color:#fff}' +
    '.sk-aksiyon{display:flex;flex-direction:column;gap:7px}' +
    '.sk-aksiyon button{height:40px;border-radius:9px;font-size:13.5px;border:1px solid #26333d;background:#16202a;color:#cfe3f5}' +
    '.sk-aksiyon .iptal{color:#e08a8a;border-color:#4a2f2f}' +
    '.sk-aksiyon .cikis{background:#e8837f;border-color:#e8837f;color:#2a0d0c;font-weight:700}';
    '.sk-kredi{font-style:normal;font-size:9.5px;border:1px solid #3d6b46;background:#1c2f22;color:#a9dcb6;border-radius:6px;padding:1px 5px;margin-left:6px;vertical-align:1px}'
})();
