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
  KY.gorunumler.havuz = function () {
    var d = S.veri || {};
    var pool = (d.pool && d.pool.packages) || [];
    var kap = (d.pool && d.pool.capacity) || {};
    KY.$('ky-not').textContent = kap.free == null ? '' :
      'Kapasite: ' + (kap.active || 0) + '/' + (kap.limit || 3) + ' · havuzda ' + pool.length + ' paket';
    if (!pool.length) {
      KY.$('ky-govde').innerHTML = '<div class="empty">Havuz boş · yeni paket gelince burada görünür.</div>';
      return;
    }
    KY.$('ky-govde').innerHTML = pool.map(function (p) { return paket(p, true); }).join('');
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
  KY.gorunumler.paketlerim = function () {
    var mine = ((S.veri || {}).mine || {}).packages || [];
    var sm = ((S.veri || {}).mine || {}).summary || {};
    KY.$('ky-not').textContent = 'Üzerinde ' + (sm.count || 0) + ' paket · limit ' + (sm.limit || 3);
    if (!mine.length) {
      KY.$('ky-govde').innerHTML = '<div class="empty">Üzerinde paket yok.<br>Havuzdan paket seçebilirsin.</div>';
      return;
    }
    KY.$('ky-govde').innerHTML = mine.map(function (p) {
      var kmVar = p.distance_km != null;
      // Akış: KM gir → (alım işaretlenir) → Teslim ettim
      return paket(p, false) +
        '<div class="acts" style="margin-top:-6px">' +
          (kmVar ? '' : '<button class="p-btn pri" data-km="' + p.id + '">📏 KM gir / aldım</button>') +
          (kmVar ? '<button class="p-btn pri" data-teslim="' + p.id + '">✅ Teslim ettim</button>' : '') +
        '</div>';
    }).join('');
    Array.prototype.forEach.call(document.querySelectorAll('[data-km]'), function (b) {
      b.onclick = function () {
        var id = Number(b.getAttribute('data-km'));
        var p = mine.filter(function (x) { return Number(x.id) === id; })[0];
        if (p) kmFormu(p);
      };
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-teslim]'), function (b) {
      b.onclick = function () {
        var id = Number(b.getAttribute('data-teslim'));
        KY.onay('Teslim', 'Paket teslim edildi olarak işaretlensin mi?', 'Teslim ettim').then(function (evet) {
          if (!evet) return;
          KY.istek('POST', '/api/paket/' + id + '/teslim').then(function () {
            KY.toast('Teslim kaydedildi'); KY.yukle();
          }).catch(function (e) { KY.toast(e.message, 'hata'); });
        });
      };
    });
  };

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