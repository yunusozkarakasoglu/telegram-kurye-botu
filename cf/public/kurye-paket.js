/* ==========================================================================
   kurye-paket.js — Kurye PWA ekranları
   Havuz (seç + kabul) · Paketlerim (km/teslim) · Geçmiş/Kazanç · Vardiyalarım · Destek
   Uçlar: /api/durum, /api/kabul, /api/paket/:id/km|teslim, /api/gecmis, /api/kazanc,
          /api/vardiya/benim + /api/vardiya/hafta, /api/destek
   ========================================================================== */
(function () {
  'use strict';
  var KY = window.KY, S = KY.S;
  var $ = KY.$, esc = KY.esc, money = KY.money, saat = KY.saat;

  function paket(h, secilebilir) {
    var secili = !!S.secili[h.id];
    return '<div class="card ky-kart' + (secili ? ' sel' : '') + '" data-paket="' + h.id + '">' +
      '<div class="hd"><b>#' + esc(h.batch) + '-' + esc(h.number) + '</b>' +
        '<span class="st pill">' + esc(h.status || '') + '</span></div>' +
      '<div class="meta">' + esc(h.restaurant || '') + '</div>' +
      '<div class="kv">' +
        '<div class="ky-kv"><span>BÖLGE</span><b>' + esc(h.region || '—') + '</b></div>' +
        '<div class="ky-kv"><span>ÖDEME</span><b>' + esc(h.payment || '—') + '</b></div>' +
        '<div class="ky-kv"><span>MESAFE</span><b>' + (h.distance_km == null ? '—' : esc(h.distance_km) + ' km') + '</b></div>' +
        (h.fee_tl == null ? '' : '<div class="ky-kv"><span>ÜCRET</span><b>' + money(h.fee_tl) + '</b></div>') +
        (h.courier_name ? '<div class="ky-kv"><span>KURYE</span><b>' + esc(h.courier_name) + '</b></div>' : '') +
      '</div>' +
      (h.note ? '<div class="ky-not">📝 ' + esc(h.note) + '</div>' : '') +

      (secilebilir ? '<div class="ky-not" style="color:#8fc79a">' + (secili ? '✔ seçildi' : 'dokun → seç') + '</div>' : '') +
      '</div>';
  }

  function hizliKm(id) {
    return '<div class="ky-hizli">' + [2, 3, 4, 5, 7, 9, 12].map(function (k) {
      return '<button data-km-hizli="' + k + '">' + k + '</button>';
    }).join('') + '</div>';
  }

  function kmFormu(p) {
    KY.sheet('<h2>#' + esc(p.batch) + '-' + esc(p.number) + ' · KM gir</h2>' +
      '<p>' + esc(p.restaurant || '') + ' · ' + esc(p.region || '') + '</p>' +
      '<div class="ky-km"><input id="ky-km" inputmode="decimal" placeholder="km (örn. 4,5)"></div>' +
      hizliKm(p.id) +
      '<div class="acts"><button class="pri" id="ky-km-ok">Kaydet</button><button id="ky-km-no">Vazgeç</button></div>');
    Array.prototype.forEach.call($('ky-sh').querySelectorAll('[data-km-hizli]'), function (b) {
      b.onclick = function () { $('ky-km').value = b.getAttribute('data-km-hizli'); };
    });
    $('ky-km-no').onclick = KY.kapat;
    $('ky-km-ok').onclick = function () {
      var km = ($('ky-km').value || '').trim().replace(',', '.');
      if (!km || isNaN(Number(km)) || Number(km) <= 0) { KY.toast('Geçerli km girin', 'hata'); return; }
      $('ky-km-ok').disabled = true;
      KY.istek('POST', '/api/paket/' + p.id + '/km', { km: km }).then(function () {
        KY.kapat(); KY.toast('KM kaydedildi');
        KY.yukle();
      }).catch(function (e) { $('ky-km-ok').disabled = false; KY.toast(e.message, 'hata'); });
    };
  }

  /* ---------------- Havuz ---------------- */
  var GRUP = { yok: 'Tümü', restoran: 'Restorana göre', bolge: 'Bölgeye göre' };
  function grupOku() { try { return localStorage.getItem('ky_grup') || 'yok'; } catch (e) { return 'yok'; } }
  function grupYaz(g) { try { localStorage.setItem('ky_grup', g); } catch (e) {} }

  KY.gorunumler.havuz = function () {
    var d = S.veri || {};
    var pool = (d.pool && d.pool.packages) || [];
    var grup = grupOku();
    var kap = (d.pool && d.pool.capacity) || {};
    KY.$('ky-not').textContent = kap.free == null ? '' :
      'Kapasite: ' + (kap.active || 0) + '/' + (kap.limit || 3) + ' · havuzda ' + pool.length + ' paket';
    if (!pool.length) {
      KY.$('ky-govde').innerHTML = '<div class="empty">Havuz boş · yeni paket gelince burada görünür.</div>';
      return;
    }
    var cipler = '<div class="ky-filtre">' + Object.keys(GRUP).map(function (g) {
      return '<button data-grup="' + g + '" class="' + (grup === g ? 'on' : '') + '">' + GRUP[g] + '</button>';
    }).join('') + '</div>';

    var govde;
    if (grup === 'yok') {
      govde = pool.map(function (p) { return paket(p, true); }).join('');
    } else {
      var anahtar = grup === 'restoran' ? 'restaurant' : 'region';
      var sirali = pool.slice().sort(function (a, b) {
        var x = String(a[anahtar] || '—'), y = String(b[anahtar] || '—');
        return x.localeCompare(y, 'tr') || (a.batch - b.batch) || (a.number - b.number);
      });
      var son = null, parcalar = [];
      sirali.forEach(function (p) {
        var k = String(p[anahtar] || '—');
        if (k !== son) {
          var adet = sirali.filter(function (q) { return String(q[anahtar] || '—') === k; }).length;
          parcalar.push('<div class="ky-grup-baslik"><b>' + KY.esc(k) + '</b><span>' + adet + ' paket</span></div>');
          son = k;
        }
        parcalar.push(paket(p, true));
      });
      govde = parcalar.join('');
    }
    KY.$('ky-govde').innerHTML = cipler + govde;
    Array.prototype.forEach.call(document.querySelectorAll('[data-grup]'), function (b) {
      b.onclick = function () { grupYaz(b.getAttribute('data-grup')); KY.ciz(); };
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-paket]'), function (el) {
      el.onclick = function () {
        var id = Number(el.getAttribute('data-paket'));
        if (S.secili[id]) delete S.secili[id]; else S.secili[id] = true;
        KY.ciz();
      };
    });
  };

  /** Seçilenleri toplu kabul et. */
  KY.gorunumler.kabul = function () {
    var ids = Object.keys(S.secili).filter(function (k) { return S.secili[k]; }).map(Number);
    if (!ids.length) return;
    KY.onay('Paketleri al', ids.length + ' paket kabul edilecek. Onaylıyor musun?', 'Kabul et')
      .then(function (evet) {
        if (!evet) return;
        KY.istek('POST', '/api/kabul', { ids: ids }).then(function (r) {
          S.secili = {};
          var alinan = (r.accepted || []).length;
          KY.toast(alinan + ' paket alındı' + (r.missed && r.missed.length ? ' · ' + r.missed.length + ' alınamadı' : ''));
          S.sekme = 'paketlerim';
          KY.yukle();
        }).catch(function (e) { KY.toast(e.message || 'Kabul edilemedi', 'hata'); });
      });
  };

  /* ---------------- Paketlerim ---------------- */
  /* ---------------- Paketlerim (liste) ---------------- */
  KY.gorunumler.paketlerim = function () {
    var mine = ((S.veri || {}).mine || {}).packages || [];
    var sm = ((S.veri || {}).mine || {}).summary || {};
    KY.$('ky-not').textContent = 'Üzerinde ' + (sm.count || 0) + ' paket · limit ' + (sm.limit || 3);
    if (!mine.length) {
      KY.$('ky-govde').innerHTML = '<div class="empty">Üzerinde paket yok.<br>Havuzdan paket seçebilirsin.</div>';
      return;
    }
    // Kart yalnız bilgi gösterir; aksiyonlar kart açılınca (sipariş kartı) çıkar.
    KY.$('ky-govde').innerHTML = mine.map(function (p) { return paket(p, false) + '<div class="ky-ipucu">dokun → sipariş kartı</div>'; }).join('');
    Array.prototype.forEach.call(document.querySelectorAll('[data-paket]'), function (el) {
      el.onclick = function () {
        var id = Number(el.getAttribute('data-paket'));
        var p = mine.filter(function (x) { return Number(x.id) === id; })[0];
        if (p) siparisKarti(p);
      };
    });
  };

  /* ---------------- Sipariş kartı (detay + seçenekler) ---------------- */
  function siparisKarti(p) {
    var tel = p.restaurant_phone ? String(p.restaurant_phone).replace(/\s/g, '') : '';
    var harita = (p.restaurant_lat != null && p.restaurant_lng != null)
      ? 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(p.restaurant_lat + ',' + p.restaurant_lng)
      : (p.restaurant_map_url || '');
    var kmVar = p.distance_km != null;
    KY.sheet(
      '<h2>#' + esc(p.batch) + '-' + esc(p.number) + '</h2>' +
      '<div class="meta" style="margin-bottom:8px">' + esc(p.restaurant || '') + ' · ' + esc(p.region || '—') + '</div>' +
      '<div class="kv">' +
        '<div class="ky-kv"><span>DURUM</span><b>' + esc(p.status || '—') + '</b></div>' +
        '<div class="ky-kv"><span>ÖDEME</span><b>' + esc(p.payment || '—') + '</b></div>' +
        '<div class="ky-kv"><span>MESAFE</span><b>' + (kmVar ? esc(p.distance_km) + ' km' : '—') + '</b></div>' +
        (p.fee_tl == null ? '' : '<div class="ky-kv"><span>ÜCRET</span><b>' + money(p.fee_tl) + '</b></div>') +
      '</div>' +
      (p.note ? '<div class="ky-not">📝 ' + esc(p.note) + '</div>' : '') +
      (p.courier_note ? '<div class="ky-not">🗒 ' + esc(p.courier_note) + '</div>' : '') +
      '<div class="ky-menu" style="margin-top:10px">' +
        (kmVar ? '<button class="pri" data-a="teslim">✅ Teslim ettim</button>'
               : '<button class="pri" data-a="km">📏 KM gir (paketi aldım)</button>') +
        '<button data-a="not">📝 Not ekle / düzenle</button>' +
        '<button data-a="aktar">🔁 Paketi aktar</button>' +
        '<button data-a="iptal" style="color:#e08a8a">✕ İptal et</button>' +
        (tel ? '<a class="p-btn" href="tel:' + esc(tel) + '">📞 Restoranı ara · ' + esc(p.restaurant_phone) + '</a>' : '') +
        (harita ? '<a class="p-btn" target="_blank" rel="noopener" href="' + esc(harita) + '">📍 Restoran konumu</a>' : '') +
      '</div>');

    Array.prototype.forEach.call(KY.$('ky-sh').querySelectorAll('[data-a]'), function (b) {
      b.onclick = function () {
        var a = b.getAttribute('data-a');
        if (a === 'km') { kmFormu(p); return; }
        if (a === 'not') { notFormu(p); return; }
        if (a === 'aktar') { aktarFormu(p); return; }
        if (a === 'iptal') { iptalFormu(p); return; }
        if (a === 'teslim') {
          KY.onay('Teslim', 'Paket teslim edildi olarak işaretlensin mi?', 'Teslim ettim').then(function (evet) {
            if (!evet) return;
            KY.istek('POST', '/api/paket/' + p.id + '/teslim').then(function () {
              KY.kapat(); KY.toast('Teslim kaydedildi'); KY.yukle();
            }).catch(function (e) { KY.toast(e.message || 'Teslim edilemedi', 'hata'); });
          });
        }
      };
    });
  }

  /* ---------------- Aksiyon formları ---------------- */
  function notFormu(p) {
    KY.sheet('<h2>Kurye notu</h2>' +
      '<p class="note" style="margin:0 0 8px">Restoran ve yönetici görür.</p>' +
      '<div class="ky-km"><input id="ky-notum" maxlength="500" placeholder="Not yaz…" value="' + esc(p.courier_note || '') + '"></div>' +
      '<div class="acts"><button class="pri" id="ky-notum-ok">Kaydet</button><button onclick="KY.kapat()">Vazgeç</button></div>');
    KY.$('ky-notum-ok').onclick = function () {
      var metin = (KY.$('ky-notum').value || '').trim();
      KY.istek('POST', '/api/paket/' + p.id + '/not', { note: metin }).then(function () {
        KY.kapat(); KY.toast('Not kaydedildi'); KY.yukle();
      }).catch(function (e) { KY.toast(e.message || 'Not kaydedilemedi', 'hata'); });
    };
  }

  function aktarFormu(p) {
    KY.sheet('<h2>Paketi aktar</h2>' +
      '<div class="ky-menu">' +
        '<button data-hedef="havuz">🏊 Havuza bırak <small style="color:var(--t2)">(herkes alabilir)</small></button>' +
        '<button data-hedef="kurye">🛵 Kuryeye gönder <small style="color:var(--t2)">(onay ister)</small></button>' +
      '</div>');
    Array.prototype.forEach.call(KY.$('ky-sh').querySelectorAll('[data-hedef]'), function (x) {
      x.onclick = function () {
        if (x.getAttribute('data-hedef') === 'havuz') {
          KY.onay('Havuza bırak', 'Paket havuza dönecek. Ücret/km bilgisi korunur.', 'Havuza bırak').then(function (evet) {
            if (!evet) return;
            KY.istek('POST', '/api/paket/' + p.id + '/aktar', { hedef: 'havuz' }).then(function () {
              KY.kapat(); KY.toast('Havuza bırakıldı'); KY.yukle();
            }).catch(function (e) { KY.toast(e.message || 'Aktarılamadı', 'hata'); });
          });
          return;
        }
        KY.istek('GET', '/api/aktarim/kuryeler').then(function (r) {
          var liste = (r && (r.couriers || r.items)) || [];
          if (!liste.length) { KY.toast('Aktarılabilir kurye yok', true); return; }
          KY.sheet('<h2>Kuryeye gönder</h2><div class="ky-menu">' + liste.map(function (c) {
            return '<button data-kurye="' + c.id + '">🛵 ' + esc(c.name) + (c.online ? ' ●' : ' ○') + '</button>';
          }).join('') + '</div>');
          Array.prototype.forEach.call(KY.$('ky-sh').querySelectorAll('[data-kurye]'), function (y) {
            y.onclick = function () {
              KY.istek('POST', '/api/paket/' + p.id + '/aktar', { hedef: 'kurye', courier_id: Number(y.getAttribute('data-kurye')) })
                .then(function () { KY.kapat(); KY.toast('Teklif gönderildi (15 dk)'); KY.yukle(); })
                .catch(function (e) { KY.toast(e.message || 'Aktarılamadı', 'hata'); });
            };
          });
        }).catch(function (e) { KY.toast(e.message || 'Kurye listesi alınamadı', 'hata'); });
      };
    });
  }

  function iptalFormu(p) {
    var sebepler = ['Müşteri iptal etti', 'Adres yanlış', 'Restoran kapandı', 'Gecikme', 'Paket hasarlı',
      'Ambalaj yetersiz/patladı', '30 dk teslim süresi aşıldı', 'Müşteriye ulaşılamadı', 'Diğer'];
    KY.sheet('<h2>Paketi iptal et</h2>' +
      '<p class="note" style="margin:0 0 8px">Kendi iptal ettiğin paket için <b>tam ücret</b> hakedilir; iptal yöneticiye bildirilir.</p>' +
      '<div class="ky-menu">' + sebepler.map(function (x, i) {
        return '<button data-sebep="' + i + '">' + esc(x) + '</button>';
      }).join('') + '</div>');
    Array.prototype.forEach.call(KY.$('ky-sh').querySelectorAll('[data-sebep]'), function (y) {
      y.onclick = function () {
        var sebep = sebepler[Number(y.getAttribute('data-sebep'))];
        KY.onay('İptal onayı', 'Gerekçe: ' + sebep + '\n\nPaket iptal edilecek. Onaylıyor musun?', 'İptal et').then(function (evet) {
          if (!evet) return;
          KY.istek('POST', '/api/paket/' + p.id + '/iptal', { reason: sebep }).then(function () {
            KY.kapat(); KY.toast('Paket iptal edildi'); KY.yukle();
          }).catch(function (e) { KY.toast(e.message || 'İptal edilemedi', 'hata'); });
        });
      };
    });
  }


  /* ---------------- Geçmiş + Kazanç ---------------- */
  KY.gorunumler.gecmis = function () {
    KY.$('ky-not').textContent = '';
    KY.$('ky-govde').innerHTML = '<div class="empty">Yükleniyor…</div>';
    Promise.all([
      KY.istek('GET', '/api/gecmis'),
      KY.istek('GET', '/api/kazanc?range=today').catch(function () { return {}; }),
    ]).then(function (r) {
      var items = (r[0] || {}).items || [];
      var k = r[1] || {};
      var bugun = (k.ozet && k.ozet.total) || k.total || 0;
      var adet = (k.ozet && k.ozet.count) || k.count || 0;
      KY.$('ky-govde').innerHTML =
        '<div class="kpis k4" style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px">' +
          '<div class="card" style="padding:10px;margin:0"><small style="color:#9aa0a6">Bugün kazanç</small>' +
            '<div style="font-size:18px">' + money(bugun) + '</div></div>' +
          '<div class="card" style="padding:10px;margin:0"><small style="color:#9aa0a6">Bugün paket</small>' +
            '<div style="font-size:18px">' + adet + '</div></div>' +
        '</div>' +
        (items.length ? items.slice(0, 60).map(function (p) {
          return '<div class="card" style="padding:10px">' +
            '<div class="hd" style="display:flex;gap:8px;align-items:center">' +
              '<b>#' + esc(p.batch) + '-' + esc(p.number) + '</b>' +
              '<span class="pill" style="margin-left:auto">' + esc(p.status || '') + '</span></div>' +
            '<div class="meta" style="font-size:12px;color:#9aa0a6">' + esc(p.restaurant || '') +
              ' · ' + esc(p.region || '—') + ' · ' +
              (p.distance_km == null ? 'km yok' : esc(p.distance_km) + ' km') + ' · ' + money(p.fee_tl || 0) + '</div>' +
            '</div>';
        }).join('') : '<div class="empty">Geçmiş yok</div>');
    }).catch(function (e) {
      KY.$('ky-govde').innerHTML = '<div class="empty">Alınamadı: ' + esc(e.message) + '</div>';
    });
  };

  /* ---------------- Vardiyalarım ---------------- */
  KY.gorunumler.vardiya = function () {
    KY.$('ky-not').textContent = '';
    KY.$('ky-govde').innerHTML = '<div class="empty">Yükleniyor…</div>';
    KY.istek('GET', '/api/vardiya/benim').then(function (d) {
      var sl = d.slotlar || [];
      var bek = d.bekleme || [];
      KY.$('ky-govde').innerHTML =
        '<div class="card" style="padding:12px"><b>Bu hafta vardiyalarım</b>' +
          (sl.length ? sl.map(function (s) {
            return '<div class="satir" style="display:flex;gap:8px;align-items:center;padding:8px 0;border-bottom:1px solid #23272b">' +
              '<b>' + esc(s.tarih) + '</b><span>' + esc(s.start) + '–' + esc(s.bitis) + '</span>' +
              (s.gelmedi ? '<span class="pill r" style="margin-left:auto">gelmedi</span>' : '<span class="pill g" style="margin-left:auto">onaylı</span>') +
              '</div>';
          }).join('') : '<p class="note">Bu hafta vardiyan yok.</p>') +
        '</div>' +
        (bek.length ? '<div class="card" style="padding:12px"><b>Bekleme listesi</b>' +
          bek.map(function (b) {
            return '<div class="note">#' + esc(b.slot) + ' · ' + esc(b.state) + '</div>';
          }).join('') + '</div>' : '') +
        '<a class="p-btn" href="/vardiya" style="margin-top:10px;display:inline-flex">📅 Vardiya planı / seçim</a>';
    }).catch(function (e) {
      KY.$('ky-govde').innerHTML = '<div class="empty">Alınamadı: ' + esc(e.message) + '</div>';
    });
  };

  /* ---------------- Destek ---------------- */
  KY.gorunumler.destek = function () {
    KY.$('ky-not').textContent = '';
    KY.$('ky-govde').innerHTML = '<div class="empty">Yükleniyor…</div>';
    KY.istek('GET', '/api/destek').then(function (d) {
      var items = d.items || [];
      KY.$('ky-govde').innerHTML = items.length ? items.map(function (y) {
        return '<div class="card" style="padding:12px;display:flex;gap:10px;align-items:center">' +
          '<div style="flex:1"><b>' + esc(y.name) + '</b><div class="note">' + esc(y.phone || 'telefon yok') + '</div></div>' +
          (y.phone ? '<a class="p-btn" href="tel:' + esc(y.phone) + '">☎ Ara</a>' : '') + '</div>';
      }).join('') : '<div class="empty">Kayıt yok</div>';
    }).catch(function () { KY.$('ky-govde').innerHTML = '<div class="empty">Alınamadı</div>'; });
  };
})();