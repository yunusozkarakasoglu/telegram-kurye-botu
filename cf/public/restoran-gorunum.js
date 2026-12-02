/* ==========================================================================
   restoran-gorunum.js — Restoran panosu ekranları
   Sipariş (kurye çağır) · QR ile çağır · Paketlerim · Rapor · Destek
   ========================================================================== */
(function () {
  'use strict';
  var RP = window.RP;
  var esc = RP.esc, money = RP.money, saat = RP.saat;
  RP.gorunumler = {};

  /* ---------------- ortak: paket satırları ---------------- */
  var satirlar = [{ region: '', payment: '', note: '' }];

  function bolgeSecenekleri(sec) {
    var list = (RP.ayar.regions || []);
    return '<option value="">Bölge seç…</option>' + list.map(function (b) {
      return '<option' + (b === sec ? ' selected' : '') + '>' + esc(b) + '</option>';
    }).join('');
  }
  function odemeSecenekleri(sec) {
    var list = (RP.ayar.payments || []);
    return '<option value="">Ödeme seç…</option>' + list.map(function (o) {
      return '<option' + (o === sec ? ' selected' : '') + '>' + esc(o) + '</option>';
    }).join('');
  }

  function satirCiz(s, i) {
    return '<div class="rs-row" data-i="' + i + '">' +
      '<div class="no">' + (i + 1) + '.</div>' +
      '<select data-alan="region">' + bolgeSecenekleri(s.region) + '</select>' +
      '<select data-alan="payment">' + odemeSecenekleri(s.payment) + '</select>' +
      '<input data-alan="note" maxlength="200" placeholder="Not (opsiyonel)" value="' + esc(s.note || '') + '">' +
      '<button class="sil" data-sil="' + i + '" title="Satırı sil">✕</button></div>';
  }

  function satirlariBagla(kap) {
    Array.prototype.forEach.call(kap.querySelectorAll('.rs-row'), function (row) {
      var i = Number(row.getAttribute('data-i'));
      Array.prototype.forEach.call(row.querySelectorAll('[data-alan]'), function (el) {
        var alan = el.getAttribute('data-alan');
        var olay = el.tagName === 'SELECT' ? 'change' : 'input';
        el.addEventListener(olay, function () { satirlar[i][alan] = el.value; });
        if (alan === 'note') {
          el.addEventListener('keydown', function (e) {
            if (e.key === 'Enter') { e.preventDefault(); satirEkle(kap); }
          });
        }
      });
      var sil = row.querySelector('[data-sil]');
      if (sil) sil.onclick = function () {
        if (satirlar.length === 1) { satirlar = [{ region: '', payment: '', note: '' }]; }
        else satirlar.splice(i, 1);
        satirlariCiz(kap);
      };
    });
  }

  function satirlariCiz(kap) {
    kap.innerHTML = satirlar.map(satirCiz).join('') +
      '<p class="rs-not">Enter → yeni satır · en fazla ' + (RP.ayar.max_packages || 10) + ' paket</p>';
    satirlariBagla(kap);
  }

  function satirEkle(kap) {
    if (satirlar.length >= (RP.ayar.max_packages || 10)) { RP.toast('En fazla ' + (RP.ayar.max_packages || 10) + ' paket', 'hata'); return; }
    var son = satirlar[satirlar.length - 1];
    satirlar.push({ region: son.region || '', payment: son.payment || '', note: '' });
    satirlariCiz(kap);
  }

  function doluSatirlar() {
    return satirlar.filter(function (s) { return s.region || s.payment || s.note; });
  }

  /* ---------------- 1) Kurye Çağır ---------------- */
  RP.gorunumler.siparis = function (hedef, alt) {
    RP.baslik('Kurye Çağır', alt);
    satirlar = [{ region: '', payment: '', note: '' }];
    hedef.innerHTML =
      '<div class="card" style="padding:12px">' +
        '<div class="rs-rows" id="rs-satirlar"></div>' +
        '<div class="rs-alt">' +
          '<button class="p-btn" id="rs-ekle">+ Paket ekle</button>' +
          '<span class="sp"></span>' +
          '<button class="p-btn" id="rs-qr-goster">🔳 QR / PIN göster</button>' +
          '<button class="p-btn pri" id="rs-cagir">🛵 Kurye Çağır</button>' +
        '</div>' +
      '</div><div id="rs-sonuc"></div>';
    var kap = RP.$('rs-satirlar');
    satirlariCiz(kap);
    RP.$('rs-ekle').onclick = function () { satirEkle(kap); };

    // Aynı satırlar için QR/PIN üret: kapıdaki kurye okutup paketi hemen alır
    RP.$('rs-qr-goster').onclick = function () {
      var liste = doluSatirlar();
      if (!liste.length) { RP.toast('En az bir paket girin (bölge veya ödeme seçin)', 'hata'); return; }
      var btn = RP.$('rs-qr-goster');
      btn.disabled = true;
      Promise.all(liste.map(function (s2) {
        return RP.istek('POST', '/api/restoran/atama-ac', {
          region: s2.region || '', payment: s2.payment || '', note: s2.note || '',
        });
      })).then(function (sonuc) {
        btn.disabled = false;
        RP.$('rs-sonuc').innerHTML =
          '<div class="card" style="padding:12px"><b>🔳 Kurye okutabilir · ' + sonuc.length + ' paket</b>' +
          '<p class="note" style="margin:4px 0 0">Kurye QR’ı okutur veya 4 haneli kodu girer; ' +
          'kabul edince kart yeşile döner ve paket ona atanır.</p></div>' +
          '<div class="rs-kartlar" id="rs-qrlar"></div>';
        RP.qrKartlar(RP.$('rs-qrlar'), sonuc);
      }).catch(function (e) {
        btn.disabled = false;
        RP.toast(e.message || 'QR oluşturulamadı', 'hata');
      });
    };

    RP.$('rs-cagir').onclick = function () {
      var liste = doluSatirlar();
      if (!liste.length) { RP.toast('En az bir paket girin (bölge veya ödeme seçin)', 'hata'); return; }
      RP.$('rs-cagir').disabled = true;
      RP.istek('POST', '/api/restoran/talep', { packages: liste }).then(function (r) {
        RP.$('rs-cagir').disabled = false;
        RP.$('rs-sonuc').innerHTML =
          '<div class="card" style="padding:14px;border-color:#46805a">' +
            '<b style="font-size:15px">✅ Kurye çağrısı gönderildi</b>' +
            '<p class="note" style="margin:6px 0 0">Talep #' + esc(r.req_no) + ' · ' + esc(r.count) + ' paket. ' +
            'Kuryeler havuzda görüyor.</p>' +
            '<div class="acts" style="margin-top:10px"><button class="p-btn" id="rs-paketlere">Paketlerim</button>' +
            '<button class="p-btn pri" id="rs-yeni">Yeni çağrı</button></div></div>';
        RP.$('rs-paketlere').onclick = function () { RP.gecis('paketler'); };
        RP.$('rs-yeni').onclick = function () { RP.gecis('siparis'); };
        satirlar = [{ region: '', payment: '', note: '' }];
        satirlariCiz(kap);
      }).catch(function (e) {
        RP.$('rs-cagir').disabled = false;
        RP.toast(e.message || 'Gönderilemedi', 'hata');
      });
    };
  };

  /* ---------------- 2) QR ile Çağır ---------------- */
  RP.gorunumler.qr = function (hedef, alt) {
    RP.baslik('QR ile Kurye Çağır', alt);
    satirlar = [{ region: '', payment: '', note: '' }];
    hedef.innerHTML =
      '<div class="card" style="padding:12px">' +
        '<div class="rs-rows" id="rs-satirlar"></div>' +
        '<div class="rs-alt"><button class="p-btn" id="rs-ekle">+ Paket ekle</button>' +
        '<span class="sp"></span><button class="p-btn pri" id="rs-qr">🔳 QR Oluştur</button></div>' +
      '</div><div class="rs-kartlar" id="rs-qrlar"></div>';
    var kap = RP.$('rs-satirlar');
    satirlariCiz(kap);
    RP.$('rs-ekle').onclick = function () { satirEkle(kap); };
    RP.$('rs-qr').onclick = function () {
      var liste = doluSatirlar();
      if (!liste.length) { RP.toast('En az bir paket girin', 'hata'); return; }
      RP.$('rs-qr').disabled = true;
      var istekler = liste.map(function (s) {
        return RP.istek('POST', '/api/restoran/atama-ac', {
          region: s.region || '', payment: s.payment || '', note: s.note || '',
        });
      });
      Promise.all(istekler).then(function (sonuc) {
        RP.$('rs-qr').disabled = false;
        RP.qrKartlar(RP.$('rs-qrlar'), sonuc);
      }).catch(function (e) {
        RP.$('rs-qr').disabled = false;
        RP.toast(e.message || 'QR oluşturulamadı', 'hata');
      });
    };
  };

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
          var el = RP.$('qrs-' + id);
          if (!el) return;
          if (d.state === 'done') {
            el.textContent = '✔ ' + (d.courier_name || 'Kurye') + ' kabul etti';
            var kart = RP.$('qr-' + id);
            if (kart) kart.classList.add('ok');
            kalan = kalan.filter(function (x) { return x !== id; });
          } else if (d.state === 'expired' || d.state === 'cancelled') {
            el.textContent = d.state === 'cancelled' ? 'iptal edildi' : 'süresi doldu';
            kalan = kalan.filter(function (x) { return x !== id; });
          } else {
            el.textContent = 'bekliyor…';
          }
        }).catch(function () {});
      });
      if (!kalan.length) clearInterval(RP._qrZaman);
    }, 4000);
  };

  /** QR/PIN kartlarını çiz (Kurye Çağır + QR sekmesi ortak). */
  RP.qrKartlar = function (kap, sonuc) {
    kap.innerHTML = sonuc.map(function (c, i) {
      return '<div class="rs-kart" id="qr-' + c.claim_id + '">' +
        '<b>Paket ' + (i + 1) + '</b>' +
        '<div class="kod">' + esc(c.code) + '</div>' +
        '<div class="qr" id="qrimg-' + c.claim_id + '"></div>' +
        '<small>Kurye QR okutur veya 4 haneli kodu girer · 30 dk geçerli</small>' +
        '<small id="qrs-' + c.claim_id + '">bekliyor…</small>' +
        '<button class="p-btn" data-qr-iptal="' + c.claim_id + '" style="margin-top:6px">İptal</button></div>';
    }).join('');
    sonuc.forEach(function (c) { RP.qrBas(RP.$('qrimg-' + c.claim_id), c.qr_link || c.code); });
    Array.prototype.forEach.call(kap.querySelectorAll('[data-qr-iptal]'), function (b) {
      b.onclick = function () {
        var id = Number(b.getAttribute('data-qr-iptal'));
        RP.istek('POST', '/api/restoran/atama-iptal', { claim_id: id }).then(function () {
          var kart = RP.$('qr-' + id);
          var st = RP.$('qrs-' + id);
          if (st) st.textContent = 'iptal edildi';
          if (kart) kart.classList.remove('ok');
          if (b) b.disabled = true;
          RP.toast('QR iptal edildi');
        }).catch(function (e) { RP.toast(e.message, 'hata'); });
      };
    });
    RP.qrIzle(sonuc.map(function (c) { return c.claim_id; }));
  };

  /* Paketlerim · Rapor · Sistem · Profil · Destek → restoran-paket/rapor/menu.js */
})();
