/* ==========================================================================
   restoran-gorunum.js — (eski) sipariş/QR ekranı kaldırıldı.
   Tek sayfa "Kurye Çağır" → restoran-cagir.js · Paketlerim → restoran-paket.js
   Burada yalnız QR yardımcıları (RP.qrBas / RP.qrKartlar / RP.qrIzle) yaşar.
   ========================================================================== */
(function () {
  'use strict';
  var RP = window.RP;
  var esc = RP.esc;

  /** QR çiz: vendor/qrcode.min.js (qrcode-generator) veya QRCode nesnesi. */
  RP.qrBas = function (el, metin) {
    if (!el) return;
    try {
      if (typeof window.qrcode === 'function') {
        var q = window.qrcode(0, 'M');
        q.addData(String(metin));
        q.make();
        el.innerHTML = q.createImgTag(5, 8);
        return;
      }
      if (window.QRCode) {
        new window.QRCode(el, { text: String(metin), width: 150, height: 150 });
        return;
      }
    } catch (e) { /* aşağıda metin gösterilir */ }
    el.textContent = String(metin);
  };

  /** QR kartlarını canlı izle (kurye kabul etti mi?). */
  RP.qrIzle = function (ids) {
    if (RP._qrZaman) clearInterval(RP._qrZaman);
    var kalan = ids.slice();
    RP._qrZaman = setInterval(function () {
      if (document.hidden) return;
      kalan.forEach(function (id) {
        RP.istek('GET', '/api/restoran/atama-durum?claim_id=' + id).then(function (d) {
          if (!d) return;
          if (d.state === 'done' || d.state === 'cancelled' || d.state === 'expired') {
            kalan = kalan.filter(function (x) { return x !== id; });
          }
        }).catch(function () {});
      });
      if (!kalan.length) clearInterval(RP._qrZaman);
    }, 4000);
  };

  /** QR/PIN kartlarını çiz (tek sayfa + eski QR sekmesi ortak kullanır). */
  RP.qrKartlar = function (kap, sonuc) {
    if (!kap) return;
    kap.innerHTML = sonuc.map(function (c, i) {
      return '<div class="rs-kart" id="qr-' + c.claim_id + '">' +
        '<b>Paket ' + (i + 1) + '</b>' +
        '<div class="kod">' + esc(c.code) + '</div>' +
        '<div class="qr" id="qrimg-' + c.claim_id + '"></div>' +
        '<small>Kurye QR okutur veya 4 haneli kodu girer · 30 dk geçerli</small>' +
        '<small id="qrs-' + c.claim_id + '">bekliyor…</small></div>';
    }).join('');
    sonuc.forEach(function (c) { RP.qrBas(RP.$('qrimg-' + c.claim_id), c.qr_link || c.code); });
  };
})();
