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

  /* ---------------- Sipariş kartı (referans tasarım) ---------------- */
  function saatDamga(ts) {
    if (!ts) return '—';
    var d = new Date(Number(ts) * 1000);
    var iki = function (n) { return (n < 10 ? '0' : '') + n; };
    return iki(d.getDate()) + '/' + iki(d.getMonth() + 1) + '/' + iki(d.getHours()) + ':' + iki(d.getMinutes());
  }

  function satir(etiket, deger, ek) {
    return '<div class="ky-satir"><span>' + esc(etiket) + '</span><b>' + (ek || esc(deger == null || deger === '' ? '—' : deger)) + '</b></div>';
  }

  function siparisKarti(p) {
    KY.sheet(SK.html(p, 'kurye'), true);
    var kok = KY.$('ky-sh');
    SK.baglan(kok, p, 'kurye', {
      km: function (x) { kmFormu(x); },              // MESAFE kutusuna tıkla → km gir/düzenle
      teslim: function (x) { teslimAkisi(x); },
      aktar: function (x) { aktarFormu(x); },
      iptal: function (x) { iptalFormu(x); },
      cikis: function () { KY.kapat(); },
      notDuzenle: function (x, kutu) { if (kutu === 'kurye') notFormu(x); },
    });
  }

  /* ---------------- Teslim (ödeme biçimine göre) ---------------- */
  /**
   * Kredi (ön ödemeli) restoran: kurye tahsilat yapmaz → "ödeme aldım" sorulmaz.
   * Anlık ödeme: kurye "aldım / almadım" seçer (paid parametresi).
   */
  function teslimAkisi(p) {
    var kredi = String(p.odeme_bicimi || '') === 'kredi';
    if (kredi) {
      KY.onay('Teslim onayı',
        'Ön ödemeli restoran — tahsilat yapmayın.\n\nPaketi teslim ettiğinizi onaylıyor musunuz?', 'Teslim ettim')
        .then(function (evet) {
          if (!evet) return;
          gonder(null);
        });
      return;
    }
    KY.sheet('<h2>Teslim — ödeme</h2>' +
      '<p class="note" style="margin:0 0 8px">Restorandan <b>' + money(p.fee_tl) + '</b> tahsil ettiniz mi?</p>' +
      '<div class="ky-menu">' +
        '<button data-odeme="1">✅ Evet, ödemeyi aldım</button>' +
        '<button data-odeme="0">❌ Hayır, ödeme almadım</button>' +
      '</div>');
    Array.prototype.forEach.call(KY.$('ky-sh').querySelectorAll('[data-odeme]'), function (b) {
      b.onclick = function () { gonder(b.getAttribute('data-odeme') === '1'); };
    });

    function gonder(paid) {
      var govde = paid === null ? {} : { paid: !!paid };
      KY.istek('POST', '/api/paket/' + p.id + '/teslim', govde).then(function () {
        KY.kapat();
        KY.toast('Teslim edildi ✓');
        KY.yukle();
      }).catch(function (e) { KY.toast(e.message || 'Teslim edilemedi', 'hata'); });
    }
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
    var bekliyor = String(p.status || '').indexOf('Aktarım onayı') >= 0;
    if (bekliyor) {
      // Aktarım teklifi bekliyor: havuza atmak için önce iptal edilmeli
      KY.sheet('<h2>Aktarım onayı bekliyor</h2>' +
        '<p class="note" style="margin:0 0 10px">Bu paket için başka kuryeye <b>aktarım teklifi</b> gönderildi. ' +
        'Onay beklerken paket havuza atılamaz.</p>' +
        '<div class="ky-menu">' +
          '<button data-a="iptal">✖ Aktarmayı iptal et <small style="color:var(--t2)">(paket sende kalır)</small></button>' +
          '<button data-a="havuz">🏊 Havuza bırak <small style="color:var(--t2)">(aktarım iptal edilir)</small></button>' +
        '</div>');
      Array.prototype.forEach.call(KY.$('ky-sh').querySelectorAll('[data-a]'), function (b) {
        b.onclick = function () {
          if (b.getAttribute('data-a') === 'iptal') {
            KY.istek('POST', '/api/paket/' + p.id + '/aktar-iptal', {}).then(function () {
              KY.kapat(); KY.toast('Aktarım iptal edildi'); KY.yukle();
            }).catch(function (e) { KY.toast(e.message || 'İptal edilemedi', 'hata'); });
            return;
          }
          KY.onay('Havuza bırak',
            'Paket kurye aktarım onayı bekliyor. Havuza atmak için aktarım iptal edilmelidir. Onaylıyor musunuz?',
            'Evet, havuza at').then(function (evet) {
            if (!evet) return;
            KY.istek('POST', '/api/paket/' + p.id + '/aktar', { hedef: 'havuz', iptal_et: true })
              .then(function () { KY.kapat(); KY.toast('Aktarım iptal edildi, paket havuza bırakıldı'); KY.yukle(); })
              .catch(function (e) { KY.toast(e.message || 'Aktarılamadı', 'hata'); });
          });
        };
      });
      return;
    }

    KY.sheet('<h2>Paketi aktar</h2>' +
      '<div class="ky-menu">' +
        '<button data-hedef="havuz">🏊 Havuza bırak <small style="color:var(--t2)">(herkes alabilir)</small></button>' +
        '<button data-hedef="kurye">🛵 Kuryeye gönder <small style="color:var(--t2)">(onay ister · 5 dk)</small></button>' +
      '</div>');
    Array.prototype.forEach.call(KY.$('ky-sh').querySelectorAll('[data-hedef]'), function (x) {
      x.onclick = function () {
        if (x.getAttribute('data-hedef') === 'havuz') {
          KY.onay('Havuza bırak', 'Paket havuza dönecek. Ücret/km bilgisi korunur.', 'Havuza bırak').then(function (evet) {
            if (!evet) return;
            KY.istek('POST', '/api/paket/' + p.id + '/aktar', { hedef: 'havuz' }).then(function () {
              KY.kapat(); KY.toast('Havuza bırakıldı'); KY.yukle();
            }).catch(function (e) {
              // Sunucu kilidi: aktarım bekliyorsa kullanıcıya yönlendir
              if (e && (e.code === 'aktarim_bekliyor' || String(e.message || '').indexOf('aktarım onayı') >= 0)) {
                KY.toast('Aktarım onayı bekliyor — önce iptal edin', 'hata');
                aktarFormu(Object.assign({}, p, { status: 'Aktarım onayı bekleniyor' }));
                return;
              }
              KY.toast(e.message || 'Aktarılamadı', 'hata');
            });
          });
          return;
        }
        KY.istek('GET', '/api/aktarim/kuryeler').then(function (r) {
          var liste = (r && (r.couriers || r.items)) || [];
          if (!liste.length) { KY.toast('Aktarılabilir kurye yok', true); return; }
          KY.sheet('<h2>Kuryeye gönder</h2>' +
            '<input class="ky-search" id="ak-ara" type="search" placeholder="Kurye ara…" autocomplete="off">' +
            '<div class="ky-menu" id="ak-liste">' + liste.map(function (c) {
              return '<div class="ky-ak-satir" data-ad="' + esc((c.name || '').toLocaleLowerCase('tr')) + '">' +
                '<button data-kurye="' + c.id + '">🛵 ' + esc(c.name) + '</button>' +
                (c.phone ? '<a class="ky-ak-tel" href="tel:' + esc(c.phone) + '" title="Ara">📞</a>' : '') +
              '</div>';
            }).join('') + '</div><div class="empty" id="ak-yok" hidden>Kurye bulunamadı</div>');
          var ara = KY.$('ak-ara');
          ara.oninput = function () {
            var q = (ara.value || '').toLocaleLowerCase('tr');
            var gorunen = 0;
            Array.prototype.forEach.call(KY.$('ak-liste').querySelectorAll('.ky-ak-satir'), function (s2) {
              var uy = (s2.getAttribute('data-ad') || '').indexOf(q) >= 0;
              s2.hidden = !uy;
              if (uy) gorunen++;
            });
            KY.$('ak-yok').hidden = gorunen > 0;
          };
          Array.prototype.forEach.call(KY.$('ky-sh').querySelectorAll('[data-kurye]'), function (y) {
            y.onclick = function () {
              KY.istek('POST', '/api/paket/' + p.id + '/aktar', { hedef: 'kurye', courier_id: Number(y.getAttribute('data-kurye')) })
                .then(function () { KY.kapat(); KY.toast('Teklif gönderildi (5 dk)'); KY.yukle(); })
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
  /* ---------------- Geçmiş + Alacaklar (kaynak filtreli) ---------------- */
  var GEC = { tarih: 'bugun', durum: 'hepsi', kaynak: 'hepsi', satir: [] };

  function gunAralik(secim) {
    var now = Math.floor(Date.now() / 1000);
    var gun = 86400;
    if (secim === 'dun') return { from: now - 2 * gun, to: now - gun };
    if (secim === 'hafta') return { from: now - 7 * gun, to: now + 60 };
    return { from: now - gun, to: now + 60 };
  }

  function alacakKarti() {
    return KY.istek('GET', '/api/kurye/alacak').then(function (a) {
      return '<div class="card" style="padding:11px;margin-bottom:10px">' +
        '<div style="font-size:11px;color:var(--t2);letter-spacing:.4px">TOPLAM ALACAK</div>' +
        '<div style="font-size:21px;font-weight:600;margin:2px 0 6px">' + money(a.toplam || 0) + '</div>' +
        '<div class="ky-kv" style="display:flex;gap:10px;font-size:12px">' +
          '<div class="ky-kv" style="flex:1"><span>RESTORANDAN</span><b>' + money(a.restoran || 0) +
            ' <small style="color:var(--t3)">(' + (a.restoran_adet || 0) + ' paket)</small></b></div>' +
          '<div class="ky-kv" style="flex:1"><span>SİSTEMDEN (kredi)</span><b>' + money(a.sistem || 0) + '</b></div>' +
        '</div></div>';
    }).catch(function () { return ''; });
  }

  function filtreCubugu() {
    var T = [['bugun', 'Bugün'], ['dun', 'Dün'], ['hafta', '7 gün']];
    var D = [['hepsi', 'Tümü'], ['alinmadi', 'Alınmadı'], ['alindi', 'Alındı']];
    var K = [['hepsi', 'Tümü'], ['restoran', 'Restoran'], ['sistem', 'Sistem (cari)']];
    return '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">' +
      T.map(function (t) {
        return '<button data-f="tarih" data-v="' + t[0] + '" class="pill' + (GEC.tarih === t[0] ? ' on' : '') + '">' + t[1] + '</button>';
      }).join('') + '</div>' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">' +
      K.map(function (k) {
        return '<button data-f="kaynak" data-v="' + k[0] + '" class="pill' + (GEC.kaynak === k[0] ? ' on' : '') + '">' + k[1] + '</button>';
      }).join('') + '</div>' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px">' +
      D.map(function (d) {
        return '<button data-f="durum" data-v="' + d[0] + '" class="pill' + (GEC.durum === d[0] ? ' on' : '') + '">' + d[1] + '</button>';
      }).join('') + '</div>';
  }

  function gecmisCiz(kart, hedef) {
    var ar = gunAralik(GEC.tarih);
    var yol = '/api/kurye/odeme-gecmis?from=' + ar.from + '&to=' + ar.to +
      '&durum=' + encodeURIComponent(GEC.durum) + '&kaynak=' + encodeURIComponent(GEC.kaynak);
    Promise.all([KY.istek('GET', yol), KY.istek('GET', '/api/kazanc?range=today').catch(function () { return {}; })])
      .then(function (r) {
        var d = r[0] || {}, k = r[1] || {};
        var satirlar = d.satirlar || [];
        var bugun = (k.ozet && k.ozet.total) || k.total || 0;
        (hedef || KY.$('ky-govde')).innerHTML =
          (kart || '') +
          '<div class="kpis" style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px">' +
            '<div class="card" style="padding:10px;margin:0"><small style="color:#9aa0a6">Bugün kazanç</small>' +
              '<div style="font-size:18px">' + money(bugun) + '</div></div>' +
            '<div class="card" style="padding:10px;margin:0"><small style="color:#9aa0a6">Seçili dönem alacak</small>' +
              '<div style="font-size:18px">' + money(d.toplam_alacak || 0) + '</div></div>' +
          '</div>' + filtreCubugu() +
          (satirlar.length ? satirlar.slice(0, 100).map(function (x) {
            var rozet = x.kaynak === 'sistem'
              ? '<span class="pill" style="border-color:#3d6b46;background:#1c2f22;color:#a9dcb6">CARİ</span>'
              : '<span class="pill" style="border-color:#3d5c6b;background:#1c2830;color:#a9cfe0">RESTORAN</span>';
            return '<div class="card" style="padding:10px">' +
              '<div class="hd" style="display:flex;gap:8px;align-items:center">' +
                '<b>' + money(x.tutar) + '</b>' + rozet +
                '<span class="pill" style="margin-left:auto">' + (x.durum === 'alindi' ? 'Alındı' : 'Alınmadı') + '</span>' +
              '</div>' +
              '<div class="meta" style="font-size:12px;color:#9aa0a6">' + esc(x.aciklama || '') + '</div></div>';
          }).join('') : '<div class="empty">Kayıt yok</div>');

        var kap = hedef || KY.$('ky-govde');
        Array.prototype.forEach.call(kap.querySelectorAll('[data-f]'), function (b) {
          b.onclick = function () {
            GEC[b.getAttribute('data-f')] = b.getAttribute('data-v');
            gecmisCiz(null, kap);          // aynı kapsayıcıya çiz → Rapor/Ödemeler sekmeleri korunur
          };
        });
      }).catch(function (e) {
        KY.$('ky-govde').innerHTML = '<div class="empty">Alınamadı: ' + esc(e.message) + '</div>';
      });
  }

  var GEC_SEKME = 'rapor';   // rapor | odemeler

  KY.gorunumler.gecmis = function () {
    KY.$('ky-not').textContent = '';
    var govde = KY.$('ky-govde');
    govde.innerHTML =
      '<div class="seg two" id="ky-gec-sekme">' +
        '<button data-gs="rapor" class="' + (GEC_SEKME === 'rapor' ? 'on' : '') + '">📊 Rapor</button>' +
        '<button data-gs="odemeler" class="' + (GEC_SEKME === 'odemeler' ? 'on' : '') + '">💸 Ödemeler</button>' +
      '</div><div id="ky-gec-ic"></div>';

    Array.prototype.forEach.call(govde.querySelectorAll('[data-gs]'), function (b) {
      b.onclick = function () { GEC_SEKME = b.getAttribute('data-gs'); KY.gorunumler.gecmis(); };
    });

    var ic = KY.$('ky-gec-ic');
    if (GEC_SEKME === 'odemeler') {
      if (window.KYOD) window.KYOD.ciz(ic);
      else ic.innerHTML = '<div class="empty">Ödeme ekranı yüklenemedi</div>';
      return;
    }
    ic.innerHTML = '<div class="empty">Yükleniyor…</div>';
    alacakKarti().then(function (kart) { gecmisCiz(kart, ic); });
  };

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