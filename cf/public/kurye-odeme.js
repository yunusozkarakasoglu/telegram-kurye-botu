/* ==========================================================================
   kurye-odeme.js — Kurye · Geçmiş ve kazanç > ÖDEMELER sekmesi
   Akış: restoran seç → paket seç (tek/çoklu) → tutarı gör → "Ödeme aldım"
   Kredi (sistem ödemeli) restoranlar: yalnız görüntülenir, yönetici öder.
   ========================================================================== */
(function () {
  'use strict';
  var KY = window.KY;
  var esc = KY.esc, money = KY.money, $ = KY.$;
  var secili = {};          // paket id → true
  var acikRest = 0;         // seçili restoran

  function tarih(ts) {
    if (!ts) return '—';
    var d = new Date(Number(ts) * 1000);
    return d.toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit' }) + ' ' +
      d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  }

  function ciz(kok) {
    kok.innerHTML = '<div class="empty">Yükleniyor…</div>';
    KY.istek('GET', '/api/kurye/tahsilat').then(function (d) {
      var rest = d.restoranlar || [];
      var sistem = d.sistem || {};
      var toplamSecili = 0, adetSecili = 0;
      if (acikRest) {
        var rr = rest.filter(function (x) { return x.id === acikRest; })[0];
        (rr ? rr.paketler : []).forEach(function (p) {
          if (secili[p.id]) { toplamSecili += Number(p.tutar || 0); adetSecili++; }
        });
      }
      var rSec = rest.filter(function (x) { return x.id === acikRest; })[0];

      kok.innerHTML =
        '<div class="card" style="padding:12px;margin-bottom:10px">' +
          '<div style="font-size:11px;color:var(--t2);letter-spacing:.4px">SİSTEMDEN ALACAK (kredi)</div>' +
          '<div style="font-size:21px;font-weight:600;margin:2px 0 4px">' + money(sistem.tutar || 0) + '</div>' +
          '<div class="note" style="margin:0">' + (sistem.paket || 0) + ' paket · <b>yönetici öder</b> (sahada tahsil edilmez)</div>' +
        '</div>' +
        '<div class="mini" style="margin:14px 2px 8px;color:var(--t2)">RESTORANLARDAN ALACAK (elden)</div>' +
        (rest.length ? rest.map(function (r) {
          var acik = r.id === acikRest;
          return '<div class="kyd-card' + (acik ? ' acik' : '') + '">' +
            '<button class="kyd-hd" data-rest="' + r.id + '">' +
              '<span class="kyd-ad">' + esc(r.name) + '</span>' +
              '<span class="kyd-tut">' + money(r.tutar) + '</span>' +
              '<span class="kyd-adet">' + r.adet + ' paket</span>' +
              '<span class="kyd-ok">' + (acik ? '▴' : '▾') + '</span>' +
            '</button>' +
            (acik ? '<div class="kyd-govde">' +
              r.paketler.map(function (p) {
                var sec = !!secili[p.id];
                return '<label class="kyd-paket' + (sec ? ' sec' : '') + '">' +
                  '<input type="checkbox" data-paket="' + p.id + '"' + (sec ? ' checked' : '') + '>' +
                  '<span class="kyd-p-l"><b>#' + esc(p.label) + '</b>' +
                    '<small>' + tarih(p.at) + (p.tur === 'iptal' ? ' · iptal hakedişi' : '') + '</small></span>' +
                  '<span class="kyd-p-r">' + money(p.tutar) + '</span>' +
                '</label>';
              }).join('') +
              '<div class="kyd-tum">' +
                '<button class="p-btn" data-hepsi="1">Tümünü seç</button>' +
                '<button class="p-btn" data-hic="1">Seçimi temizle</button>' +
              '</div>' +
              '<button class="kyd-ode" id="kyd-ode"' + (adetSecili ? '' : ' disabled') + '>' +
                '✔ Ödeme aldım · ' + (adetSecili ? money(toplamSecili) : 'paket seçin') +
                (adetSecili ? ' <small>(' + adetSecili + ' paket)</small>' : '') +
              '</button>' +
            '</div>' : '') +
          '</div>';
        }).join('') : '<div class="empty">Restorandan alacağın yok 🎉</div>');

      Array.prototype.forEach.call(kok.querySelectorAll('[data-rest]'), function (b) {
        b.onclick = function () {
          var id = Number(b.getAttribute('data-rest'));
          acikRest = (acikRest === id) ? 0 : id;
          if (!acikRest) secili = {};
          ciz(kok);
        };
      });
      Array.prototype.forEach.call(kok.querySelectorAll('[data-paket]'), function (cb) {
        cb.onchange = function () {
          var id = Number(cb.getAttribute('data-paket'));
          if (cb.checked) secili[id] = true; else delete secili[id];
          ciz(kok);
        };
      });
      var hepsiBtn = kok.querySelector('[data-hepsi]');
      if (hepsiBtn) hepsiBtn.onclick = function () {
        (rSec ? rSec.paketler : []).forEach(function (p) { secili[p.id] = true; });
        ciz(kok);
      };
      var hicBtn = kok.querySelector('[data-hic]');
      if (hicBtn) hicBtn.onclick = function () { secili = {}; ciz(kok); };
      var odeBtn = kok.querySelector('#kyd-ode');
      if (odeBtn) odeBtn.onclick = function () {
        var ids = Object.keys(secili).map(Number).filter(function (x) { return !!x; });
        if (!ids.length) return;
        KY.onay('Ödeme aldım', (rSec ? rSec.name : '') + ' · ' + adetSecili + ' paket · ' + money(toplamSecili) +
          '\n\nBu paketler "ödendi" olarak işaretlenecek. Emin misiniz?', 'Ödeme aldım').then(function (evet) {
          if (!evet) return;
          odeBtn.disabled = true;
          KY.istek('POST', '/api/kurye/odeme-al', { restaurant: acikRest, ids: ids }).then(function (r) {
            KY.toast('Ödeme alındı · kalan ' + money(r.kalan_tutar || 0));
            secili = {};
            if (!r.kalan_adet) acikRest = 0;
            ciz(kok);
          }).catch(function (e) {
            odeBtn.disabled = false;
            KY.toast(e.message || 'İşaretlenemedi', 'hata');
          });
        });
      };
    }).catch(function (e) {
      kok.innerHTML = '<div class="empty">Alınamadı: ' + esc(e.message) + '</div>';
    });
  }

  window.KYOD = { ciz: ciz };
})();
