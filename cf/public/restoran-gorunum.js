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
          '<button class="p-btn pri" id="rs-cagir">🛵 Kurye Çağır</button>' +
        '</div>' +
      '</div><div id="rs-sonuc"></div>';
    var kap = RP.$('rs-satirlar');
    satirlariCiz(kap);
    RP.$('rs-ekle').onclick = function () { satirEkle(kap); };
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
        var kart = RP.$('rs-qrlar');
        kart.innerHTML = sonuc.map(function (c, i) {
          return '<div class="rs-kart" id="qr-' + c.claim_id + '">' +
            '<b>Paket ' + (i + 1) + '</b>' +
            '<div class="kod">' + esc(c.code) + '</div>' +
            '<div class="qr" id="qrimg-' + c.claim_id + '"></div>' +
            '<small>Kurye QR okutur veya 4 haneli kodu girer · 30 dk geçerli</small>' +
            '<small id="qrs-' + c.claim_id + '">bekliyor…</small></div>';
        }).join('');
        sonuc.forEach(function (c) {
          qrBas(RP.$('qrimg-' + c.claim_id), c.qr_link || c.code);
        });
        izle(sonuc.map(function (c) { return c.claim_id; }));
      }).catch(function (e) {
        RP.$('rs-qr').disabled = false;
        RP.toast(e.message || 'QR oluşturulamadı', 'hata');
      });
    };
  };

  /** QR çiz: vendor/qrcode.min.js (qrcode-generator) veya QRCode nesnesi. */
  function qrBas(el, metin) {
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
  }

  /** QR kartlarını canlı izle (kurye kabul etti mi?). */
  function izle(ids) {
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
  }

  /* ---------------- 3) Paketlerim ---------------- */
  var FILTRE = [
    ['all', 'Tümü'], ['waiting', 'Bekleyen'], ['active', 'Yolda'], ['delivered', 'Teslim'],
    ['unpaid', 'Ödenmemiş'], ['closed', 'Kapalı'],
  ];
  var seciliFiltre = 'all';

  function durumEtiketi(p) {
    if (p.cancelled_at) return '<span class="p-badge r">İptal</span>';
    if (p.delivered_at) return '<span class="p-badge g">Teslim</span>';
    if (p.courier_name) return '<span class="p-badge b">Yolda</span>';
    return '<span class="p-badge a">Havuzda</span>';
  }

  RP.gorunumler.paketler = function (hedef, alt) {
    RP.baslik('Paketlerim', alt);
    hedef.innerHTML =
      '<div class="p-tabs">' + FILTRE.map(function (f) {
        return '<button data-f="' + f[0] + '" class="' + (seciliFiltre === f[0] ? 'on' : '') + '">' + f[1] + '</button>';
      }).join('') + '<span style="flex:1"></span><button class="p-btn" id="rs-yenile">↻ Yenile</button></div>' +
      '<div id="rs-liste"><div class="empty">Yükleniyor…</div></div>';
    Array.prototype.forEach.call(hedef.querySelectorAll('[data-f]'), function (b) {
      b.onclick = function () { seciliFiltre = b.getAttribute('data-f'); RP.gorunumler.paketler(hedef, alt); };
    });
    RP.$('rs-yenile').onclick = function () { RP.gorunumler.paketler(hedef, alt); };
    RP.istek('GET', '/api/restoran/paketlerim?filter=' + encodeURIComponent(seciliFiltre)).then(function (d) {
      var items = d.items || [];
      if (!items.length) { RP.$('rs-liste').innerHTML = '<div class="empty">Kayıt yok</div>'; return; }
      RP.$('rs-liste').innerHTML =
        '<div class="tw"><table class="p-tbl rs-tablo"><thead><tr>' +
        '<th>Talep</th><th>Durum</th><th>Kurye</th><th>Bölge</th><th>Ödeme</th>' +
        '<th class="num">Km</th><th class="num">Ücret</th><th>Oluşturma</th><th>Teslim</th></tr></thead><tbody>' +
        items.map(function (p) {
          return '<tr><td><b>#' + esc(p.batch) + '-' + esc(p.number) + '</b></td>' +
            '<td>' + durumEtiketi(p) + '</td>' +
            '<td>' + esc(p.courier_name || '—') + '</td>' +
            '<td>' + esc(p.region || '—') + '</td>' +
            '<td>' + esc(p.payment || '—') + '</td>' +
            '<td class="num">' + (p.distance_km == null ? '—' : esc(p.distance_km)) + '</td>' +
            '<td class="num">' + (p.fee_tl == null ? '—' : money(p.fee_tl)) + '</td>' +
            '<td class="kucuk">' + saat(p.created_at) + '</td>' +
            '<td class="kucuk">' + saat(p.delivered_at) + '</td></tr>';
        }).join('') + '</tbody></table></div>';
    }).catch(function (e) {
      RP.$('rs-liste').innerHTML = '<div class="empty">Alınamadı: ' + esc(e.message) + '</div>';
    });
  };

  /* ---------------- 4) Rapor ---------------- */
  var ARALIK = [['today', 'Bugün'], ['week', 'Bu hafta'], ['month', 'Bu ay'], ['all', 'Tümü']];
  var seciliAralik = 'today';

  RP.gorunumler.rapor = function (hedef, alt) {
    RP.baslik('Rapor', alt);
    hedef.innerHTML =
      '<div class="p-tabs">' + ARALIK.map(function (a) {
        return '<button data-a="' + a[0] + '" class="' + (seciliAralik === a[0] ? 'on' : '') + '">' + a[1] + '</button>';
      }).join('') + '</div><div id="rs-rapor"><div class="empty">Yükleniyor…</div></div>';
    Array.prototype.forEach.call(hedef.querySelectorAll('[data-a]'), function (b) {
      b.onclick = function () { seciliAralik = b.getAttribute('data-a'); RP.gorunumler.rapor(hedef, alt); };
    });
    var q = '?range=' + encodeURIComponent(seciliAralik);
    Promise.all([
      RP.istek('GET', '/api/restoran/rapor' + q),
      RP.istek('GET', '/api/restoran/odemeler' + q).catch(function () { return {}; }),
    ]).then(function (r) {
      var o = (r[0] || {}).ozet || {};
      var od = (r[1] || {}).ozet || r[1] || {};
      var bolge = (r[0] || {}).bolgeler || [];
      var enBuyuk = bolge.reduce(function (m, x) { return Math.max(m, x.adet || 0); }, 1);
      RP.$('rs-rapor').innerHTML =
        '<div class="kpis k4">' +
          kpi('Paket', o.paket) + kpi('Teslim', o.teslim) + kpi('İptal', o.iptal) + kpi('Toplam km', o.km) +
        '</div><div class="kpis k3" style="margin-top:8px">' +
          kpi('Paket/Km', o.paket_km == null ? '—' : o.paket_km) +
          kpi('Ciro', money(o.ciro_tl)) +
          kpi('Ödenmeyen', money(od.odenmeyen_tl != null ? od.odenmeyen_tl : (od.odenmeyen || 0))) +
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
    }).catch(function (e) {
      RP.$('rs-rapor').innerHTML = '<div class="empty">Alınamadı: ' + esc(e.message) + '</div>';
    });
  };

  function kpi(etiket, deger) {
    return '<div class="kpi"><div class="l">' + esc(etiket) + '</div><div class="v">' + esc(deger == null ? '—' : deger) + '</div></div>';
  }

  /* ---------------- 5) Destek ---------------- */
  RP.gorunumler.destek = function (hedef, alt) {
    RP.baslik('Destek', alt);
    hedef.innerHTML =
      '<div class="card" style="padding:12px"><b>Yöneticiler</b><div id="rs-destek"><p class="note">Yükleniyor…</p></div></div>' +
      '<div class="card" style="padding:12px;margin-top:10px"><b>PIN değiştir</b>' +
        '<div class="fld" style="margin-top:8px"><label>Mevcut PIN</label><input class="p-in" id="rs-p0" type="password" inputmode="numeric" maxlength="4"></div>' +
        '<div class="fld"><label>Yeni PIN</label><input class="p-in" id="rs-p1" type="password" inputmode="numeric" maxlength="4"></div>' +
        '<div class="fld"><label>Yeni PIN (tekrar)</label><input class="p-in" id="rs-p2" type="password" inputmode="numeric" maxlength="4"></div>' +
        '<button class="p-btn pri" id="rs-pkaydet">PIN Kaydet</button>' +
      '</div>';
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