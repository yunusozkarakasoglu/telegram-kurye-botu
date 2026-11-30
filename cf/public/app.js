/* ==========================================================================
   app.js — Mini App yönlendirme + ekranlar (kurye / restoran)
   ========================================================================== */
(function () {
  'use strict';
  var $ = UI.$, esc = UI.esc, money = UI.money, kmf = UI.km, dt = UI.dt;

  var DURUM_KILIT_MSG = 'Üzerinizde paket varken meşgul/offline seçimi yapılamaz. Üzerinizdeki paketleri havuza/kuryeye aktardıktan sonra durum değişimi yapılabilir.';

  /** QR okut ikonu (satır içi SVG — görseldeki köşe çerçeveli QR). */
  var QR_IKON = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">' +
    '<path d="M3 8V5a2 2 0 0 1 2-2h3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M21 16v3a2 2 0 0 1-2 2h-3" ' +
      'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>' +
    '<rect x="7" y="7" width="3.4" height="3.4" rx=".6" fill="currentColor"/>' +
    '<rect x="13.6" y="7" width="3.4" height="3.4" rx=".6" fill="currentColor"/>' +
    '<rect x="7" y="13.6" width="3.4" height="3.4" rx=".6" fill="currentColor"/>' +
    '<rect x="13.6" y="13.6" width="1.6" height="1.6" fill="currentColor"/>' +
    '<rect x="15.6" y="11.4" width="1.6" height="1.6" fill="currentColor"/>' +
    '<rect x="11.4" y="15.6" width="1.6" height="1.6" fill="currentColor"/>' +
    '<rect x="15.6" y="15.6" width="1.6" height="1.6" fill="currentColor"/>' +
    '</svg>';

  var MESGUL_SEBEPLERI = ['Mola', 'Arıza', 'Kaza', 'Diğer'];
  var ODemeTipleri = ['Nakit', 'Kart', 'Online', 'Yemek Çeki', 'Cihaz hatası (ödemesiz)'];

  var S = {
    role: 'courier',
    tab: 'havuz',
    view: 'bolge',
    sel: {},
    session: null,
    pool: null,
    damga: '',
    atamaPopup: 0,   // popup gösterilen atama isteği (tekrar açılmasın)
    bekleyenSatirlar: {},
    mine: null,
    history: null,
    earnings: null,
    reqItems: [],
    reqQty: 1,
    reqMode: 'siparis',
    restFilter: 'open',
    kmPending: false,
    mineView: (localStorage.getItem('mineView') === 'card' ? 'card' : 'list'),
    histView: (localStorage.getItem('histView') === 'card' ? 'card' : 'list'),
    histRange: 'all',
    histDate: '',
    paySel: {},
    pinEdit: false,
    kazancRange: 'today',
    kazancDate: '',
    kazancPaid: 'all',
    histTab: 'siparis',
    sistemTab: 'fiyat',
    lateGroup: '',
    notifs: { items: [], unread: 0 },
    offers: null,
    tick: null
  };

  /* ---------------- yardımcılar ---------------- */
  function curRole() { return S.session && S.session.role ? S.session.role : 'courier'; }

  function courierTabs() {
    return [['havuz', '▤', 'Havuz'], ['paketlerim', '✓', 'Açık Paketler'], ['gecmis', '◷', 'Geçmiş']];
  }
  function restaurantTabs() {
    return [['talep', '＋', 'Sipariş Ekle'], ['paketlerim', '▤', 'Paketlerim'], ['rapor', '▦', 'Rapor']];
  }

  function hardReload() {
    var q = new URLSearchParams(location.search);
    q.set('r', String(Date.now()));
    location.replace(location.pathname + '?' + q.toString() + location.hash);
  }

  function updateWho() {
    var el = $('who');
    var mb = $('mod');
    if (mb) {
      var rol = (S.session && S.session.role) || '';
      var etiket = rol === 'restoran' ? 'Restoran' : rol === 'yonetici' ? 'Yönetici' : rol === 'kurye' ? 'Kurye' : '';
      mb.textContent = etiket;
      mb.hidden = !etiket;
      document.title = etiket ? 'Kurye Paket · ' + etiket : 'Kurye Paket';
    }
    if (!el) return;
    var u = S.session && S.session.user;
    if (!u || S.role === 'restoran') { el.hidden = true; return; }
    el.hidden = false;
    var st = u.busy ? 'busy' : (u.online ? 'online' : 'offline');
    el.className = 'who ' + st;
    var parts = String(u.name || '').trim().split(/\s+/);
    $('wname').textContent = parts.length > 1 ? parts[0] + ' ' + parts[parts.length - 1].charAt(0).toUpperCase() + '.' : (parts[0] || '');
    el.title = st === 'busy' ? ('Meşgul' + (u.busy_reason ? ' · ' + u.busy_reason : '')) : st === 'online' ? 'Online' : 'Offline';
    var pkb = $('pkb');
    if (pkb) { pkb.hidden = false; $('pkn').textContent = String(S.pending || 0); }
    var sd = $('sysd');
    if (sd) { sd.className = (API.mode === 'real' && !API.lastError) ? 'ok' : 'err'; sd.title = sd.className === 'ok' ? 'Sistem çalışıyor' : 'Bağlantı sorunu'; }
  }

  function setHeader(title, sub) { $('ttl').textContent = title; $('sub').textContent = sub || ''; }

  function nav(items, counts) {
    var nv = $('nv');
    var otomatik = {
      havuz: (S.pool && S.pool.packages) ? S.pool.packages.length : 0,
      paketlerim: (S.mine && S.mine.packages) ? S.mine.packages.length : 0,
    };
    nv.innerHTML = items.map(function (x) {
      var c = (counts && counts[x[0]] != null) ? counts[x[0]] : otomatik[x[0]];
      if (!c) c = 0;
      return '<button class="' + (S.tab === x[0] ? 'on' : '') + '" data-p="' + x[0] + '"><i>' + x[1] + '</i>' + x[2] +
        (c ? '<em>' + c + '</em>' : '') + '</button>';
    }).join('') + '<button class="nv-menu" id="nv-menu"><i>☰</i>Menü</button>';
    Array.prototype.forEach.call(nv.children, function (b) {
      if (b.id === 'nv-menu') {
        b.onclick = function () { var d = $('drawer'), sc = $('dscrim'); if (d) d.hidden = false; if (sc) sc.hidden = false; };
        return;
      }
      b.onclick = function () { S.tab = b.getAttribute('data-p'); UI.closeSheet(); render(); refresh(false); };
    });
  }

  /* ---------------- KURYE: HAVUZ ---------------- */
  function renderHavuz() {
    // (Kod ile al düğmesi aşağıdaki filtre çubuğuna eklenir)
    S.pending = 0;
    var pool = S.pool || { packages: [] };
    var L = pool.packages.slice();
    S.pending = L.length;
    setHeader('Havuz', '');

    var main = $('mn'), ctaEl = $('cta');
    if (!L.length) {
      main.innerHTML = '<div class="empty"><b>Havuz boş</b>Yeni sipariş gelince bildirim alacaksınız.</div>';
      ctaEl.innerHTML = '';
      nav(courierTabs(), {});
      return;
    }

    var vd = S.vardiya || {};
    var vdBant = '';
    if (vd.aktif && vd.engel) {
      vdBant = '<div class="notebox" style="border-color:#f5c542;background:rgba(245,197,66,.10)">' +
        '<small>VARDİYA</small><div style="font-size:12.5px">' + esc(vd.mesaj || 'Bu saatte vardiyanız yok.') + '</div>' +
        '<button class="sm p" id="vd-git" style="margin-top:8px">📅 Vardiya sayfası</button></div>';
    }
    var h = vdBant + '<div class="seg four">' + [['tumu', 'Tümü'], ['bolge', 'Bölgeye göre'], ['restoran', 'Restorana göre'], ['gecik', 'Gecikenler']]
      .map(function (s) { return '<button data-g="' + s[0] + '" class="' + (S.view === s[0] ? 'on' : '') + '">' + s[1] + '</button>'; })
      .join('') + '</div>';

    h += '<div class="filterbar" style="margin-top:8px"><button id="pk-kod">🔑 Kod ile paket al</button>' +
      '<button id="pk-qr">📷 QR okut</button></div>';

    var _perRest = {};
    L.forEach(function (p) { _perRest[p.restaurant] = 1; });
    h += '<div class="poolinfo"><span class="pill">' + Object.keys(_perRest).length + ' restoran</span>da ' +
      '<span class="pill">' + L.length + ' paket</span> beklemektedir.</div>';

    if (pool.priority) {
      var left = Math.ceil((pool.priority.until - Date.now()) / 1000);
      if (left > 0) {
        h += '<div class="cnt live" id="pr" style="margin:10px 4px 0">⏱ Bu pakette seçim önceliğiniz: <b id="prt">' + UI.clock(left) + '</b></div>';
      }
    }
    if (pool.capacity && pool.capacity.locked) {
      h += '<div class="pk-warn" style="margin:10px 4px 0">Paket limitiniz doldu (' + pool.capacity.limit +
        '). Aktif paketleriniz teslim edilene kadar yeni iş alamazsınız.</div>';
    }

    function groupHead(title, packages) {
      var ids = packages.map(function (p) { return p.id; });
      var all = ids.every(function (id) { return S.sel[id]; });
      return '<div class="ghead"><span class="gname">' + esc(title) + '</span>' +
        '<span class="gcount">' + packages.length + ' paket</span>' +
        '<button class="gsel' + (all ? ' on' : '') + '" data-gsel="' + ids.join(',') + '" title="Tümünü seç">✓</button></div>';
    }

    function row(p) {
      var checked = S.sel[p.id] ? ' checked' : '';
      return '<label class="row"><input type="checkbox" data-i="' + p.id + '"' + checked + '>' +
        '<div><b>' + esc(p.restaurant) + '</b>' +
        '<small>Talep #' + p.batch + '-' + p.number + ' · ' + esc(p.region || '') + '</small></div>' +
        '<span class="rowr"><span class="tag' + (p.payment === 'Kart' ? ' ac' : '') + '">' + esc(p.payment || '') + '</span>' +
        sureEtiket(p.created_at) + '</span></label>';
    }

    if (S.view === 'tumu') {
      L.sort(function (a, b) { return (b.created_at || 0) - (a.created_at || 0); });
      h += '<div class="gcard">' + groupHead('Tüm havuz', L) + L.map(row).join('') + '</div>';
    } else if (S.view === 'sira') {
      L.sort(function (a, b) { return a.id - b.id; });
      h += '<div class="card" style="margin-top:12px">' + L.map(row).join('') + '</div>';
    } else if (S.view === 'restoran') {
      var gR = {};
      L.forEach(function (p) { (gR[p.restaurant] = gR[p.restaurant] || []).push(p); });
      Object.keys(gR).sort().forEach(function (name) {
        var A = gR[name];
        h += '<div class="gcard">' + groupHead(name, A) + A.map(row).join('') + '</div>';
      });
    } else if (S.view === 'gecik') {
      var nowSec = Date.now() / 1000;
      var late = L.filter(function (p) { return p.created_at && nowSec - p.created_at >= 600; })
        .sort(function (a, b) { return a.created_at - b.created_at; });
      var rset = {};
      late.forEach(function (p) { rset[p.restaurant] = 1; });
      h += '<div class="card" style="padding:10px;margin-top:10px;font-size:13px"><b>' +
        Object.keys(rset).length + ' restorandan ' + late.length +
        ' paket 10 dakikayı aşan süredir teslim alınmadı.</b></div>' +
        '<div class="filters" style="margin-top:8px">' +
        '<button class="sm ' + (S.lateGroup === 'region' ? 'p' : '') + '" data-lg="region">Bölgeye göre</button>' +
        '<button class="sm ' + (S.lateGroup === 'restaurant' ? 'p' : '') + '" data-lg="restaurant">Restorana göre</button></div>';
      if (!late.length) {
        h += '<div class="empty">10 dakikayı geçen paket yok.</div>';
      } else if (!S.lateGroup) {
        h += '<div class="gcard">' + late.map(row).join('') + '</div>';
      } else {
        var gl = {};
        late.forEach(function (p) { var k = p[S.lateGroup] || 'Belirtilmedi'; (gl[k] = gl[k] || []).push(p); });
        Object.keys(gl).sort().forEach(function (k) {
          h += '<div class="gcard">' + groupHead(k, gl[k]) + gl[k].map(row).join('') + '</div>';
        });
      }
    } else {
      var k1 = 'region', g = {};
      L.forEach(function (p) { (g[p[k1]] = g[p[k1]] || []).push(p); });
      Object.keys(g).forEach(function (a) {
        var A = g[a];
        h += '<div class="gcard">' + groupHead(a, A) + A.map(row).join('') + '</div>';
      });
    }

    main.innerHTML = h;
    var kk = main.querySelector('#pk-kod'), kq = main.querySelector('#pk-qr');
    if (kk) kk.onclick = atamaKodSor;
    if (kq) kq.onclick = atamaQrOku;
    Array.prototype.forEach.call(main.querySelectorAll('button[data-g]'), function (b) {
      b.onclick = function () { S.view = b.getAttribute('data-g'); render(); };
    });
    Array.prototype.forEach.call(main.querySelectorAll('button[data-lg]'), function (b) {
      b.onclick = function () {
        var g = b.getAttribute('data-lg');
        S.lateGroup = S.lateGroup === g ? '' : g;
        render();
      };
    });
    Array.prototype.forEach.call(main.querySelectorAll('button[data-gsel]'), function (b) {
      b.onclick = function () {
        var ids = b.getAttribute('data-gsel').split(',').map(Number);
        var all = ids.every(function (id) { return S.sel[id]; });
        ids.forEach(function (id) { if (all) delete S.sel[id]; else S.sel[id] = 1; });
        render();
      };
    });
    Array.prototype.forEach.call(main.querySelectorAll('input[data-i]'), function (i) {
      i.onchange = function () {
        if (i.checked) S.sel[i.getAttribute('data-i')] = 1; else delete S.sel[i.getAttribute('data-i')];
        cta();
      };
    });
    cta();
    nav(courierTabs(), { havuz: L.length, paketlerim: (S.mine && S.mine.packages ? S.mine.packages.length : 0) });
  }

  function cta() {
    var c = $('cta');
    var n = Object.keys(S.sel).length;
    if (!n) { c.innerHTML = ''; return; }
    c.innerHTML = '<div class="cta"><button class="p" id="kb">' + n + ' paketi kabul et</button></div>';
    $('kb').onclick = function () {
      var ids = Object.keys(S.sel).map(Number);
      eylem('kabul', { ids: ids }).then(function (r) {
        S.sel = {};
        if (r.accepted && r.accepted.length) UI.toast(r.accepted.length + ' paket kabul edildi', 'success');
        if (r.missed && r.missed.length) {
          var bos = !(r.accepted && r.accepted.length);
          if (bos && r.message) {
            bilgiSheet('Paket alınamadı', r.message);
          } else {
            UI.toast(r.missed.length + ' paket alınamadı', 'error');
          }
        }
        TG.haptic('success');
        S.tab = 'paketlerim';
        S.mineView = 'list';
        refresh(true);
      }).catch(function (e) { UI.toast(e.message || 'İşlem başarısız', 'error'); });
    };
  }

  /* ---------------- KURYE: AÇIK PAKETLER ---------------- */

  /** Sipariş kartı başlığı: restoran + durum · ÖDEME/BÖLGE çipleri · MESAFE/ÜCRET/KURYE kutuları. */
  function pkHeader(p, o) {
    o = o || {};
    var kmDeger = p.distance_km == null ? '—' : kmf(p.distance_km);
    var ucret = p.fee_tl == null ? '—' : money(p.fee_tl);
    var kmDuzenle = !!o.kmDuzenle;
    var kuryeAd = o.kuryeAdi === false ? '' : (p.courier_name || '—');
    return '<div class="pk-hd">' +
        '<div class="pk-hd-top"><b>' + esc(p.restaurant || '') + '</b>' + UI.statusTag(p.status) + '</div>' +
        '<div class="pk-chips">' +
          '<div class="pk-chip od"><small>Ödeme</small><b>' + esc(p.payment || '—') + '</b></div>' +
          '<div class="pk-chip bol"><small>Bölge</small><b>' + esc(p.region || '—') + '</b></div>' +
        '</div>' +
        '<div class="pk-mini' + (o.kuryeAdi === false ? ' two' : '') + '">' +
          '<div class="pk-mbox">' +
            '<small>Mesafe' + (kmDuzenle ? '<button class="pk-pen" data-a="km" data-i="' + p.id + '" title="Mesafeyi düzenle">✎</button>' : '') + '</small>' +
            '<b>' + kmDeger + '</b></div>' +
          '<div class="pk-mbox"><small>Ücret</small><b>' + ucret + '</b></div>' +
          (o.kuryeAdi === false ? '' : '<div class="pk-mbox kurye">' +
            '<small><span>Kurye</span>' +
            (o.ara && p.courier_phone ? '<a class="mini-edit call" href="tel:' + esc(p.courier_phone) + '">☎ Ara</a>' : '') +
            '</small><b>' + esc(kuryeAd) + '</b>' +
          '</div>') +
        '</div>' +
      '</div>';
  }

  /**
   * ORTAK KART ALANLARI — kurye/restoran/yönetici aynı alan setini görür (parite).
   * Sıra: Sipariş no · Yetkili · Oluşturma · Kabul · Alım · Teslim · İptal · İptal eden ·
   *      Durum · Hakediş · [Konum] · Restoran notu · Kurye notu
   */
  function pkFields(p, o) {
    o = o || {};
    var rol = function (r) { return r === 'restoran' ? 'Restoran' : r === 'kurye' ? 'Kurye' : 'Yönetici'; };
    var hakedis = p.payment_received === true ? 'Alındı' : p.payment_received === false ? 'Alınmadı' : '—';
    var kuryeNotu = o.notDuzenle
      ? '<dt>Kurye notu</dt><dd><span class="pk-edit pk-edit-note"><span>' + esc(p.courier_note || '—') + '</span>' +
        '<button class="mini-edit" data-a="not" data-i="' + p.id + '">Düzenle</button></span></dd>'
      : '<dt>Kurye notu</dt><dd>' + esc(p.courier_note || '—') + '</dd>';
    return '<dl class="pk-fields">' +
      '<dt>Sipariş no</dt><dd>Talep #' + p.batch + '-' + p.number + '</dd>' +
      '<dt>Yetkili</dt><dd>' + esc(p.restaurant_contact || '—') + '</dd>' +
      '<dt>Oluşturma</dt><dd>' + dt(p.created_at) + '</dd>' +
      '<dt>Kabul</dt><dd>' + dt(p.accepted_at) + '</dd>' +
      '<dt>Alım</dt><dd>' + dt(p.picked_up_at) + '</dd>' +
      '<dt>Teslim</dt><dd>' + dt(p.delivered_at) + '</dd>' +
      '<dt>İptal</dt><dd>' + dt(p.cancelled_at) + '</dd>' +
      (p.cancelled_at
        ? '<dt>İptal eden</dt><dd><em class="cbadge ' + esc(p.cancelled_by_role || 'diger') + '">' +
            esc(rol(p.cancelled_by_role)) + '</em> ' + esc(p.cancelled_by_name || '—') +
            (p.cancel_reason ? ' · ' + esc(p.cancel_reason) : '') + '</dd>'
        : '') +
      '<dt>Durum</dt><dd>' + esc(p.status || '—') + '</dd>' +
      '<dt>Hakediş</dt><dd>' + hakedis + '</dd>' +
      (o.konum
        ? '<dt>Restoran konumu</dt><dd><span class="pk-loc"><a class="maplink" href="' + esc(haritaUrl(p)) +
          '" target="_blank" rel="noopener">📍 Haritada aç</a></span></dd>'
        : '') +
      '<dt>Restoran notu</dt><dd>' + esc(p.note || '—') + '</dd>' +
      kuryeNotu +
    '</dl>';
  }

  function pkgCard(p, opts) {
    opts = opts || {};
    // Eylemler durum etiketine değil kayıt alanlarına göre belirlenir (etiket sunucudan gelir).
    var cancelled = !!p.cancelled_at, delivered = !!p.delivered_at, picked = !!p.picked_up_at;
    var duzenlenebilir = opts.own && !cancelled && !delivered;
    var callBtn = !delivered && !cancelled && p.restaurant_phone
      ? '<a class="btn" href="tel:' + esc(p.restaurant_phone) + '">Restoranı Ara</a>' : '';

    var actions = '';
    if (duzenlenebilir) {
      // 1. satır: Km gir (3/4) + Harita aç (1/4)
      actions += picked
        ? '<button class="p w" data-a="teslim" data-i="' + p.id + '">Teslim ettim</button>'
        : '<button class="p w" data-a="km" data-i="' + p.id + '">Km gir</button>';
      // 2. satır: Restoranı Ara · ⇄ Aktar · Paketi iptal et (3 sütun)
      actions += '<div class="act-row three">' +
        (callBtn ? callBtn.replace('class="btn"', 'class="btn act-sm"') : '<span></span>') +
        '<button class="act-sm" data-a="aktar" data-i="' + p.id + '">⇄ Aktar</button>' +
        '<button class="act-sm d" data-a="iptal" data-i="' + p.id + '">Paketi iptal et</button>' +
        '</div>';
    }
    if (opts.pay && !cancelled && delivered && p.payment_received !== true) {
      actions += '<button class="p w" data-a="odeme" data-i="' + p.id + '">Ödeme Aldım</button>';
    }
    if (opts.closable) actions += '<button class="w pkexit" data-a="kapat" data-i="' + p.id + '">Çıkış</button>';

    var warn = (S.kmPending && opts.own) ? '<div class="pk-warn">Km girişi bekleniyor. Önce km girişini tamamlayın.</div>' : '';

    return '<div class="pk">' +
      '<div class="pk-title">SİPARİŞ KARTI</div>' +
      pkHeader(p, { kmDuzenle: picked && duzenlenebilir, kuryeAdi: false }) +
      '<div class="pk-bd">' + pkFields(p, { notDuzenle: duzenlenebilir, konum: duzenlenebilir }) +
      (p.transfer_from ? '<p class="note">Aktarma bilgisi: önceki kurye ' + esc(p.transfer_from) + '</p>' : '') + warn + '</div>' +
      (actions ? '<div class="pk-ft">' + actions + '</div>' : '') +
    '</div>';
  }

  function bindPkgActions(root, list) {
    Array.prototype.forEach.call(root.querySelectorAll('button[data-a]'), function (b) {
      b.onclick = function () {
        var a = b.getAttribute('data-a'), id = b.getAttribute('data-i');
        var p = (list || []).filter(function (x) { return String(x.id) === String(id); })[0] || findPkg(id);
        if (a === 'kapat') { UI.closeSheet(); return; }
        if (a === 'haritaYok') {
          UI.toast('Restoranın konumu kayıtlı değil — yönetici konum eklemeli', 'error');
          return;
        }
        if (a === 'not') kuryeNotSheet(p, function () { openPkg(p.id); });
        else if (a === 'km') kmSheet(findPkg(id));
        else if (a === 'teslim') deliverConfirm(p);
        else if (a === 'odeme') {
          confirmSheet('#' + p.batch + '-' + p.number + ' için ödeme alındı olarak işaretlensin mi?', function () {
            eylem('odeme', { ids: [Number(id)], all: false }).then(function () {
              UI.closeSheet(); UI.toast('Ödeme alındı olarak kaydedildi', 'success'); refresh(true);
            }).catch(function (e) { UI.toast(e.message || 'Kaydedilemedi', 'error'); });
          });
        }
 else if (a === 'aktar') transferSheet(findPkg(id));
        else if (a === 'iptal') cancelSheet(findPkg(id));
      };
    });
  }
  function deliverConfirm(p) {
    if (!p) { UI.toast('Paket bulunamadı, listeyi yenileyin', 'error'); return; }
    var sh = UI.openSheet(
      '<h2>Teslim onayı</h2>' +
      '<p><b>#' + p.batch + '-' + p.number + ' · ' + esc(p.restaurant) + '</b><br>' +
      (p.fee_tl == null ? '' : 'Kurye ücreti: <b>' + money(p.fee_tl) + '</b><br>') +
      'Paketi teslim ettiniz. <b>Ödemeyi aldınız mı?</b></p>' +
      '<button class="p" id="dv-paid">Evet, ödemeyi aldım</button>' +
      '<button class="p" id="dv-unpaid" style="margin-top:6px;background:var(--t2)">Hayır, ödeme almadım</button>' +
      '<button class="d" id="dv-no" style="margin-top:6px">Vazgeç</button>');
    sh.querySelector('#dv-no').onclick = function () { UI.closeSheet(); };
    function send(paid) {
      sh.querySelector('#dv-paid').disabled = true;
      sh.querySelector('#dv-unpaid').disabled = true;
      eylem('teslim', { id: p.id, paid: paid }).then(function () {
        UI.closeSheet();
        TG.haptic('success');
        UI.toast(paid ? 'Teslim edildi · ödeme alındı' : 'Teslim edildi · ödeme alınmadı', 'success');
        refresh(true);
      }).catch(function (e) {
        sh.querySelector('#dv-paid').disabled = false;
        sh.querySelector('#dv-unpaid').disabled = false;
        UI.toast(e.message || 'İşlem başarısız', 'error');
      });
    }
    sh.querySelector('#dv-paid').onclick = function () { send(true); };
    sh.querySelector('#dv-unpaid').onclick = function () { send(false); };
  }

  function findPkg(id) {
    var all = (S.pool ? S.pool.packages : []).concat(S.mine ? S.mine.packages : [], S.history ? S.history.items : []);
    return all.filter(function (p) { return String(p.id) === String(id); })[0];
  }

  function renderPaketlerim() {
    var mine = S.mine || { packages: [], summary: { active: 0, waiting_km: 0, rows: [] } };
    var L = mine.packages || [];
    setHeader('Açık Paketler', L.length + ' aktif iş');
    var main = $('mn');
    if (!L.length) {
      main.innerHTML = offersBanner() + '<div class="empty"><b>Açık paketiniz yok</b>Havuzdan paket alabilirsiniz.</div>';
    } else {
      main.innerHTML = offersBanner() +
        '<div class="card" style="padding:12px;margin-top:10px">' +
          '<div style="font-size:13px;color:var(--t2)">Aktif ' + (mine.summary.active || 0) +
          ' · Km bekleyen ' + (mine.summary.waiting_km || 0) + '</div></div>' +
        '<div class="card" style="margin-top:10px">' + L.map(function (p) {
          var kmTxt = p.distance_km == null ? 'Km bekliyor' : kmf(p.distance_km);
          return '<button class="prow" data-open="' + p.id + '">' +
            '<span><b>' + esc(p.region || 'Bölge yok') + ' · ' + esc(p.restaurant) + '</b>' +
            '<small>#' + p.batch + '-' + p.number + ' · ' + esc(p.payment || 'Ödeme yok') + ' · ' + kmTxt + '</small></span>' +
            '<span class="rr"><em>' + (p.fee_tl == null ? '' : money(p.fee_tl)) + '</em>' + sureEtiket(p.created_at) + '</span></button>';
        }).join('') + '</div>';
    }
    Array.prototype.forEach.call(main.querySelectorAll('button[data-ofs]'), function (b) { b.onclick = offersSheet; });
    Array.prototype.forEach.call(main.querySelectorAll('button[data-open]'), function (b) {
      b.onclick = function () { openPkg(Number(b.getAttribute('data-open'))); };
    });
    $('cta').innerHTML = '';
    nav(courierTabs(), { havuz: S.pool ? S.pool.packages.length : 0, paketlerim: L.length });
  }

  function openPkg(id) {
    var p = findPkg(id);
    if (!p) return;
    var sh = UI.openSheet(pkgCard(p, { own: true, closable: true }), { full: true, onClose: function () { render(); } });
    var cx = sh.querySelector('[data-close]');
    if (cx) cx.onclick = function () { UI.closeSheet(); };
    bindPkgActions(sh, [p]);
  }

  /** Havuza atıldığından beri geçen dakika — tamamen istemcide, API çağrısı yok. */
  function gecenDk(createdAt) {
    if (!createdAt) return null;
    return Math.max(0, Math.floor((Date.now() / 1000 - createdAt) / 60));
  }
  function sureEtiket(createdAt) {
    var dk = gecenDk(createdAt);
    if (dk == null) return '';
    return '<em class="ela' + (dk >= 10 ? ' late' : '') + '" data-elapsed="' + createdAt + '">' + dk + ' dk</em>';
  }
  /** Sadece metin güncelle: yeniden çizim/istek yok. */
  function tickElapsed() {
    var nodes = document.querySelectorAll('[data-elapsed]');
    for (var i = 0; i < nodes.length; i++) {
      var dk = gecenDk(Number(nodes[i].getAttribute('data-elapsed')));
      if (dk == null) continue;
      nodes[i].textContent = dk + ' dk';
      nodes[i].className = 'ela' + (dk >= 10 ? ' late' : '');
    }
  }

  function dayBounds(offset) {
    var now = new Date();
    var tr = new Date(now.getTime() + 3 * 3600 * 1000);
    var startUtc = Date.UTC(tr.getUTCFullYear(), tr.getUTCMonth(), tr.getUTCDate() - offset) / 1000 - 3 * 3600;
    return [startUtc, startUtc + 86400];
  }

  function renderGecmis() {
    var all = (S.history && S.history.items) || [];
    var adv = S.histAdv || {};
    var bounds = null;
    if (adv.when === 'today') bounds = dayBounds(0);
    else if (adv.when === 'yesterday') bounds = dayBounds(1);
    else if (adv.when === 'date' && adv.date) {
      var t0 = Math.floor(Date.parse(adv.date + 'T00:00:00+03:00') / 1000);
      bounds = [t0, t0 + 86400];
    } else if (!adv.when) {
      if (S.histDate) {
        var h0 = Math.floor(Date.parse(S.histDate + 'T00:00:00+03:00') / 1000);
        bounds = [h0, h0 + 86400];
      } else if (S.histRange !== 'all') {
        bounds = dayBounds(S.histRange === 'today' ? 0 : 1);
      }
    }
    var items = all.filter(function (p) {
      if (!bounds) return true;
      var t = p.cancelled_at || p.delivered_at || p.created_at || 0;
      return t >= bounds[0] && t < bounds[1];
    });
    var f = S.histAdv || {};
    items = items.filter(function (p) {
      if (f.status) {
        var st = String(p.status || '');
        if (f.status === 'teslim' && st !== 'Teslim edildi') return false;
        if (f.status === 'iptal' && st !== 'İptal edildi') return false;
        if (f.status === 'yolda' && !/Yolda|Kuryede/i.test(st)) return false;
      }
      if (f.pay === 'var' && p.payment_received !== true) return false;
      if (f.pay === 'yok' && p.payment_received !== false) return false;
      return true;
    });
    var main = $('mn');
    var htab = S.histTab || 'siparis';
    var hseg = '<div class="seg two" style="margin-bottom:8px">' +
      '<button data-ht="siparis" class="' + (htab === 'siparis' ? 'on' : '') + '">Siparişler</button>' +
      '<button data-ht="kazanc" class="' + (htab === 'kazanc' ? 'on' : '') + '">Kazanç</button></div>';
    if (htab === 'kazanc') {
      setHeader('Geçmiş', 'Kazanç');
      main.innerHTML = hseg + '<div id="kz-host"></div>';
      Array.prototype.forEach.call(main.querySelectorAll('[data-ht]'), function (b) {
        b.onclick = function () { S.histTab = b.getAttribute('data-ht'); render(); };
      });
      renderKazanc($('kz-host'));
      return;
    }
    setHeader('Geçmiş', items.length + ' kayıt');
    var advCount = (f.when ? 1 : 0) + (f.status ? 1 : 0) + (f.pay ? 1 : 0) + (f.grup ? 1 : 0);
    var bar = '<div class="filterbar"><button id="hf-open">⚙ Filtre' + (advCount ? ' (' + advCount + ')' : '') + '</button>' +
      (advCount ? '<button id="hf-clear">✕ Temizle</button>' : '') + '</div>';

    function satir(p) {
      return '<button class="prow" data-hopen="' + p.id + '"><span><b>#' + p.batch + '-' + p.number + ' · ' + esc(p.restaurant) + '</b>' +
        '<small>' + esc(p.region || '') + ' · ' + esc(p.status) + ' · ' + dt(p.delivered_at || p.cancelled_at) +
        (p.payment_received === true ? ' · ödeme alındı' : p.payment_received === false ? ' · ödeme alınmadı' : '') + '</small></span>' +
        '<em>' + (p.fee_tl == null ? '' : money(p.fee_tl)) + '</em></button>';
    }

    var body;
    if (!items.length) {
      body = '<div class="empty"><b>Kayıt yok</b>Bu filtrede tamamlanan/iptal edilen iş bulunmuyor.</div>';
    } else if (!f.grup) {
      body = '<div class="card">' + items.map(satir).join('') + '</div>';
    } else {
      var key = f.grup === 'region' ? 'region' : 'restaurant';
      var groups = {};
      items.forEach(function (p) { var k = p[key] || 'Belirtilmedi'; (groups[k] = groups[k] || []).push(p); });
      body = Object.keys(groups).sort().map(function (k) {
        return '<div class="ghead"><span class="gname">' + esc(k) + '</span>' +
          '<span class="gcount">' + groups[k].length + ' kayıt</span></div>' +
          '<div class="card">' + groups[k].map(satir).join('') + '</div>';
      }).join('');
    }

    main.innerHTML = hseg + bar + body;
    Array.prototype.forEach.call(main.querySelectorAll('[data-ht]'), function (b) {
      b.onclick = function () { S.histTab = b.getAttribute('data-ht'); render(); };
    });
    var hf = $('hf-open');
    if (hf) hf.onclick = histFiltreSheet;
    var hc = $('hf-clear');
    if (hc) hc.onclick = function () { S.histAdv = null; render(); };
    Array.prototype.forEach.call(main.querySelectorAll('[data-hopen]'), function (b) {
      b.onclick = function () {
        var p = items.filter(function (x) { return String(x.id) === b.getAttribute('data-hopen'); })[0];
        if (!p) return;
        var sh = UI.openSheet(pkgCard(p, { pay: true, closable: true }), { full: true, onClose: function () { render(); } });
        var cx2 = sh.querySelector('[data-close]');
        if (cx2) cx2.onclick = function () { UI.closeSheet(); };
        bindPkgActions(sh, [p]);
      };
    });
    $('cta').innerHTML = '';
    nav(courierTabs(), { havuz: S.pool ? S.pool.packages.length : 0 });
  }

  function histFiltreSheet() {
    var f = S.histAdv || {};
    var bugun = new Date();
    var sec = { when: f.when || '', date: f.date || bugun.toISOString().slice(0, 10), status: f.status || '', pay: f.pay || '', grup: f.grup || '' };
    var sh = UI.openSheet(
      '<div class="sheethead"><h2>Filtrele</h2><div class="shead-acts">' +
        '<button class="sheetc" id="hf-reset" title="Filtreyi temizle">↺</button>' +
        '<button class="sheetx" id="hf-x" title="Kapat">✕</button></div></div>' +
      '<div class="fld"><label>Zaman</label><div class="seg four">' +
        [['', 'Tümü'], ['today', 'Bugün'], ['yesterday', 'Dün'], ['date', 'Tarih seç']].map(function (x) {
          return '<button data-when="' + x[0] + '" class="' + (sec.when === x[0] ? 'on' : '') + '">' + x[1] + '</button>';
        }).join('') + '</div></div>' +
      '<div id="hf-date" style="display:' + (sec.when === 'date' ? 'block' : 'none') + '">' +
        '<div class="fld"><label>Tarih</label><input id="hf-date-in" type="date" value="' + esc(sec.date) + '"></div>' +
      '</div>' +
      '<div class="fld"><label>Durum</label><div class="seg two">' +
        [['', 'Tümü'], ['teslim', 'Teslim edildi'], ['iptal', 'İptal edildi']].map(function (x) {
          return '<button data-st="' + x[0] + '" class="' + (sec.status === x[0] ? 'on' : '') + '">' + x[1] + '</button>';
        }).join('') + '</div></div>' +
      '<div class="fld"><label>Ödeme durumu</label><div class="seg four">' +
        [['', 'Tümü'], ['var', 'Ödeme alındı'], ['yok', 'Ödeme alınmadı']].map(function (x) {
          return '<button data-pay="' + x[0] + '" class="' + (sec.pay === x[0] ? 'on' : '') + '">' + x[1] + '</button>';
        }).join('') + '</div></div>' +
      '<div class="fld"><label>Grupla</label><div class="seg four">' +
        [['', 'Yok'], ['region', 'Bölgeye'], ['restaurant', 'Restorana']].map(function (x) {
          return '<button data-grup="' + x[0] + '" class="' + (sec.grup === x[0] ? 'on' : '') + '">' + x[1] + '</button>';
        }).join('') + '</div></div>' +
      '<button class="p" id="hf-apply" style="width:100%">Filtrele</button>');
    sh.querySelector('#hf-x').onclick = function () { UI.closeSheet(); };
    Array.prototype.forEach.call(sh.querySelectorAll('[data-when],[data-st],[data-pay],[data-grup]'), function (b) {
      b.onclick = function () {
        var grup = b.parentElement;
        var attr = b.hasAttribute('data-when') ? 'data-when' : b.hasAttribute('data-st') ? 'data-st'
          : b.hasAttribute('data-pay') ? 'data-pay' : 'data-grup';
        var v = b.getAttribute(attr);
        if (attr === 'data-when') {
          sec.when = v;
          sh.querySelector('#hf-date').style.display = v === 'date' ? 'block' : 'none';
        } else if (attr === 'data-st') sec.status = v;
        else if (attr === 'data-pay') sec.pay = v;
        else sec.grup = v;
        Array.prototype.forEach.call(grup.children, function (x) { x.classList.remove('on'); });
        b.classList.add('on');
      };
    });
    sh.querySelector('#hf-reset').onclick = function () { S.histAdv = null; UI.closeSheet(); render(); };
    sh.querySelector('#hf-apply').onclick = function () {
      var d = sh.querySelector('#hf-date-in');
      var tarih = d ? d.value : '';
      if (sec.when === 'date' && !tarih) { UI.toast('Tarih seçin', 'error'); return; }
      S.histAdv = { when: sec.when, date: sec.when === 'date' ? tarih : '', status: sec.status, pay: sec.pay, grup: sec.grup };
      UI.closeSheet(); render();
    };
  }

  function renderKazanc(host) {
    var e = S.earnings || { total_tl: 0, count: 0, total_km: 0 };
    var hedef = host || $('mn');
    if (!host) setHeader('Kazançlarım', e.period || '');
    if (!S.kazancAdv) {
      S.kazancAdv = {
        when: S.kazancDate ? 'date' : (S.kazancRange === 'all' ? '' : S.kazancRange),
        date: S.kazancDate || '',
        pay: S.kazancPaid === 'paid' ? 'paid' : S.kazancPaid === 'unpaid' ? 'unpaid' : 'all',
      };
    }
    var f = S.kazancAdv;
    var aktif = (f.when ? 1 : 0) + (f.pay !== 'all' ? 1 : 0);

    var kartlar = '<div class="krow">' +
      '<div class="big"><span>Toplam hakediş</span><div>' + money(e.total_tl) + '</div></div>' +
      '<div class="big"><span>Teslim paket</span><div>' + (e.count || 0) + '</div></div>' +
      '<div class="big"><span>Toplam km</span><div>' + (Math.round((e.total_km || 0) * 10) / 10) + '</div></div>' +
    '</div>' +
    ((e.iptal_adet || 0) > 0
      ? '<div class="rp-note" style="margin-top:6px">İptal hakedişi <b>' + e.iptal_adet +
        '</b> paket · <b>' + money(e.iptal_tl || 0) + '</b></div>' : '');

    var bar = '<div class="filterbar" style="margin-top:10px"><button id="kf-open">⚙ Filtre' + (aktif ? ' (' + aktif + ')' : '') + '</button>' +
      (aktif ? '<button id="kf-clear">✕ Temizle</button>' : '') + '</div>';

    var items = (e.items || []).filter(function (p) {
      if (f.pay === 'paid') return p.payment_received === true;
      if (f.pay === 'unpaid') return p.payment_received !== true;
      return true;
    });
    var listHtml = items.length ? '<div class="card">' + items.map(function (p) {
      return '<button class="prow" data-kopen="' + p.id + '"><span><b>#' + p.batch + '-' + p.number + ' · ' + esc(p.restaurant) + '</b>' +
        '<small>' + esc(p.region || '') + ' · ' + dt(p.delivered_at || p.cancelled_at) +
        (p.delivered_at ? '' : ' · iptal hakedişi') + ' · ' +
        (p.payment_received === true ? 'ödeme alındı' : p.payment_received === false ? 'ödeme alınmadı' : 'ödeme —') + '</small></span>' +
        '<em>' + (p.fee_tl == null ? '' : money(p.fee_tl)) + '</em></button>';
    }).join('') + '</div>' : '<div class="empty">Bu dönemde paket yok.</div>';

    hedef.innerHTML = kartlar + bar + listHtml;

    var kf = hedef.querySelector('#kf-open');
    if (kf) kf.onclick = function () { kazancFiltreSheet(host); };
    var kc = hedef.querySelector('#kf-clear');
    if (kc) kc.onclick = function () {
      S.kazancAdv = { when: '', date: '', pay: 'all' };
      S.kazancRange = 'all'; S.kazancDate = ''; S.kazancPaid = 'all';
      loadKazanc();
    };
    Array.prototype.forEach.call(hedef.querySelectorAll('[data-kopen]'), function (b) {
      b.onclick = function () {
        var p = (e.items || []).filter(function (x) { return String(x.id) === b.getAttribute('data-kopen'); })[0];
        if (!p) return;
        var kapat = function () { host ? renderGecmis() : renderKazanc(); };
        var sh = UI.openSheet(pkgCard(p, { pay: true, closable: true }), { full: true, onClose: kapat });
        var cx3 = sh.querySelector('[data-close]');
        if (cx3) cx3.onclick = function () { UI.closeSheet(); };
        bindPkgActions(sh, [p]);
      };
    });
    $('cta').innerHTML = '';
    if (!host) nav(courierTabs(), { havuz: S.pool ? S.pool.packages.length : 0 });
  }

  function kazancFiltreSheet(host) {
    var f = S.kazancAdv || {};
    var bugun = new Date();
    var sec = { when: f.when || '', date: f.date || bugun.toISOString().slice(0, 10), pay: f.pay || 'all' };
    var sh = UI.openSheet(
      '<div class="sheethead"><h2>Filtrele</h2><div class="shead-acts">' +
        '<button class="sheetc" id="kf-reset" title="Filtreyi temizle">↺</button>' +
        '<button class="sheetx" id="kf-x" title="Kapat">✕</button></div></div>' +
      '<div class="fld"><label>Zaman</label><div class="seg four">' +
        [['', 'Tümü'], ['today', 'Bugün'], ['yesterday', 'Dün'], ['date', 'Tarih seç']].map(function (x) {
          return '<button data-when="' + x[0] + '" class="' + (sec.when === x[0] ? 'on' : '') + '">' + x[1] + '</button>';
        }).join('') + '</div></div>' +
      '<div id="kf-date" style="display:' + (sec.when === 'date' ? 'block' : 'none') + '">' +
        '<div class="fld"><label>Tarih</label><input id="kf-date-in" type="date" value="' + esc(sec.date) + '"></div>' +
      '</div>' +
      '<div class="fld"><label>Ödeme durumu</label><div class="seg four">' +
        [['all', 'Tümü'], ['paid', 'Ödeme alındı'], ['unpaid', 'Ödeme alınmadı']].map(function (x) {
          return '<button data-pay="' + x[0] + '" class="' + (sec.pay === x[0] ? 'on' : '') + '">' + x[1] + '</button>';
        }).join('') + '</div></div>' +
      '<button class="p" id="kf-apply" style="width:100%">Filtrele</button>');

    sh.querySelector('#kf-x').onclick = function () { UI.closeSheet(); };
    sh.querySelector('#kf-reset').onclick = function () {
      S.kazancAdv = { when: '', date: '', pay: 'all' };
      S.kazancRange = 'all'; S.kazancDate = ''; S.kazancPaid = 'all';
      UI.closeSheet(); loadKazanc();
    };
    Array.prototype.forEach.call(sh.querySelectorAll('[data-when],[data-pay]'), function (b) {
      b.onclick = function () {
        var grup = b.parentElement;
        var attr = b.hasAttribute('data-when') ? 'data-when' : 'data-pay';
        var v = b.getAttribute(attr);
        if (attr === 'data-when') {
          sec.when = v;
          sh.querySelector('#kf-date').style.display = v === 'date' ? 'block' : 'none';
        } else sec.pay = v;
        Array.prototype.forEach.call(grup.children, function (x) { x.classList.remove('on'); });
        b.classList.add('on');
      };
    });
    sh.querySelector('#kf-apply').onclick = function () {
      var d = sh.querySelector('#kf-date-in');
      var tarih = d ? d.value : '';
      if (sec.when === 'date' && !tarih) { UI.toast('Tarih seçin', 'error'); return; }
      S.kazancAdv = { when: sec.when, date: sec.when === 'date' ? tarih : '', pay: sec.pay };
      S.kazancPaid = sec.pay === 'paid' ? 'paid' : sec.pay === 'unpaid' ? 'unpaid' : 'all';
      if (sec.when === 'date') { S.kazancDate = tarih; S.kazancRange = 'today'; }
      else { S.kazancDate = ''; S.kazancRange = sec.when === '' ? 'all' : sec.when; }
      UI.closeSheet(); loadKazanc();
    };
  }

  function loadKazanc() {
    API.kazanc(S.kazancRange, S.kazancDate).then(function (r) {
      S.earnings = r;
      if (S.tab === 'gecmis' && S.histTab === 'kazanc') { renderGecmis(); return; }
      renderKazanc();
    }).catch(function () {});
  }

  /* ---------------- KM / İPTAL / AKTAR ---------------- */
  function kuryeNotSheet(p, geriDon) {
    if (!p) return;
    var sh = UI.openSheet(
      '<h2>Kurye notu · #' + p.batch + '-' + p.number + '</h2>' +
      '<p>Ambalaj, gecikme, adres gibi durumları yazın. Restoran ve yönetici görür.</p>' +
      '<div class="notebox cnote"><textarea id="cn" rows="3" placeholder="Ör. ambalaj zayıf, geç teslim olabilir…">' + esc(p.courier_note || '') + '</textarea></div>' +
      '<div class="err" id="cn-err"></div>' +
      '<button class="p" id="cn-save" style="width:100%">Kaydet</button>' +
      '<button class="d" id="cn-back" style="width:100%;margin-top:6px">Vazgeç</button>');
    sh.querySelector('#cn-back').onclick = function () {
      UI.closeSheet();
      if (geriDon) setTimeout(geriDon, 120); else render();
    };
    sh.querySelector('#cn-save').onclick = function () {
      var v = (sh.querySelector('#cn').value || '').trim();
      eylem('not', { id: p.id, note: v }).then(function () {
        var yeni = v || null;
        p.courier_note = yeni;
        [S.mine && S.mine.packages, S.pool && S.pool.packages, S.history && S.history.items].forEach(function (liste) {
          (liste || []).forEach(function (x) { if (x.id === p.id) x.courier_note = yeni; });
        });
        UI.closeSheet();
        UI.toast('Not kaydedildi', 'success');
        if (geriDon) setTimeout(geriDon, 120); else refresh(true);
      }).catch(function (e) { sh.querySelector('#cn-err').textContent = e.message || 'Kaydedilemedi'; });
    };
  }

  function kmSheet(p) {
    if (!p) return;
    S.kmPending = true;
    var base = (S.session && S.session.settings) ? S.session.settings : {};
    var tariff = base.tariff || [120, 150, 190, 240, 300, 370, 450, 540, 640];
    var duzenle = !!p.picked_up_at;
    var sh = UI.openSheet(
      '<h2>' + (duzenle ? 'Kilometreyi düzenle' : 'Teslim aldım') + ' · #' + p.batch + '-' + p.number + '</h2>' +
      '<p>Teslimat mesafesini kilometre olarak girin. Teslim edilene kadar değiştirilebilir.</p>' +
      '<input id="kmin" type="number" inputmode="decimal" step="0.1" min="0" placeholder="Örn. 3,5" value="' +
        (duzenle && p.distance_km != null ? String(p.distance_km).replace('.', ',') : '') + '">' +
      '<div class="notebox cnote" style="margin-top:10px"><small>📝 Kurye notu (opsiyonel)</small>' +
        '<textarea id="knote" rows="2" placeholder="Ör. ambalaj zayıf, geç teslim olabilir, adres tarifi…"></textarea>' +
        '<div class="note" style="margin-top:4px">Yazdığınız not restoran ve yönetici kartında da görünür.</div></div>' +
      '<div class="err" id="kerr"></div><div id="kpv"></div>' +
      '<button class="p" id="kok">' + (duzenle ? 'Güncelle' : 'Onayla') + '</button>' +
      '<button class="d" id="kback">Vazgeç</button>',
      { onClose: function () { S.kmPending = false; render(); } }
    );
    var input = sh.querySelector('#kmin');
    var err = sh.querySelector('#kerr');
    var pv = sh.querySelector('#kpv');
    function calc() {
      err.textContent = '';
      var v = parseFloat(String(input.value).replace(',', '.'));
      if (!(v > 0)) { pv.innerHTML = ''; return; }
      var uyari = v > 10
        ? '<p class="pk-warn" style="margin:6px 0 0">10 km üzeri: bölge teslimat çapı 10 km. Ek ücret uygulanır; operasyon uygun görmezse sipariş kabul edilmeyebilir.</p>'
        : '';
      pv.innerHTML = '<p>Bu paketten alacağınız: <b>' + API.feePreview(tariff, v, base.extra_per_km) + '</b></p>' + uyari;
    }
    input.oninput = calc;
    if (duzenle) calc();
    sh.querySelector('#kback').onclick = function () { UI.closeSheet(); };
    sh.querySelector('#kok').onclick = function () {
      var v = parseFloat(String(input.value).replace(',', '.'));
      if (!(v > 0)) { err.textContent = 'Geçerli bir kilometre girin'; return; }
      var knote = ($('knote') && $('knote').value ? $('knote').value : '').trim();
      eylem('km', { id: p.id, km: v, note: knote }).then(function (r) {
        if (r && r.queued) { UI.closeSheet(); S.kmPending = false; render(); return; }
        // Anında yerel güncelleme: sayfa yenilemeden tutar/mesafe görünsün
        var satir = ((S.mine && S.mine.packages) || []).filter(function (x) { return x.id === p.id; })[0];
        if (satir && r && !r.queued) {
          satir.distance_km = r.distance_km;
          satir.fee_tl = r.fee_tl;
          satir.picked_up_at = r.picked_up_at || satir.picked_up_at;
          satir.status = 'Kuryede / Yolda';
        }
        UI.closeSheet();
        S.kmPending = false;
        S.damga = '';                                  // yoklamayı zorla tazele
        if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
        UI.toast((duzenle ? 'Kilometre güncellendi: ' : 'Kazanç hesaplandı: ') + money(r.fee_tl), 'success');
        render();                                      // ekran hemen tazelenir
        refresh(true);
      }).catch(function (e) { err.textContent = e.message || 'Kaydedilemedi'; });
    };
    setTimeout(function () { input.focus(); }, 60);
  }

  function cancelSheet(p) {
    if (!p) return;
    var reasons = (S.session && S.session.settings && S.session.settings.reasons) ||
      ['Müşteri iptal etti', 'Adres yanlış', 'Restoran kapandı', 'Gecikme', 'Paket hasarlı', 'Müşteriye ulaşılamadı', 'Diğer'];
    var sh = UI.openSheet(
      '<h2>İptal gerekçesi · #' + p.batch + '-' + p.number + '</h2>' +
      '<p>Bir gerekçe seçin. İptal kuralı sunucuda uygulanır.</p>' +
      reasons.map(function (r, i) { return '<button class="opt" data-n="' + i + '">' + esc(r) + '</button>'; }).join(''),
      { onClose: function () { render(); } }
    );
    Array.prototype.forEach.call(sh.querySelectorAll('button[data-n]'), function (b) {
      b.onclick = function () {
        var reason = reasons[Number(b.getAttribute('data-n'))];
        eylem('iptal', { id: p.id, reason: reason }).then(function (r) {
          UI.closeSheet();
          if (r && r.queued) { render(); return; }
          if (r.fee_tl) UI.toast('İptal edildi · hakedişiniz: ' + money(r.fee_tl), 'success');
          else UI.toast('Sipariş iptal edildi · hakediş yok', 'success');
          refresh(true);
        }).catch(function (e) { UI.toast(e.message || 'İşlem başarısız', 'error'); });
      };
    });
  }

  function confirmSheet(text, onYes) {
    var sh = UI.openSheet('<h2>Onay</h2><p>' + text + '</p>' +
      '<button class="p" id="cf-ok">Evet, onaylıyorum</button>' +
      '<button class="d" id="cf-no">Vazgeç</button>');
    sh.querySelector('#cf-no').onclick = function () { UI.closeSheet(); };
    sh.querySelector('#cf-ok').onclick = function () { sh.querySelector('#cf-ok').disabled = true; onYes(); };
    return sh;
  }

  function transferSheet(p) {
    if (!p) return;
    var count = (S.mine && S.mine.packages) ? S.mine.packages.length : 1;
    var sh = UI.openSheet(
      '<h2>Aktar · #' + p.batch + '-' + p.number + '</h2>' +
      '<p>Paketi havuza bırakabilir veya uygun bir kuryeye teklif edebilirsiniz.</p>' +
      '<button class="p" id="tr-pool">Bu paketi havuza ver</button>' +
      '<button class="p" id="tr-cour" style="margin-top:8px">Bu paketi kuryeye aktar</button>' +
      (count > 1 ? '<button class="p" id="tr-allpool" style="margin-top:8px">Tümünü havuza aktar (' + count + ')</button>' +
        '<button class="p" id="tr-allcour" style="margin-top:8px">Tümünü kuryeye aktar (' + count + ')</button>' : '') +
      '<button class="d" id="tr-no">Vazgeç</button>',
      { onClose: function () { render(); } }
    );
    sh.querySelector('#tr-no').onclick = function () { UI.closeSheet(); };
    sh.querySelector('#tr-pool').onclick = function () {
      confirmSheet('#' + p.batch + '-' + p.number + ' paketi havuza geri verilsin mi?', function () {
        API.aktar(p.id, { hedef: 'havuz' }).then(function () {
          UI.closeSheet(); UI.toast('Paket havuza geri verildi', 'success'); refresh(true);
        }).catch(function (e) { UI.toast(e.message || 'İşlem başarısız', 'error'); });
      });
    };
    var allPool = sh.querySelector('#tr-allpool'); if (allPool) allPool.onclick = function () {
      confirmSheet('Üzerinizdeki ' + count + ' paketin tamamı havuza verilsin mi?', function () {
        API.aktarTumu({ hedef: 'havuz' }).then(function (r) {
          UI.closeSheet(); UI.toast(r.message || 'Havuza aktarıldı', 'success'); refresh(true);
        }).catch(function (e) { UI.toast(e.message || 'Aktarılamadı', 'error'); });
      });
    };
    var allCour = sh.querySelector('#tr-allcour'); if (allCour) allCour.onclick = function () {
      API.aktarimKuryeler().then(function (r) {
        var list = r.couriers || [];
        if (!list.length) { UI.toast('Aktarım için uygun kurye yok', 'error'); return; }
        UI.closeSheet();
        var sh3 = UI.openSheet('<h2>Tümünü aktar · kurye seç</h2>' + list.map(function (c) {
          return '<button class="opt" data-ac="' + c.id + '">' + esc(c.name) + '</button>';
        }).join(''), { onClose: function () { render(); } });
        Array.prototype.forEach.call(sh3.querySelectorAll('[data-ac]'), function (b) {
          b.onclick = function () {
            var cname = b.innerText;
            confirmSheet('Üzerinizdeki ' + count + ' paketin tamamı <b>' + esc(cname) + '</b> kuryesine aktarılsın mı?', function () {
              API.aktarTumu({ hedef: 'kurye', courier_id: Number(b.getAttribute('data-ac')) }).then(function (r) {
                UI.closeSheet(); UI.toast(r.message || 'Teklif gönderildi', 'success'); refresh(true);
              }).catch(function (e) { UI.toast(e.message || 'Aktarılamadı', 'error'); });
            });
          };
        });
      }).catch(function (e) { UI.toast(e.message || 'Kurye listesi alınamadı', 'error'); });
    };
    sh.querySelector('#tr-cour').onclick = function () {
      API.aktarimKuryeler().then(function (r) {
        var list = r.couriers || [];
        if (!list.length) { UI.toast('Aktarım için uygun kurye yok', 'error'); return; }
        UI.closeSheet();
        var sh2 = UI.openSheet('<h2>Kurye seç · #' + p.batch + '-' + p.number + '</h2>' +
          list.map(function (c) { return '<button class="opt" data-c="' + c.id + '">' + esc(c.name) + '</button>'; }).join(''),
          { onClose: function () { render(); } });
        Array.prototype.forEach.call(sh2.querySelectorAll('[data-c]'), function (b) {
          b.onclick = function () {
            var cname = b.innerText;
            confirmSheet('#' + p.batch + '-' + p.number + ' paketi <b>' + esc(cname) + '</b> kuryesine aktarılsın mı?', function () {
              API.aktar(p.id, { hedef: 'kurye', courier_id: Number(b.getAttribute('data-c')) }).then(function (r) {
                UI.closeSheet(); UI.toast(r.message || 'Teklif gönderildi', 'success'); refresh(true);
              }).catch(function (e) { UI.toast(e.message || 'Aktarılamadı', 'error'); });
            });
          };
        });
      }).catch(function (e) { UI.toast(e.message || 'Kurye listesi alınamadı', 'error'); });
    };
  }

  /** QR (yerel kütüphane, dış servis yok). SVG döner; kütüphane yoksa null. */
  function qrSvg(metin, boyut) {
    try {
      if (typeof qrcode !== 'function') return null;
      var q = qrcode(0, 'M');
      q.addData(metin);
      q.make();
      return q.createSvgTag({ cellSize: 4, margin: 4, scalable: true });
    } catch (e) { return null; }
  }

  /** Liste seçimi: native <select> yerine dokunmatik güvenli pencere. */
  function secimSheet(baslik, secenekler, secili, cb) {
    var sh = UI.openSheet(
      '<h2>' + esc(baslik) + '</h2>' +
      '<div class="picklist">' + secenekler.map(function (x) {
        var deger = (x && typeof x === 'object') ? x.value : x;
        var ad = (x && typeof x === 'object') ? x.label : x;
        var on = String(secili || '') === String(deger) ? ' on' : '';
        return '<button class="pick' + on + '" data-v="' + esc(deger) + '">' + esc(ad) + '<em>✓</em></button>';
      }).join('') + '</div>' +
      '<button class="g" id="pick-x" style="margin-top:8px">Vazgeç</button>');
    Array.prototype.forEach.call(sh.querySelectorAll('.pick'), function (b) {
      b.onclick = function () { UI.closeSheet(); cb(b.getAttribute('data-v')); };
    });
    sh.querySelector('#pick-x').onclick = function () { UI.closeSheet(); };
  }

  /* ---------------- RESTORAN ---------------- */
  /** Ödeme tipi → çip sınıfı (renk kodu tek yerde). */
  function odemeSinif(payment) {
    var p = String(payment || '').toLocaleLowerCase('tr');
    if (p.indexOf('nakit') >= 0) return 'nakit';
    if (p.indexOf('kart') >= 0) return 'kart';
    if (p.indexOf('online') >= 0) return 'online';
    if (p.indexOf('çek') >= 0 || p.indexOf('cek') >= 0) return 'cek';
    return 'diger';
  }

  function renderTalep() {
    setHeader('Sipariş Ekle', '');
    var main = $('mn');
    var st = (S.session && S.session.settings) || {};
    var regions = st.regions || [];
    var payments = st.payments || ODemeTipleri;
    if (!S.reqDraft) S.reqDraft = { region: '', payment: '', note: '' };
    if (!S.qrDraft) S.qrDraft = { region: '', payment: '', note: '' };
    var mod = S.reqMode === 'qr' ? 'qr' : 'siparis';

    var sekme = '<div class="seg two" style="margin-bottom:10px">' +
      '<button data-rm="siparis" class="' + (mod === 'siparis' ? 'on' : '') + '">Sipariş Ekle</button>' +
      '<button data-rm="qr" class="' + (mod === 'qr' ? 'on' : '') + '">QR ile Ekle</button></div>';

    if (mod === 'qr') { renderQrTalep(sekme, regions, payments); return; }

    var d = S.reqDraft;
    var rows = S.reqItems.map(function (it, i) {
      return '<div class="rqrow" data-row="' + i + '">' +
        '<div class="rq-main">' +
          '<span class="rq-chip bol">' + esc(it.region || 'Bölge yok') + '</span>' +
          '<span class="rq-chip od ' + odemeSinif(it.payment) + '">' + esc(it.payment || 'Ödeme yok') + '</span>' +
          '<button class="rq-del" data-del="' + i + '" title="Kaldır" aria-label="Kaldır">✕</button>' +
        '</div>' +
        (it.note ? '<div class="rq-note">⚡ ' + esc(it.note) + '</div>' : '') +
      '</div>';
    }).join('');
    main.innerHTML = sekme +
      '<div class="card addcard">' +
        '<div class="cform">' +
          '<div class="crow"><label>Bölge</label>' +
            '<button class="csel" id="ar">' + esc(d.region || '— seçin —') + '<i>▾</i></button></div>' +
          '<div class="crow"><label>Ödeme tipi</label>' +
            '<button class="csel" id="ap">' + esc(d.payment || '— seçin —') + '<i>▾</i></button></div>' +
          '<div class="cnote"><label>Not (opsiyonel)</label>' +
            '<input id="an" placeholder="Siparişe özel not (kurye görür)" value="' + esc(d.note || '') + '"></div>' +
        '</div>' +
        '<button class="p addbtn" id="addbtn">＋ Paket Ekle</button>' +
      '</div>' +
      '<div class="reqlist">' + (rows || '<p class="note" style="margin:4px 0">Listeniz boş. Bölge ve ödeme seçip “Paket Ekle”ye basın.</p>') + '</div>' +
      '<p class="hint" style="margin:6px 0 10px">Satıra dokunun: bölge/ödeme/not düzenleyin. Gönderince paket havuza düşer.</p>';

    Array.prototype.forEach.call(main.querySelectorAll('[data-rm]'), function (b) {
      b.onclick = function () { S.reqMode = b.getAttribute('data-rm'); render(); };
    });
    main.querySelector('#ar').onclick = function () {
      secimSheet('Bölge', regions, S.reqDraft.region, function (v) { S.reqDraft.region = v; render(); });
    };
    main.querySelector('#ap').onclick = function () {
      secimSheet('Ödeme tipi', payments, S.reqDraft.payment, function (v) { S.reqDraft.payment = v; render(); });
    };
    main.querySelector('#an').oninput = function (e) { S.reqDraft.note = e.target.value; };
    main.querySelector('#addbtn').onclick = function () {
      if (S.reqItems.length >= 10) { UI.toast('En fazla 10 paket eklenebilir', 'error'); return; }
      S.reqItems.push({ region: S.reqDraft.region, payment: S.reqDraft.payment, note: (S.reqDraft.note || '').trim() });
      S.reqDraft = { region: '', payment: '', note: '' };
      render();
    };
    Array.prototype.forEach.call(main.querySelectorAll('[data-del]'), function (b) {
      b.onclick = function (ev) {
        ev.stopPropagation();
        S.reqItems.splice(Number(b.getAttribute('data-del')), 1);
        render();
      };
    });
    Array.prototype.forEach.call(main.querySelectorAll('[data-row]'), function (b) {
      b.onclick = function () { reqItemSheet(Number(b.getAttribute('data-row')), regions, payments); };
    });
    $('cta').innerHTML = '<button class="p" id="req-send"' + (S.reqItems.length ? '' : ' disabled') + '>Talebi Gönder' +
      (S.reqItems.length ? ' (' + S.reqItems.length + ')' : '') + '</button>';
    var cs = $('req-send');
    if (cs) cs.onclick = function () {
      if (!S.reqItems.length) { UI.toast('Önce paket ekleyin', 'error'); return; }
      cs.disabled = true;
      API.talepVer(S.reqItems).then(function (r) {
        S.reqItems = [];
        S.reqDraft = { region: '', payment: '', note: '' };
        UI.toast('Talep #' + r.req_no + ' · ' + r.count + ' paket havuza atıldı', 'success');
        S.tab = 'paketlerim';
        S.restFilter = 'open';
        refresh(true);
      }).catch(function (e) { cs.disabled = false; UI.toast(e.message || 'Gönderilemedi', 'error'); });
    };
    nav(restaurantTabs(), {});
  }

  /** "QR ile Ekle" sekmesi: bölge + ödeme → QR oluştur → kurye okutup paketi kendisi alır. */
  function renderQrTalep(sekme, regions, payments) {
    var main = $('mn');
    var d = S.qrDraft;
    main.innerHTML = sekme +
      '<div class="card addcard">' +
        '<div class="prow"><label>Bölge</label>' +
          '<button class="pbtn" id="qr-ar">' + esc(d.region || '— seçin —') + '<i>▾</i></button></div>' +
        '<div class="prow"><label>Ödeme tipi</label>' +
          '<button class="pbtn" id="qr-ap">' + esc(d.payment || '— seçin —') + '<i>▾</i></button></div>' +
        '<div class="fld"><label>Not (opsiyonel)</label><textarea id="qr-an" rows="2" placeholder="Siparişe özel not (kurye görür)">' + esc(d.note || '') + '</textarea></div>' +
      '</div>' +
      '<p class="hint" style="margin:6px 0 10px">QR oluşturun; kurye kendi telefonuyla okutup (veya kodu girerek) paketi üzerine alır. ' +
        'Restoranın Paketlerim listesine düşer, kuryenin Açık Paketlerine eklenir.</p>';

    Array.prototype.forEach.call(main.querySelectorAll('[data-rm]'), function (b) {
      b.onclick = function () { S.reqMode = b.getAttribute('data-rm'); render(); };
    });
    main.querySelector('#qr-ar').onclick = function () {
      secimSheet('Bölge', regions, S.qrDraft.region, function (v) { S.qrDraft.region = v; render(); });
    };
    main.querySelector('#qr-ap').onclick = function () {
      secimSheet('Ödeme tipi', payments, S.qrDraft.payment, function (v) { S.qrDraft.payment = v; render(); });
    };
    main.querySelector('#qr-an').oninput = function (e) { S.qrDraft.note = e.target.value; };

    $('cta').innerHTML = '<button class="p" id="qr-olustur">QR Oluştur</button>';
    var btn = $('qr-olustur');
    btn.onclick = function () {
      btn.disabled = true;
      API.atamaAc({
        region: S.qrDraft.region || '', payment: S.qrDraft.payment || '', note: (S.qrDraft.note || '').trim(),
      }).then(function (r) {
        btn.disabled = false;
        S.qrDraft = { region: '', payment: '', note: '' };
        atamaKodSheet({ claim_id: r.claim_id, code: r.code, qr_link: r.qr_link });
      }).catch(function (e) {
        btn.disabled = false;
        UI.toast(e.message || 'QR oluşturulamadı', 'error');
      });
    };
    nav(restaurantTabs(), {});
  }

  /** Sipariş satırı seçenekleri: bölge · ödeme · kurye · not (popup). */
  function reqItemSheet(i, regions, payments) {
    var it = S.reqItems[i];
    if (!it) return;
    var sh = UI.openSheet(
      '<h2>Sipariş #' + (i + 1) + '</h2>' +
      '<div class="fld"><label>Bölge</label><button class="pbtn w" id="er">' + esc(it.region || '— seçin —') + '<i>▾</i></button></div>' +
      '<div class="fld"><label>Ödeme</label><button class="pbtn w" id="ep">' + esc(it.payment || '— seçin —') + '<i>▾</i></button></div>' +
      '<div class="fld"><label>Not</label><textarea id="en" rows="2" placeholder="Siparişe özel not (kurye görür)">' + esc(it.note || '') + '</textarea></div>' +
      '<button class="p" id="esave">Kaydet</button><button class="d" id="edel">Sil</button><button class="g" id="ecancel">Vazgeç</button>');

    sh.querySelector('#er').onclick = function () {
      UI.closeSheet();
      secimSheet('Bölge', regions, it.region, function (v) { it.region = v; reqItemSheet(i, regions, payments); });
    };
    sh.querySelector('#ep').onclick = function () {
      UI.closeSheet();
      secimSheet('Ödeme', payments, it.payment, function (v) { it.payment = v; reqItemSheet(i, regions, payments); });
    };
    sh.querySelector('#esave').onclick = function () {
      it.note = (sh.querySelector('#en').value || '').trim();
      S.reqItems[i] = it;
      UI.closeSheet();
      render();
    };
    sh.querySelector('#edel').onclick = function () {
      S.reqItems.splice(i, 1);
      UI.closeSheet();
      render();
    };
    sh.querySelector('#ecancel').onclick = function () { UI.closeSheet(); };
  }

  /** Restoran: QR + yedek PIN ekranı — kurye QR'ı okutur veya kodu girer. */
  function atamaKodSheet(claim) {
    var kod = claim && claim.code ? claim.code : '';
    var link = claim && claim.qr_link ? claim.qr_link : '';
    var qr = link ? qrSvg(link, 220) : null;
    var zaman = null;
    var sayac = null;

    var temizle = function () {
      if (zaman) { clearInterval(zaman); zaman = null; }
      if (sayac) { clearInterval(sayac); sayac = null; }
    };

    var sh = UI.openSheet(
      '<h2>Kurye onayı</h2>' +
      (qr
        ? '<p id="ak-durum">Kurye QR’ı <b>kendi telefonuyla okutup</b> paketi alır — size seçim yapmak kalmaz.</p>' +
          '<div class="qrzon">' + qr + '</div>'
        : '<p id="ak-durum">Kurye kodu uygulamasına girerek paketi alır.</p>') +
      '<div id="ak-okundu" hidden class="ak-okundu">' +
        '<b>✔ Kurye kabul etti</b>' +
        '<small>Ekranın kapanmasına kalan süre: <b id="ak-sayac">5</b></small>' +
      '</div>' +
      '<p class="note" style="text-align:center;margin-top:-4px" id="ak-ipucu">QR okutamazsa: kurye uygulamasında “Kod ile al”a basıp aşağıdaki kodu girer.</p>' +
      (kod ? '<div class="kodbox"><small>Kurye kodu (uygulamasına girecek)</small><b>' + esc(kod) + '</b></div>' : '') +
      '<button class="p" id="ak-tamam">Tamam</button>' +
      '<button class="g" id="ak-iptal" style="margin-top:6px">QR’ı iptal et</button>',
      { onClose: function () { temizle(); } });

    sh.querySelector('#ak-tamam').onclick = function () { temizle(); UI.closeSheet(); refresh(true); };

    var kapatVeListeye = function () {
      temizle();
      UI.closeSheet();
      UI.toast('Kurye paketi aldı · Paketlerim’e eklendi', 'success');
      S.tab = 'paketlerim';
      S.restFilter = 'open';
      refresh(true);
    };

    // Kurye kabul etti mi? 2 sn'de bir bak (ekran açıkken)
    var kabulSonrasi = false;
    var kabulEdildi = function (d) {
      temizle();
      kabulSonrasi = true;
      var ok = sh.querySelector('#ak-okundu');
      if (ok) ok.hidden = false;
      var durum = sh.querySelector('#ak-durum');
      if (durum) durum.hidden = true;
      // (Tasarım gereği kod kutusu ve “QR’ı iptal et” görünür kalır)
      var ipt = sh.querySelector('#ak-iptal');
      if (ipt) ipt.textContent = 'Kapat';
      var kalan = 5;
      var el = sh.querySelector('#ak-sayac');
      if (el) el.textContent = String(kalan);
      sayac = setInterval(function () {
        kalan--;
        var e2 = document.querySelector('#ak-sayac');
        if (e2) e2.textContent = String(Math.max(0, kalan));
        if (kalan <= 0) kapatVeListeye();
      }, 1000);
      if (d && d.courier_name) {
        var n = sh.querySelector('#ak-okundu b');
        if (n) n.textContent = '✔ ' + d.courier_name + ' kabul etti';
      }
    };

    if (claim && claim.claim_id) {
      zaman = setInterval(function () {
        if (!document.querySelector('#ov .sh')) { temizle(); return; }
        API.atamaDurum(claim.claim_id).then(function (d) {
          if (d && d.state === 'done') kabulEdildi(d);
        }).catch(function () {});
      }, 2000);
    }

    sh.querySelector('#ak-iptal').onclick = function () {
      if (kabulSonrasi) { temizle(); UI.closeSheet(); refresh(true); return; }
      if (!claim || !claim.claim_id) { temizle(); UI.closeSheet(); return; }
      API.atamaIptal(claim.claim_id).then(function () {
        temizle();
        var geri = (S.bekleyenSatirlar || {})[claim.claim_id];
        if (geri) {
          delete S.bekleyenSatirlar[claim.claim_id];
          S.reqItems.push(geri);
          UI.closeSheet();
          UI.toast('QR iptal edildi · satır listeye geri eklendi', 'success');
          S.tab = 'talep';
          render();
          return;
        }
        UI.closeSheet();
        UI.toast('QR iptal edildi', 'success');
        refresh(true);
      }).catch(function (e) { UI.toast(e.message || 'İptal edilemedi', 'error'); });
    };
  }

  // ---- Rapor aralıkları (filtre sheet) ----
  var RP_ARALIKLAR = [['today', 'Bugün'], ['week', 'Bu hafta'], ['month', 'Bu ay'],
                      ['all', 'Tüm zamanlar'], ['custom', 'Aralık seç']];
  var RP_ARALIK_ETIKET = { today: 'Bugün', week: 'Bu hafta', month: 'Bu ay', all: 'Tüm zamanlar' };

  function rpAralik() {                       // varsayılan: tüm zamanlar
    if (!S.raporAralik) S.raporAralik = { range: 'all', from: null, to: null };
    return S.raporAralik;
  }
  function rpEtiket(aralik) {
    if (aralik.range === 'custom' && aralik.from && aralik.to) return aralik.from + ' – ' + aralik.to;
    return RP_ARALIK_ETIKET[aralik.range] || 'Tüm zamanlar';
  }

  function renderRestRapor() {
    setHeader('Rapor', '');
    var main = $('mn');
    var dis = S.raporDis === 'odeme' ? 'odeme' : 'paket';
    S.raporDis = dis;
    var aralik = rpAralik();

    main.innerHTML =
      '<div class="seg two" style="margin-bottom:8px">' +
        '<button data-rpd="paket" class="' + (dis === 'paket' ? 'on' : '') + '">Paket</button>' +
        '<button data-rpd="odeme" class="' + (dis === 'odeme' ? 'on' : '') + '">Ödeme</button></div>' +
      '<div class="rp-toolbar">' +
        '<button class="rp-filtre" id="rp-filtre"><i>⚙</i> Filtre' +
          '<span class="rp-range">' + esc(rpEtiket(aralik)) + '</span></button>' +
        (aralik.range !== 'all' ? '<button class="rp-ico rp-clear" id="rp-clear" title="Filtreyi temizle">✕</button>' : '') +
        '<button class="rp-ico" id="rp-guncelle" title="Yenile" aria-label="Yenile">↻</button>' +
      '</div>' +
      '<div id="rp-icerik"><div class="empty">Yükleniyor…</div></div>';

    Array.prototype.forEach.call(main.querySelectorAll('[data-rpd]'), function (b) {
      b.onclick = function () { S.raporDis = b.getAttribute('data-rpd'); renderRestRapor(); };
    });
    $('rp-filtre').onclick = function () { rpFiltreSheet(dis); };
    var cl = $('rp-clear');
    if (cl) cl.onclick = function () { S.raporAralik = { range: 'all', from: null, to: null }; renderRestRapor(); };
    $('rp-guncelle').onclick = function () { renderRestRapor(); UI.toast('Güncellendi', 'success'); };

    var host = $('rp-icerik');
    if (dis === 'paket') paketRaporu(host, aralik);
    else odemeRaporu(host, aralik);

    $('cta').innerHTML = '';
    nav(restaurantTabs(), {});
  }

  /** Filtre sheet: ZAMAN seçimi (Bugün · Bu hafta · Bu ay · Tüm zamanlar · Aralık seç) */
  function rpFiltreSheet(dis) {
    var mevcut = rpAralik();
    var secili = mevcut.range;
    var sh = UI.openSheet(
      '<h2 class="rp-sh-title">Filtre · ' + (dis === 'odeme' ? 'Ödeme' : 'Paket') + '</h2>' +
      '<div class="rp-sh-label">ZAMAN</div>' +
      '<div class="rp-sh-grid" id="rp-sh-grid">' + RP_ARALIKLAR.map(function (a) {
        return '<button data-ar="' + a[0] + '" class="' + (secili === a[0] ? 'on' : '') + '">' + a[1] + '</button>';
      }).join('') + '</div>' +
      '<div class="rp-sh-range" id="rp-sh-range" hidden>' +
        '<div class="fld"><label>Başlangıç</label><input type="date" id="rp-from" value="' + esc(mevcut.from || '') + '"></div>' +
        '<div class="fld"><label>Bitiş</label><input type="date" id="rp-to" value="' + esc(mevcut.to || '') + '"></div>' +
      '</div>' +
      '<button class="p rp-uygula" id="rp-uygula">Uygula</button>'
    );
    var grid = sh.querySelector('#rp-sh-grid');
    var aralikKutu = sh.querySelector('#rp-sh-range');
    function tazele() {
      aralikKutu.hidden = secili !== 'custom';
      Array.prototype.forEach.call(grid.children, function (b) {
        b.className = b.getAttribute('data-ar') === secili ? 'on' : '';
      });
    }
    tazele();
    Array.prototype.forEach.call(grid.children, function (b) {
      b.onclick = function () { secili = b.getAttribute('data-ar'); tazele(); };
    });
    sh.querySelector('#rp-uygula').onclick = function () {
      if (secili === 'custom') {
        var f = sh.querySelector('#rp-from').value, t = sh.querySelector('#rp-to').value;
        if (!f || !t) { UI.toast('Başlangıç ve bitiş tarihi seçin', 'error'); return; }
        if (f > t) { UI.toast('Başlangıç, bitişten sonra olamaz', 'error'); return; }
        S.raporAralik = { range: 'custom', from: f, to: t };
      } else {
        S.raporAralik = { range: secili, from: null, to: null };
      }
      UI.closeSheet();
      renderRestRapor();
    };
  }

  function paketRaporu(host, aralik) {
    API.restoranRapor(aralik).then(function (r) {
      var o = (r && r.ozet) || {};
      var bolgeler = (r && r.bolgeler) || [];
      var enBuyuk = bolgeler.reduce(function (m, b) { return Math.max(m, b.adet || 0); }, 0);
      var cubuklar = bolgeler.length ? bolgeler.map(function (b, i) {
        var adet = b.adet || 0;
        var oran = enBuyuk ? Math.max(adet ? 4 : 0, Math.round((adet / enBuyuk) * 100)) : 0;
        var sinif = i === 0 && adet > 0 ? ' top' : '';
        return '<div class="rpb-row">' +
          '<span class="rpb-name">' + esc(b.ad) + '</span>' +
          '<span class="rpb-track"><i class="rpb-fill' + sinif + '" style="width:' + oran + '%"></i></span>' +
          '<b class="rpb-val' + (adet ? '' : ' sifir') + '">' + adet + '</b></div>';
      }).join('') : '<div class="empty">Bölge tanımlı değil</div>';

      host.innerHTML =
        '<div class="rp-grid three">' +
          '<div class="rp-card"><b>' + (o.paket || 0) + '</b><small>Toplam paket</small></div>' +
          '<div class="rp-card"><b>' + (o.km ? kmf(o.km) : '—') + '</b><small>Toplam Km</small></div>' +
          '<div class="rp-card"><b>' + (o.paket_km == null ? '—' : kmf(o.paket_km)) + '</b><small>Paket / Km</small></div>' +
        '</div>' +
        '<div class="rp-note">Teslim <b>' + (o.teslim || 0) + '</b> · İptal <b>' + (o.iptal || 0) +
          '</b> · Km girilmiş <b>' + (o.km_adet || 0) + '</b> paket</div>' +
        '<h3 class="rp-h">Bölge istatistikleri</h3>' +
        '<div class="rpb">' + cubuklar + '</div>';
    }).catch(function (e) {
      host.innerHTML = '<div class="empty"><b>Rapor alınamadı</b>' + esc(e.message || '') + '</div>';
    });
  }

  function odemeRaporu(host, aralik) {
    API.restoranOdemeler(aralik).then(function (r) {
      var o = (r && r.ozet) || {};
      var kuryeler = (r && r.kuryeler) || [];
      var kart = function (etiket, deger) {
        return '<div class="rp-card"><b>' + deger + '</b><small>' + etiket + '</small></div>';
      };
      host.innerHTML =
        '<div class="rp-grid three">' +
          kart('Paket', o.paket || 0) +
          kart('Ödendi', o.odenen_adet || 0) +
          kart('Ödenmedi', o.odenmeyen_adet || 0) +
        '</div>' +
        '<div class="rp-grid two">' +
          kart('Toplam tutar', o.toplam_tl ? money(o.toplam_tl) : '0 TL') +
          kart('Kalan', o.kalan_tl ? money(o.kalan_tl) : '0 TL') +
        '</div>' +
        ((o.iptal_hakedis || 0) > 0
          ? '<div class="rp-note">İptal hakedişi <b>' + (o.iptal_hakedis || 0) + '</b> paket · <b>' +
            money(o.iptal_hakedis_tl || 0) + '</b> (ödemeye dahil)</div>' : '') +
        '<h3 class="rp-h">Kurye bazlı</h3>' +
        (kuryeler.length ? '<div class="od-list">' + kuryeler.map(function (k) {
          var kalan = Number(k.kalan_tutar || 0);
          var kapali = kalan <= 0;
          return '<button class="od-row ' + (kapali ? 'ok' : 'no') + '" data-kurye="' + k.courier + '">' +
            '<span class="od-name">' + esc(k.ad) + '</span>' +
            '<i class="od-chev">›</i>' +
            '<span class="od-state">' + k.odenen + '/' + k.paket + ' ödendi</span>' +
            (kapali
              ? '<span class="od-meta ok-t">✔ tamam</span>'
              : '<span class="od-meta">' + k.odenmeyen + ' ödenmedi · ' + money(kalan) + '</span>') +
            '</button>';
        }).join('') + '</div>' : '<div class="empty">Bu dönemde teslim edilmiş paket yok</div>');

      Array.prototype.forEach.call(host.querySelectorAll('[data-kurye]'), function (b) {
        b.onclick = function () { kuryeOdemeSheet(Number(b.getAttribute('data-kurye')), aralik); };
      });
    }).catch(function (e) {
      host.innerHTML = '<div class="empty"><b>Ödeme raporu alınamadı</b>' + esc(e.message || '') + '</div>';
    });
  }

  /** Tek kuryenin ödeme dökümü (alt sayfa): kartlar + Ödenmeyen / Tümü listesi. */
  function kuryeOdemeSheet(courier, aralik) {
    API.restoranKuryeOdeme(courier, aralik).then(function (d) {
      var o = d.ozet || {}, k = d.kurye || {};
      var paketler = d.paketler || [];
      var kart = function (etiket, deger) {
        return '<div class="rp-card"><b>' + deger + '</b><small>' + etiket + '</small></div>';
      };
      var iptalAdet = paketler.filter(function (p) { return p.tur === 'iptal'; }).length;
      var sh = UI.openSheet(
        '<div class="od-head"><button class="od-back" id="od-back">←</button>' +
          '<h2>' + esc(k.name || 'Kurye') + '</h2></div>' +
        '<div class="rp-note" style="margin:0 0 10px">Yalnız <b>bu restoranın</b> paketleri' +
          (iptalAdet ? ' · ' + iptalAdet + ' iptal hakedişi' : '') + '</div>' +
        '<div class="rp-grid three">' +
          kart('Paket', o.paket || 0) + kart('Ödendi', o.odenen || 0) + kart('Ödenmedi', o.odenmeyen || 0) +
        '</div>' +
        '<div class="rp-grid two">' +
          kart('Toplam tutar', money(o.toplam_tl || 0)) + kart('Kalan', money(o.kalan_tl || 0)) +
        '</div>' +
        ((o.odenmeyen || 0) > 0
          ? '<button class="p od-hepsi" id="od-hepsi">✔ Tümünü ödendi işaretle (' + o.odenmeyen + ')' +
            '<span>' + money(o.kalan_tl || 0) + '</span></button>' : '') +
        '<div class="seg two" style="margin:10px 2px 8px">' +
          '<button data-odf="odenmeyen" class="on">Ödenmeyen (' + (o.odenmeyen || 0) + ')</button>' +
          '<button data-odf="tumu">Tümü (' + (o.paket || 0) + ')</button>' +
        '</div>' +
        '<div id="od-list"></div>',
        { full: true }
      );
      sh.querySelector('#od-back').onclick = function () { UI.closeSheet(); };
      var hepsi = sh.querySelector('#od-hepsi');
      if (hepsi) hepsi.onclick = function () {
        hepsi.disabled = true;
        API.restoranOdemeToplu({ courier: courier, from: aralik.from, to: aralik.to, all: true })
          .then(function (r) {
            UI.closeSheet();
            UI.toast((r.count || 0) + ' paket ödendi olarak işaretlendi', 'success');
            renderRestRapor();
          })
          .catch(function (e) { hepsi.disabled = false; UI.toast(e.message || 'İşaretlenemedi', 'error'); });
      };
      function liste(filtre) {
        var items = paketler.filter(function (p) { return filtre === 'tumu' || !p.odendi; });
        sh.querySelector('#od-list').innerHTML = items.length ? items.map(function (p) {
          return '<div class="odp ' + (p.odendi ? 'ok' : 'no') + '">' +
            '<div class="odp-l"><b>' + esc(p.label) + '</b>' +
              '<small>' + dt(p.at || p.delivered_at) +
                (p.tur === 'iptal' ? ' · <em class="odp-iptal">İptal hakedişi</em>' : '') + '</small></div>' +
            '<div class="odp-r"><b>' + money(p.fee_tl) + '</b>' +
              '<em>' + (p.odendi ? 'Ödendi' : 'Ödenmedi') + '</em></div></div>';
        }).join('') : '<div class="empty">Kayıt yok</div>';
      }
      liste('odenmeyen');
      Array.prototype.forEach.call(sh.querySelectorAll('[data-odf]'), function (b) {
        b.onclick = function () {
          Array.prototype.forEach.call(sh.querySelectorAll('[data-odf]'), function (x) { x.className = ''; });
          b.className = 'on';
          liste(b.getAttribute('data-odf'));
        };
      });
    }).catch(function (e) { UI.toast(e.message || 'Ödeme dökümü alınamadı', 'error'); });
  }

  function renderRestPaketlerim() {
    if (curRole() === 'restoran' && !UI.sheetOpen() && !S.riptalAcik) setTimeout(restIptalBildirim, 400);
    setHeader('Paketlerim', '');
    var filters = [['all', 'Tümü'], ['open', 'Açık'], ['closed', 'Kapalı']];
    var main = $('mn');
    var items = (S.restItems && S.restItems.items) || [];
    main.innerHTML = '<div class="seg three">' + filters.map(function (f) {
      return '<button data-f="' + f[0] + '" class="' + (S.restFilter === f[0] ? 'on' : '') + '">' + f[1] + '</button>';
    }).join('') + '</div>' +
    (function () {
      var n = restAdvCount();
      return (S.atamalar && S.atamalar.length ? '<div class="assignbar">' + S.atamalar.map(function (a) {
        return '<button data-atama="' + a.id + '" data-kod="' + esc(a.code || '') + '" data-qr="' + esc(a.qr_token || '') + '">' +
          '🔑 QR/PIN bekliyor · <b>' + esc(a.code || '') + '</b> · ' + esc(a.region || 'Bölge yok') + '</button>';
      }).join('') + '</div>' : '') +
        '<div class="filterbar"><button id="rf-open">⚙ Filtre' + (n ? ' (' + n + ')' : '') + '</button>' +
        (n ? '<button id="rf-clear-page">✕ Temizle</button>' : '') + '</div>';
    })() +
    (function () {
      var list = restApplyAdv(items);
      return list.length ? list.map(function (p) {
      var st = String(p.status || '');
      var cls = /İptal/i.test(st) ? 'cancelled' : /Teslim/i.test(st) ? 'delivered' : /Yolda/i.test(st) ? 'onway'
        : /Kabul/i.test(st) ? 'accepted' : 'waiting';
      var tarih = '';
      if (p.created_at) {
        var d0 = new Date(p.created_at * 1000);
        var gg = ('0' + d0.getDate()).slice(-2), aa = ('0' + (d0.getMonth() + 1)).slice(-2);
        var ss = ('0' + d0.getHours()).slice(-2), dd = ('0' + d0.getMinutes()).slice(-2);
        tarih = gg + '.' + aa + '.' + String(d0.getFullYear()).slice(-2) + ' · ' + ss + ':' + dd;
      }
      return '<button class="rrow2 ' + cls + '" data-pkg="' + p.id + '">' +
        '<span class="r2-top"><em class="r2-bolge">' + esc(p.region || 'Bölge yok') + '</em>' +
          '<em class="r2-st stg">' + esc(st || '—') + '</em></span>' +
        '<span class="r2-div"></span>' +
        '<span class="r2-bot"><em class="r2-od">' + esc(p.payment || 'Ödeme yok') + '</em>' +
          '<span class="r2-sag">' + (tarih ? '<small>' + tarih + '</small>' : '') + restSure(p) + '</span></span>' +
      '</button>';
      }).join('') : '<div class="empty"><b>Kayıt yok</b>Bu filtrede paket bulunmuyor.</div>';
    })();
    Array.prototype.forEach.call(main.querySelectorAll('button[data-f]'), function (b) {
      b.onclick = function () { S.restFilter = b.getAttribute('data-f'); loadRest(); };
    });
    Array.prototype.forEach.call(main.querySelectorAll('[data-pkg]'), function (b) {
      b.onclick = function () {
        var id = Number(b.getAttribute('data-pkg'));
        var p = items.filter(function (x) { return x.id === id; })[0];
        if (p) restPkgSheet(p);
      };
    });
    Array.prototype.forEach.call(main.querySelectorAll('[data-atama]'), function (b) {
      b.onclick = function () {
        var qrTok = b.getAttribute('data-qr') || '';
        var link = qrTok ? ('https://t.me/' + (S.botKullanici || 'YunusKuryePilot_4862_bot') + '?startapp=atama_' + qrTok) : '';
        atamaKodSheet({ claim_id: Number(b.getAttribute('data-atama')), code: b.getAttribute('data-kod'), qr_link: link });
      };
    });
    var rf = main.querySelector('#rf-open');
    if (rf) rf.onclick = restFilterSheet;
    var rc = main.querySelector('#rf-clear-page');
    if (rc) rc.onclick = function () { S.restAdv = null; loadRest(); };
    $('cta').innerHTML = '';
    nav(restaurantTabs(), {});
  }

  /** Paketlerim süresi: teslim edilmişse sabit (yeşil), iptalde yok, açıkta canlı sayar. */
  function restSure(p) {
    if (!p.created_at) return '';
    if (p.delivered_at) {
      var dk = Math.max(0, Math.round((p.delivered_at - p.created_at) / 60));
      var txt = dk >= 60 ? (Math.floor(dk / 60) + ' sa ' + (dk % 60) + ' dk') : (dk + ' dk');
      return '<em class="sure done">✓ ' + txt + '</em>';
    }
    if (p.cancelled_at) return '';
    return sureEtiket(p.created_at);
  }

  function restAdvCount() {
    var f = S.restAdv || {}, n = 0;
    if (f.from || f.to) n++;
    if (f.status) n++;
    if (f.pay) n++;
    return n;
  }

  function restApplyAdv(items) {
    var f = S.restAdv || {};
    return items.filter(function (p) {
      if (f.from && p.created_at && p.created_at < f.from) return false;
      if (f.to && p.created_at && p.created_at > f.to) return false;
      if (f.status) {
        var s = String(p.status || '');
        if (f.status === 'havuz' && !/Havuzda bekliyor/i.test(s)) return false;
        if (f.status === 'kabul' && s !== 'Kabul edildi') return false;
        if (f.status === 'aktarim' && !/Aktarım onayı/i.test(s)) return false;
        if (f.status === 'yolda' && !/Yolda|Kuryede/i.test(s)) return false;
        if (f.status === 'teslim' && s !== 'Teslim edildi') return false;
        if (f.status === 'iptal' && s !== 'İptal edildi') return false;
      }
      if (f.pay === 'var' && p.payment_received !== true) return false;
      if (f.pay === 'yok' && p.payment_received !== false) return false;
      return true;
    });
  }

  function restFilterSheet() {
    var f = S.restAdv || {};
    var day = function (offset) {
      var d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + offset);
      return d;
    };
    var iso = function (d) { return d.toISOString().slice(0, 10); };
    var start = f.from ? new Date(f.from * 1000) : day(0);
    var end = f.to ? new Date(f.to * 1000) : day(0);
    var preset = f.preset || '';
    var sh = UI.openSheet(
      '<div class="sheethead"><h2>Filtrele</h2><div class="shead-acts">' +
        '<button class="sheetc" id="rf-clear" title="Filtreyi temizle">↺</button>' +
        '<button class="sheetx" id="rf-x" title="Kapat">✕</button></div></div>' +
      '<div class="fld"><label>Zaman</label><div class="seg four">' +
        '<button data-t="" class="' + (preset === '' ? 'on' : '') + '">Tümü</button>' +
        '<button data-t="today" class="' + (preset === 'today' ? 'on' : '') + '">Bugün</button>' +
        '<button data-t="yesterday" class="' + (preset === 'yesterday' ? 'on' : '') + '">Dün</button>' +
        '<button data-t="range" class="' + (preset === 'range' ? 'on' : '') + '">Tarih aralığı</button>' +
      '</div></div>' +
      '<div id="rf-dates" style="display:' + (preset === 'range' ? 'block' : 'none') + '">' +
        '<div class="fld"><label>Başlangıç</label><input id="rf-from" type="date" value="' + iso(start) + '"></div>' +
        '<div class="fld"><label>Bitiş</label><input id="rf-to" type="date" value="' + iso(end) + '"></div>' +
      '</div>' +
      '<div class="fld"><label>Durum</label><div class="seg two">' +
        [['havuz', 'Havuzda bekliyor'], ['kabul', 'Kabul edildi'], ['aktarim', 'Aktarım onayı bekleniyor'],
         ['yolda', 'Kuryede / Yolda'], ['teslim', 'Teslim edildi'], ['iptal', 'İptal edildi']]
          .map(function (x) { return '<button data-st="' + x[0] + '" class="' + ((f.status || '') === x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') +
      '</div></div>' +
      '<div class="fld"><label>Ödeme durumu</label><div class="seg four">' +
        [['', 'Tümü'], ['var', 'Ödeme yapıldı'], ['yok', 'Ödeme yapılmadı']]
          .map(function (x) { return '<button data-pay="' + x[0] + '" class="' + ((f.pay || '') === x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') +
      '</div></div>' +
      '<button class="p" id="rf-apply" style="width:100%">Filtrele</button>');
    var pick = { preset: preset, status: f.status || '', pay: f.pay || '' };
    Array.prototype.forEach.call(sh.querySelectorAll('[data-t],[data-st],[data-pay]'), function (b) {
      b.onclick = function () {
        if (b.hasAttribute('data-t')) pick.preset = b.getAttribute('data-t');
        else if (b.hasAttribute('data-st')) {
          var v = b.getAttribute('data-st');
          pick.status = pick.status === v ? '' : v;
        }
        else pick.pay = b.getAttribute('data-pay');
        var group = b.parentElement;
        Array.prototype.forEach.call(group.children, function (x) { x.classList.remove('on'); });
        b.classList.add('on');
        if (b.hasAttribute('data-t')) {
          if (pick.preset === 'today' || pick.preset === 'yesterday') {
            var d0 = pick.preset === 'yesterday' ? day(-1) : day(0);
            sh.querySelector('#rf-from').value = iso(d0);
            sh.querySelector('#rf-to').value = iso(d0);
          }
          sh.querySelector('#rf-dates').style.display = pick.preset === 'range' ? 'block' : 'none';
        }
      };
    });
    sh.querySelector('#rf-x').onclick = function () { UI.closeSheet(); };
    sh.querySelector('#rf-clear').onclick = function () {
      S.restAdv = null; UI.closeSheet(); loadRest();
    };
    sh.querySelector('#rf-apply').onclick = function () {
      var fromS = sh.querySelector('#rf-from').value, toS = sh.querySelector('#rf-to').value;
      var from = pick.preset === '' ? null : (fromS ? Math.floor(new Date(fromS + 'T00:00:00').getTime() / 1000) : null);
      var to = pick.preset === '' ? null : (toS ? Math.floor(new Date(toS + 'T23:59:59').getTime() / 1000) : null);
      if (from && to && from > to) { UI.toast('Bitiş tarihi başlangıçtan önce olamaz', 'error'); return; }
      S.restAdv = { from: from, to: to, status: pick.status, pay: pick.pay, preset: pick.preset };
      UI.closeSheet(); loadRest();
    };
  }

  var CANCEL_REASONS = ['Müşteri iptal etti', 'Adres yanlış', 'Restoran kapandı', 'Gecikme', 'Paket hasarlı', 'Müşteriye ulaşılamadı', 'Diğer'];

  function restPkgSheet(p) {
    var kapali = !!p.cancelled_at || !!p.delivered_at;
    var sh = UI.openSheet(
      '<div class="pk">' +
        '<div class="pk-title">SİPARİŞ KARTI</div>' +
        pkHeader(p, { ara: true }) +
        '<div class="pk-bd">' + pkFields(p, { konum: !p.cancelled_at && !p.delivered_at }) + '</div>' +
        '<div class="pk-ft">' +
          (kapali ? '' : '<button class="d w" id="rp-cancel">İptal Et</button>') +
          '<button class="w pkexit" id="rp-close">Çıkış</button>' +
        '</div>' +
      '</div>',
      { full: true, onClose: function () { loadRest(); } });
    sh.querySelector('#rp-close').onclick = function () { UI.closeSheet(); };
    var cb = sh.querySelector('#rp-cancel');
    if (cb) cb.onclick = function () {
      var s2 = UI.openSheet(
        '<h2>İptal gerekçesi</h2>' +
        '<div id="rr-hak" class="hakbox">Kurye hakedişi hesaplanıyor…</div>' +
        '<div class="fld"><label>Gerekçe</label><select id="rr">' + CANCEL_REASONS.map(function (r) { return '<option>' + esc(r) + '</option>'; }).join('') + '</select></div>' +
        '<button class="d" id="rr-ok" style="width:100%">İptali Onayla</button>' +
        '<button class="d" id="rr-back" style="width:100%;margin-top:6px">Vazgeç</button>');
      API.iptalOnizleme(p.id).then(function (r) {
        var k = s2.querySelector('#rr-hak');
        if (!k) return;
        var dk = r.minutes == null ? 'paket alınmamış' : (r.minutes + ' dk');
        k.innerHTML = '<b>Kurye hakedişi: ' + (r.fee ? money(r.fee) : 'yok') + '</b>' +
          '<small>' + esc(dk) + ' · ' + esc(r.reason || '') + '</small>';
      }).catch(function () { var k = s2.querySelector('#rr-hak'); if (k) k.textContent = ''; });
      s2.querySelector('#rr-back').onclick = function () { UI.closeSheet(); };
      s2.querySelector('#rr-ok').onclick = function () {
        eylem('iptal', { id: p.id, reason: s2.querySelector('#rr').value }).then(function () {
          UI.closeSheet(); UI.toast('Paket iptal edildi', 'success'); loadRest();
        }).catch(function (e) { UI.toast(e.message || 'İptal edilemedi', 'error'); });
      };
    };
  }


  /* ---------------- Faz B2: istemci eylem kuyruğu (offline/5xx) ---------------- */
  var KUYRUK_KEY = 'eylemKuyrugu';

  function qList() {
    try { return JSON.parse(localStorage.getItem(KUYRUK_KEY) || '[]'); } catch (e) { return []; }
  }
  function qSave(list) {
    try { localStorage.setItem(KUYRUK_KEY, JSON.stringify(list.slice(-100))); } catch (e) {}
    qBadge();
  }
  function qPush(item) {
    var list = qList().filter(function (x) { return x.id !== item.id; });
    list.push(item);
    qSave(list);
  }
  function qDel(id) {
    qSave(qList().filter(function (x) { return x.id !== id; }));
  }
  function qBadge() {
    var n = qList().length;
    var el = document.getElementById('qbadge');
    if (!el) return;
    el.textContent = n ? ('⏳ ' + n) : '';
    el.hidden = !n;
  }
  function yeniAnahtar() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'k' + Date.now() + Math.floor(Math.random() * 1e6);
  }
  function istekGonder(tur, veri, key) {
    if (tur === 'km') return API.kmGir(veri.id, veri.km, veri.note, key);
    if (tur === 'teslim') return API.teslim(veri.id, veri.paid, key);
    if (tur === 'iptal') return API.iptal(veri.id, veri.reason, key);
    if (tur === 'not') return API.notEkle(veri.id, veri.note, key);
    if (tur === 'odeme') return API.odeme(veri.ids, veri.all, key);
    if (tur === 'kabul') return API.kabul(veri.ids, key);
    return Promise.reject(new Error('Bilinmeyen işlem: ' + tur));
  }
  /** Kalıcı hata mı? (kuyrukta tutmanın anlamı yok) */
  function kaliciHata(e) {
    return !!e && !!e.status && e.status < 500 && e.status !== 408 && e.status !== 429;
  }
  /** İşlemi hemen dener; ağ/5xx ise kuyruğa alır. */
  function eylem(tur, veri) {
    var key = yeniAnahtar();
    return istekGonder(tur, veri, key).catch(function (e) {
      if (kaliciHata(e)) throw e;
      qPush({ id: key, tur: tur, veri: veri, ts: Date.now(), tries: 0 });
      UI.toast('Bağlantı sorunu — işlem kuyruğa alındı, otomatik gönderilecek', 'error');
      return { queued: true };
    });
  }
  /** Kuyruğu sırayla işler; başarılı/ kalıcı hatalı olanları çıkarır. */
  var qCalisiyor = false;
  function qRun() {
    if (qCalisiyor) return Promise.resolve();
    var list = qList();
    if (!list.length) return Promise.resolve();
    qCalisiyor = true;
    var i = 0;
    function sonraki() {
      if (i >= list.length) { qCalisiyor = false; qBadge(); return Promise.resolve(); }
      var it = list[i++];
      return istekGonder(it.tur, it.veri, it.id).then(function () {
        qDel(it.id);
      }).catch(function (e) {
        if (kaliciHata(e)) {
          qDel(it.id);
          UI.toast((e.message || 'İşlem reddedildi') + ' (kuyruktan çıkarıldı)', 'error');
        } else {
          it.tries = (it.tries || 0) + 1;
          if (it.tries >= 5) {
            qDel(it.id);
            UI.toast('İşlem 5 denemede gönderilemedi; yöneticiye bildirin', 'error');
          } else {
            qSave(list.map(function (x) { return x.id === it.id ? it : x; }));
          }
        }
      }).then(sonraki);
    }
    return sonraki().then(function () { qBadge(); });
  }

  /** Harita https bağlantısı (koordinat → admin linki → harita araması). */
  function haritaUrl(p) {
    var lat = p.restaurant_lat, lng = p.restaurant_lng;
    var ios = /iPhone|iPad|iPod/i.test(navigator.userAgent || '');
    if (lat != null && lng != null) {
      return ios
        ? 'https://maps.apple.com/?daddr=' + lat + ',' + lng + '&q=' + encodeURIComponent(p.restaurant || 'Restoran')
        : 'https://maps.google.com/?q=' + lat + ',' + lng;
    }
    if (p.restaurant_map_url) return p.restaurant_map_url;
    if (p.map_url) return p.map_url;
    var q = encodeURIComponent(((p.restaurant || '') + ' ' + (p.region || '')).trim() || 'Restoran');
    return 'https://maps.google.com/?q=' + q;
  }

  function setKuryeDurum(st, reason, menudeKal) {
    if (!S.session || !S.session.user) return;
    API.durum(st, reason).then(function (r) {
      // ÖNEMLİ: meşgul = çevrimiçi + busy. Burada online'ı st==='online' yapmak
      // meşgul kuryeyi "Offline" gösteriyordu.
      S.session.user.online = st !== 'offline';
      S.session.user.busy = st === 'busy';
      S.session.user.busy_reason = st === 'busy' ? (r.reason || reason || 'Mola') : null;
      UI.toast(st === 'online' ? 'Çevrimiçi oldunuz' : st === 'busy' ? ('Meşgul: ' + (r.reason || reason || 'Mola')) : 'Çevrimdışı oldunuz', 'success');
      S.durumAcik = false;
      if (!menudeKal) closeDrawer();
      render();
      if (menudeKal) renderDrawer();
    }).catch(function (e) {
      if (e && (e.code === 'vardiya_yok' || e.code === 'vardiya_toparlanma')) {
        UI.openSheet('<h2>Vardiya gerekli</h2><p style="white-space:pre-wrap">' + esc(e.message || '') + '</p>' +
          '<button class="p" id="bv-git" style="width:100%">📅 Vardiya sayfasını aç</button>' +
          '<button id="bv-kapat" style="width:100%;margin-top:6px">Kapat</button>');
        $('bv-git').onclick = function () { location.href = '/vardiya'; };
        $('bv-kapat').onclick = function () { UI.closeSheet(); };
        return;
      }
      if (e && e.code === 'has_active') { bilgiSheet('Durum değiştirilemedi', e.message); return; }
      UI.toast(e.message || 'Durum değişmedi', 'error');
    });
  }

  // Bakım modu: paneli kilitlemeden bilgi kartı göster, yoklamayı durdur.
  function bakimEkrani(mesaj) {
    if (S.bakimAcik) return;
    S.bakimAcik = true;
    var sh = UI.openSheet(
      '<h2 style="text-align:center">🛠 Kısa bakım</h2>' +
      '<p style="text-align:center;color:var(--t2)">' +
        esc(mesaj || 'Sistem birkaç dakika içinde normale dönecek.') + '</p>' +
      '<p class="note" style="text-align:center">Bekleyen işlemleriniz <b>kaybolmaz</b>; bağlantı gelince ' +
        'otomatik gönderilir.</p>' +
      '<button class="p" id="bk-tekrar" style="width:100%;margin-top:6px">Tekrar dene</button>'
    );
    var btn = sh.querySelector('#bk-tekrar');
    if (btn) btn.onclick = function () {
      btn.disabled = true; btn.textContent = 'Deneniyor…';
      setTimeout(function () { S.bakimAcik = false; UI.closeSheet(); hardReload(); }, 400);
    };
  }

  function bilgiSheet(baslik, metin) {
    var sh = UI.openSheet('<h2>' + esc(baslik) + '</h2><p style="white-space:pre-wrap">' + esc(metin) + '</p>' +
      '<button class="p" id="bi-kapat" style="width:100%">Tamam</button>');
    sh.querySelector('#bi-kapat').onclick = function () { UI.closeSheet(); };
  }

  function mesgulSebepSheet() {
    var sh = UI.openSheet('<h2>Meşgul sebebi</h2>' +
      '<p>Bu süre boyunca yeni paket almazsınız.</p>' +
      '<div class="seg two">' + MESGUL_SEBEPLERI.map(function (r) {
        return '<button data-br2="' + r + '">' + r + '</button>';
      }).join('') + '</div>' +
      '<button class="d" id="br-cancel" style="width:100%;margin-top:10px">Vazgeç</button>');
    sh.querySelector('#br-cancel').onclick = function () { UI.closeSheet(); };
    Array.prototype.forEach.call(sh.querySelectorAll('[data-br2]'), function (b) {
      b.onclick = function () {
        var aktif = (S.mine && S.mine.packages) ? S.mine.packages.length : 0;
        if (aktif > 0) {
          UI.closeSheet();
          setTimeout(function () { bilgiSheet('Durum değiştirilemedi', DURUM_KILIT_MSG); }, 120);
          return;
        }
        UI.closeSheet(); setKuryeDurum('busy', b.getAttribute('data-br2'));
      };
    });
  }

  function renderProfil() {
    var u = (S.session && S.session.user) || {};
    var isRest = curRole() === 'restoran';
    var editing = !!S.profEdit;
    setHeader('Profil', isRest ? 'Restoran bilgileri' : 'Kurye bilgileri');
    var main = $('mn');
    var fields = editing
      ? '<div class="fld"><label>' + (isRest ? 'Restoran adı' : 'Ad Soyad') + '</label><input id="p-name" value="' + esc(u.name || '') + '"></div>' +
        (isRest ? '<div class="fld"><label>Yetkili adı</label><input id="p-contact" value="' + esc(u.contact_name || '') + '"></div>' : '') +
        '<div class="fld"><label>Telefon</label><input id="p-phone" inputmode="tel" value="' + esc(u.phone || '') + '" placeholder="0546 208 99 00"></div>' +
        '<div class="err" id="p-err"></div>'
      : '<dl class="pk-fields">' +
        '<dt>' + (isRest ? 'Restoran' : 'Ad Soyad') + '</dt><dd>' + esc(u.name || '—') + '</dd>' +
        (isRest ? '<dt>Yetkili</dt><dd>' + esc(u.contact_name || '—') + '</dd>' : '') +
        '<dt>Telefon</dt><dd>' + esc(u.phone || '—') + '</dd>' +
        '</dl>';
    var pinSection = '<div class="pinset" style="border-top:1px solid var(--ln);margin-top:12px;padding-top:10px">' +
      (S.pinEdit
        ? '<div class="fld"><label>Mevcut PIN</label><div class="pinwrap"><input id="po" type="password" inputmode="numeric" maxlength="4" value="' + esc((S.session && S.session.user && S.session.user.pin) || '') + '"><button type="button" class="eye" data-eye="po">👁</button></div></div>' +
          '<div class="fld"><label>Yeni PIN</label><div class="pinwrap"><input id="pn" type="password" inputmode="numeric" maxlength="4"><button type="button" class="eye" data-eye="pn">👁</button></div></div>' +
          '<div class="fld"><label>Yeni PIN (tekrar)</label><div class="pinwrap"><input id="pn2" type="password" inputmode="numeric" maxlength="4"><button type="button" class="eye" data-eye="pn2">👁</button></div></div>' +
          '<div class="err" id="pinerr"></div>' +
          '<div class="acts"><button class="p sm" id="pin-save">Kaydet</button><button class="sm" id="pin-cancel">İptal</button></div>'
        : '<div class="pinrow"><span>PIN: ••••</span><button class="sm" id="pin-edit">Düzenle</button></div>') +
      '</div>';
    var actionRow = '<div class="acts" style="margin-top:12px;align-items:center">' +
      (editing
        ? '<button class="p sm" id="p-save">Kaydet</button><button class="sm" id="p-cancel">İptal</button>'
        : '<button class="sm" id="p-edit">Düzenle</button>') + '</div>';
    main.innerHTML = '<div class="card oc" style="padding:12px">' + fields + pinSection + actionRow + '</div>' +
      (!isRest ? '<p class="note" style="padding:10px 4px">Kurye paket sınırı: <b>' + (((S.session || {}).settings || {}).limit || '—') +
        '</b> paket · Yönetici tarafından belirlenir.</p>' : '');

    var pe = $('pin-edit');
    if (pe) pe.onclick = function () { S.pinEdit = true; render(); };
    var pc = $('pin-cancel');
    if (pc) pc.onclick = function () { S.pinEdit = false; render(); };
    var ps = $('pin-save');
    if (ps) ps.onclick = function () {
      var po = $('po').value.trim(), pn = $('pn').value.trim(), pn2 = $('pn2').value.trim(), perr = $('pinerr');
      perr.textContent = '';
      if (!/^\d{4}$/.test(pn)) { perr.textContent = 'Yeni PIN 4 haneli olmalı'; return; }
      if (pn !== pn2) { perr.textContent = 'Yeni PIN’ler uyuşmuyor'; return; }
      API.pinDegistir(po, pn).then(function () {
        S.pinEdit = false; UI.toast('PIN güncellendi', 'success'); render();
      }).catch(function (e) { perr.textContent = e.message || 'Güncellenemedi'; });
    };
    Array.prototype.forEach.call(document.querySelectorAll('[data-eye]'), function (b) {
      b.onclick = function () {
        var inp = document.getElementById(b.getAttribute('data-eye'));
        if (!inp) return;
        inp.type = inp.type === 'password' ? 'text' : 'password';
        b.textContent = inp.type === 'password' ? '👁' : '🙈';
      };
    });
    if (editing) {
      $('p-save').onclick = function () {
        var body = { name: $('p-name').value.trim(), phone: $('p-phone').value.trim() };
        if (isRest) body.contact_name = $('p-contact').value.trim();
        API.profil(body).then(function (r) {
          S.session.user = r.user;
          S.profEdit = false;
          UI.toast('Bilgiler kaydedildi', 'success');
          render();
        }).catch(function (e) { $('p-err').textContent = e.message || 'Kaydedilemedi'; });
      };
      $('p-cancel').onclick = function () { S.profEdit = false; render(); };
    } else {
      $('p-edit').onclick = function () { S.profEdit = true; render(); };
    }
    $('cta').innerHTML = '';
    nav(isRest ? restaurantTabs() : courierTabs(), {});
  }

  function offersBanner() {
    var offers = (S.offers || []);
    if (!offers.length) return '';
    return '<div class="card" style="padding:12px;margin-top:10px;border-color:var(--ac)">' +
      '<b>🔔 ' + offers.length + ' aktarım teklifi</b>' +
      '<button class="p" data-ofs style="width:100%;margin-top:8px">Teklifleri gör</button></div>';
  }

  function offersPopup() {
    var offers = S.offers || [];
    if (!offers.length) return;
    var html = '<div class="offerbox"><h2>🔔 ' + offers.length + ' paket aktarıldı</h2>' +
      '<p>Lütfen açık iş ilanlarını inceleyiniz.</p>' +
      offers.map(function (o) {
        return '<div class="offeritem"><b>#' + o.batch + '-' + o.number + ' · ' + esc(o.restaurant) + '</b>' +
          '<small>' + esc(o.region || '') + ' · Gönderen: ' + esc(o.from_name) + '</small>' +
          '<div class="act"><button class="sm p" data-oacc="' + o.token + '">Kabul</button>' +
          '<button class="sm d" data-orej="' + o.token + '">Reddet</button></div></div>';
      }).join('') + '</div>';
    var sh = UI.openSheet(html, { onClose: function () { render(); } });
    var ovl = document.getElementById('ovl');
    if (ovl) ovl.onclick = null;
    Array.prototype.forEach.call(sh.querySelectorAll('[data-oacc]'), function (b) {
      b.onclick = function () {
        API.aktarimKarar(b.getAttribute('data-oacc'), true).then(function () {
          UI.closeSheet(); UI.toast('Aktarım kabul edildi', 'success'); refresh(true);
        }).catch(function (e) { UI.toast(e.message || 'Kabul edilemedi', 'error'); });
      };
    });
    Array.prototype.forEach.call(sh.querySelectorAll('[data-orej]'), function (b) {
      b.onclick = function () {
        API.aktarimKarar(b.getAttribute('data-orej'), false).then(function () {
          UI.closeSheet(); UI.toast('Teklif reddedildi', 'success'); refresh(true);
        }).catch(function (e) { UI.toast(e.message || 'Reddedilemedi', 'error'); });
      };
    });
  }

  function offersSheet() {
    var offers = S.offers || [];
    if (!offers.length) return;
    var sh = UI.openSheet('<h2>Aktarım teklifleri</h2>' + offers.map(function (o) {
      return '<div class="card" style="margin:8px 0;padding:10px"><b>#' + o.batch + '-' + o.number + ' · ' + esc(o.restaurant) + '</b>' +
        '<small style="display:block;color:var(--t2)">Gönderen: ' + esc(o.from_name) + ' · ' + esc(o.region || '') + '</small>' +
        '<div class="act" style="margin-top:6px"><button class="sm p" data-acc="' + o.token + '">Kabul</button>' +
        '<button class="sm d" data-rej="' + o.token + '">Reddet</button></div></div>';
    }).join(''), { onClose: function () { render(); } });
    Array.prototype.forEach.call(sh.querySelectorAll('[data-acc]'), function (b) {
      b.onclick = function () {
        API.aktarimKarar(b.getAttribute('data-acc'), true).then(function () {
          UI.closeSheet(); UI.toast('Aktarım kabul edildi', 'success'); refresh(true);
        }).catch(function (e) { UI.toast(e.message || 'Kabul edilemedi', 'error'); });
      };
    });
    Array.prototype.forEach.call(sh.querySelectorAll('[data-rej]'), function (b) {
      b.onclick = function () {
        API.aktarimKarar(b.getAttribute('data-rej'), false).then(function () {
          UI.closeSheet(); UI.toast('Teklif reddedildi', 'success'); refresh(true);
        }).catch(function (e) { UI.toast(e.message || 'Reddedilemedi', 'error'); });
      };
    });
  }

  function renderKurallar() {
    setHeader('Kurallar', 'Operasyon kuralları');
    var main = $('mn');
    var data = window.KURALLAR || [];
    main.innerHTML = data.map(function (b) {
      return '<div class="card rulecard"><b>' + esc(b.baslik) + '</b><ul>' +
        b.maddeler.map(function (m) { return '<li>' + esc(m) + '</li>'; }).join('') + '</ul></div>';
    }).join('') || '<div class="empty">Kural tanımlı değil.</div>';
    $('cta').innerHTML = '';
    nav(curRole() === 'restoran' ? restaurantTabs() : courierTabs(), {});
  }

  function renderDestek() {
    setHeader('Destek', 'Yöneticiler · Yardım');
    var main = $('mn');
    main.innerHTML = '<div class="dst-hint">Sorun, iptal, ödeme veya hesap konusunda yöneticiye ulaşın.</div>' +
      '<div id="dst-list"><div class="empty">Yükleniyor…</div></div>';
    $('cta').innerHTML = '';
    nav(curRole() === 'restoran' ? restaurantTabs() : courierTabs(), {});
    API.destek().then(function (d) {
      var items = (d && d.items) || [];
      $('dst-list').innerHTML = items.length ? items.map(function (y) {
        var harf = esc(String(y.name || '?').trim().charAt(0).toUpperCase());
        return '<div class="ycard"><div class="yava">' + harf + '</div>' +
          '<div class="ymeta"><b>' + esc(y.name) + '</b>' +
          '<small>' + esc(y.phone || 'Telefon yok') + '</small></div>' +
          '<div class="yacts">' + (y.phone
            ? '<a class="ycall" href="tel:' + esc(y.phone) + '">📞 Ara</a>'
            : '') + '</div></div>';
      }).join('') : '<div class="empty">Yönetici tanımlı değil</div>';
    }).catch(function (e) {
      $('dst-list').innerHTML = '<div class="empty"><b>Liste alınamadı</b>' + esc(e.message || '') + '</div>';
    });
  }

  function renderSistem() {
    setHeader('Sistem', 'Fiyatlandırma · Kurallar · Bölgeler');
    var main = $('mn');
    var admin = S.session && S.session.role === 'yonetici';
    var restoran = S.session && S.session.role === 'restoran';
    var sekmeler = admin
      ? [['fiyat', 'Fiyatlandırma'], ['restoran', 'Restoranlar'], ['kurye', 'Kuryeler'], ['bolge', 'Bölgeler'], ['log', 'Tanılama']]
      : [['fiyat', 'Fiyatlandırma'], ['kurallar', 'Kurallar'], ['bolge', 'Bölgeler']];
    var seg = '<div class="seg ' + (sekmeler.length >= 4 ? 'four' : 'three') + '">' + sekmeler.map(function (x) {
      return '<button data-st="' + x[0] + '" class="' + (S.sistemTab === x[0] ? 'on' : '') + '">' + x[1] + '</button>';
    }).join('') + '</div>';
    function bindSeg() {
      Array.prototype.forEach.call(main.querySelectorAll('[data-st]'), function (b) {
        b.onclick = function () { S.sistemTab = b.getAttribute('data-st'); render(); };
      });
    }
    function saatlerKart(st) {
      return '<div class="card" style="padding:12px;margin-bottom:10px"><b>Çalışma saatleri</b>' +
        '<div style="display:flex;justify-content:space-between;margin-top:6px;font-size:14px"><span>Açılış</span><b>' + esc(st.open_time || '07:00') + '</b></div>' +
        '<div style="display:flex;justify-content:space-between;margin-top:4px;font-size:14px"><span>Kapanış</span><b>' + esc(st.close_time || '22:00') + '</b></div></div>';
    }
    function kurallarHtml(st) {
      var r = st.rules || {};
      var bolum = function (baslik, metin) {
        if (!metin) return '';
        var satirlar = String(metin).split('\n').map(function (x) { return x.trim(); }).filter(Boolean);
        return '<div class="card rulecard"><b>' + esc(baslik) + '</b><ul>' +
          satirlar.map(function (m) { return '<li>' + esc(m) + '</li>'; }).join('') + '</ul></div>';
      };
      var liste = bolum('Mesafeler', r.mesafeler) + bolum('Teslimat Süresi', r.teslimat) +
        bolum('İptal Durumları', r.iptal) + bolum('Cihaz (POS–Telefon)', r.cihaz) + bolum('Sabit Kurye', r.sabit);
      return saatlerKart(st) + (liste || '<div class="empty">Kural tanımlı değil.</div>');
    }
    function draw() {
      var d = S.sistem;
      if (!d) { main.innerHTML = seg + '<div class="empty">Yükleniyor…</div>'; bindSeg(); return; }
      var body = '';
      var st = d.settings || {};
      if (S.sistemTab === 'kurallar') {
        body = kurallarHtml(st);
      } else if (S.sistemTab === 'fiyat') {
        var tariff = st.tariff || [], labels = st.tariff_intervals || [];
        body = '<div class="card" style="padding:12px"><b>Mesafe ücretleri (sabit)</b>' + tariff.map(function (v, i) {
          return '<div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--ln);font-size:13px">' +
            '<span>' + esc(labels[i] || (i === 0 ? '0–3' : i + '. aralık')) + ' km</span><b>' + money(v) + '</b></div>';
        }).join('') +
        '<div style="display:flex;justify-content:space-between;padding:6px 0;font-size:13px"><span>10+ km · km başı ek</span><b>' + money(st.extra_per_km != null ? st.extra_per_km : 100) + '</b></div>' +
        '<p class="note" style="margin-top:8px">10 km üzerindeki her km için bu tutar eklenir. Örnek: 12,1 km → 640 TL + 3 × ek ücret.</p></div>';
      } else if (S.sistemTab === 'log') {
        var logs = (API.logs ? API.logs() : []).slice(-60);
        body = '<div class="card" style="padding:12px;font-size:12px">' +
          '<div><b>Mod:</b> ' + (API.mode === 'real' ? 'CANLI' : 'MİMİK') + ' · <b>initData:</b> ' +
          (window.Telegram && Telegram.WebApp && Telegram.WebApp.initData ? 'var' : 'YOK') + '</div>' +
          '<div><b>Son hata:</b> ' + esc(API.lastError || '—') + '</div></div>' +
          '<div class="card" style="padding:12px;font-size:12px;white-space:pre-wrap">' + (logs.length ? logs.map(esc).join('\n') : 'Kayıt yok.') + '</div>' +
          '<button class="p" id="log-send" style="width:100%;margin-top:8px">Sunucuya Gönder</button>';
      } else if (S.sistemTab === 'bolge') {
        var bolgeler = (st.regions || []);
        body = '<div class="card">' + (bolgeler.length ? bolgeler.map(function (r, i) {
          return '<div class="row" style="cursor:default"><div><b>' + (i + 1) + '. ' + esc(r) + '</b></div></div>';
        }).join('') : '<div class="empty">Bölge tanımlı değil.</div>') + '</div>' +
          '<p class="note">Bölgeler yönetici tarafından tanımlanır; sipariş oluştururken bu listeden seçersiniz.</p>';
      } else if (S.sistemTab === 'restoran') {
        body = '<div class="card">' + ((d.restaurants || []).length ? d.restaurants.map(function (r) {
          return '<div class="row" style="cursor:default"><div><b>' + esc(r.name) + '</b><small>' + esc(r.contact_name || '—') +
            (r.phone ? ' · ' + esc(r.phone) : '') + '</small></div><span class="acts">' +
            (r.phone ? '<a class="tel" href="tel:' + esc(r.phone) + '">📞</a>' : '') +
            (admin ? '<button class="sm" data-editr="' + r.id + '">Düzenle</button>' : '') + '</span></div>';
        }).join('') : '<div class="empty">Restoran yok</div>') + '</div>';
      } else {
        body = '<div class="card">' + ((d.couriers || []).length ? d.couriers.map(function (c) {
          return '<div class="row" style="cursor:default"><div><b>' + esc(c.name) + '</b><small>' +
            (c.online ? 'Online' : 'Offline') + (c.phone ? ' · ' + esc(c.phone) : '') + '</small></div><span class="acts">' +
            (c.phone ? '<a class="tel" href="tel:' + esc(c.phone) + '">📞</a>' : '') +
            (admin ? '<button class="sm" data-editc="' + c.id + '">Düzenle</button>' : '') + '</span></div>';
        }).join('') : '<div class="empty">Kurye yok</div>') + '</div>';
      }
      main.innerHTML = seg + body;
      bindSeg();
      function editSheet(row, role) {
        var sh = UI.openSheet('<h2>' + (role === 'restoran' ? 'Restoran' : 'Kurye') + ' düzenle</h2>' +
          '<div class="fld"><label>Ad</label><input id="se-name" value="' + esc(row.name || '') + '"></div>' +
          (role === 'restoran' ? '<div class="fld"><label>Yetkili</label><input id="se-contact" value="' + esc(row.contact_name || '') + '"></div>' : '') +
          '<div class="fld"><label>Telefon</label><input id="se-phone" inputmode="tel" value="' + esc(row.phone || '') + '"></div>' +
          '<div class="err" id="se-err"></div><button class="p" id="se-save">Kaydet</button>');
        sh.querySelector('#se-save').onclick = function () {
          var payload = { id: row.id, name: sh.querySelector('#se-name').value.trim(), phone: sh.querySelector('#se-phone').value.trim() };
          if (role === 'restoran') payload.contact_name = sh.querySelector('#se-contact').value.trim();
          API.yonetim('hesapGuncelle', payload).then(function () {
            UI.closeSheet(); UI.toast('Kaydedildi', 'success'); S.sistem = null; renderSistem();
          }).catch(function (e) { sh.querySelector('#se-err').textContent = e.message || 'Kaydedilemedi'; });
        };
      }
      var logSend = main.querySelector('#log-send');
      if (logSend) logSend.onclick = function () {
        API.sendLogs({ mode: API.mode, lastError: API.lastError, ua: navigator.userAgent }).then(function () {
          UI.toast('Log gönderildi', 'success');
        }).catch(function (e) { UI.toast(e.message || 'Gönderilemedi', 'error'); });
      };
      Array.prototype.forEach.call(main.querySelectorAll('[data-editc]'), function (b) {
        b.onclick = function () {
          var id = Number(b.getAttribute('data-editc'));
          editSheet((d.couriers || []).filter(function (x) { return x.id === id; })[0] || {}, 'kurye');
        };
      });
      Array.prototype.forEach.call(main.querySelectorAll('[data-editr]'), function (b) {
        b.onclick = function () {
          var id = Number(b.getAttribute('data-editr'));
          editSheet((d.restaurants || []).filter(function (x) { return x.id === id; })[0] || {}, 'restoran');
        };
      });
    }
    draw();
    if (!S.sistem) API.sistem().then(function (d) { S.sistem = d; draw(); }).catch(function (e) {
      main.innerHTML = seg + '<div class="empty">Yüklenemedi: ' + esc(e.message || '') + '</div>'; bindSeg();
    });
  }

  function renderLogs() {
    setHeader('Loglar', 'Tanılama');
    var logs = (API.logs ? API.logs() : []).slice(-60);
    var main = $('mn');
    main.innerHTML = '<div class="card" style="padding:12px;font-size:12px">' +
      '<div><b>Sürüm:</b> v10 · <b>Mod:</b> ' + (API.mode === 'real' ? 'CANLI' : 'MİMİK') + '</div>' +
      '<div><b>initData:</b> ' + (window.Telegram && Telegram.WebApp && Telegram.WebApp.initData ? 'var (' + Telegram.WebApp.initData.length + ' bayt)' : 'YOK') + '</div>' +
      '<div><b>Son hata:</b> ' + esc(API.lastError || '—') + '</div>' +
      '<div style="margin-top:6px;color:var(--t2)">' + esc(navigator.userAgent.slice(0, 120)) + '</div></div>' +
      '<div class="card" style="padding:12px;font-size:12px;white-space:pre-wrap">' +
      (logs.length ? logs.map(esc).join('\n') : 'Kayıt yok.') + '</div>' +
      '<button class="p" id="log-send" style="width:100%;margin-top:8px">Sunucuya Gönder</button>' +
      '<button class="d" id="log-clear" style="width:100%;margin-top:6px">Temizle</button>';
    $('log-send').onclick = function () {
      API.sendLogs({ mode: API.mode, lastError: API.lastError, ua: navigator.userAgent }).then(function () {
        UI.toast('Log gönderildi', 'success');
      }).catch(function (e) { UI.toast(e.message || 'Gönderilemedi', 'error'); });
    };
    $('log-clear').onclick = function () { window.__kuryeLogs = []; render(); };
    $('cta').innerHTML = '';
    nav(curRole() === 'restoran' ? restaurantTabs() : courierTabs(), {});
  }

  /* ---------------- yönlendirme ---------------- */
  function renderIcons() {
    var hr = $('hdr-right');
    if (!hr) return;
    var role = curRole();
    if (role === 'yonetici') { hr.innerHTML = ''; return; }
    var unread = (S.notifs && S.notifs.unread) || 0;
    hr.innerHTML = '<span class="hicons">' +
      (role === 'kurye' ? '<button class="ico ico-plus" id="hdr-plus" title="Paket ekle">+</button>' : '') +
      '<button class="ico" id="hdr-bell" title="Bildirimler">🔔' + (unread ? '<em>' + unread + '</em>' : '') + '</button></span>';
    $('hdr-bell').onclick = notifSheet;
    var hp = $('hdr-plus');
    if (hp) hp.onclick = paketEkleSheet;
    renderDrawer();
  }

  function assignmentPopup(items) {
    var sh = UI.openSheet('<div class="offerbox"><h2>📦 PAKET ATANDI</h2>' +
      '<p>Yönetici size paket atadı. Lütfen inceleyiniz.</p>' +
      items.map(function (n) { return '<div class="offeritem"><b>' + esc(n.text) + '</b></div>'; }).join('') +
      '<div class="act" style="margin-top:10px"><button class="sm d" id="as-rej">Reddet</button>' +
      '<button class="sm p" id="as-ok">Kabul Et</button></div></div>');
    var ovl = document.getElementById('ovl');
    if (ovl) ovl.onclick = null;
    function markRead() {
      var maxId = items.reduce(function (m, n) { return Math.max(m, n.id); }, 0);
      return API.bildirimOkundu(maxId).then(function () { S.notifs.unread = Math.max(0, (S.notifs.unread || 0) - items.length); }).catch(function () {});
    }
    sh.querySelector('#as-ok').onclick = function () {
      sh.querySelector('#as-ok').disabled = true;
      var refs = items.map(function (n) { return n.ref; }).filter(Boolean);
      Promise.all(refs.map(function (id) { return API.atamaKarar(id, true).catch(function () {}); }))
        .then(function () {
          return markRead();
        }).then(function () {
          UI.closeSheet(); UI.toast('Paketler kabul edildi', 'success'); refresh(true);
        });
    };
    sh.querySelector('#as-rej').onclick = function () {
      sh.querySelector('#as-rej').disabled = true;
      var refs = items.map(function (n) { return n.ref; }).filter(Boolean);
      Promise.all(refs.map(function (id) {
        return API.atamaKarar(id, false).catch(function () {});
      })).then(function () {
        return markRead();
      }).then(function () {
        UI.closeSheet(); UI.toast('Paketler reddedildi, havuza döndü', 'success'); refresh(true);
      });
    };
  }

  function notifSheet() {
    var items = (S.notifs && S.notifs.items) || [];
    var sh = UI.openSheet('<h2>Bildirimler</h2>' + (items.length ? items.map(function (n) {
      return '<div class="notif"><small>' + dt(new Date(n.created_at * 1000).toISOString()) + '</small><div>' + esc(n.text) + '</div></div>';
    }).join('') : '<div class="empty">Bildirim yok.</div>') +
      '<button class="d" id="nf-clear" style="width:100%;margin-top:8px">Tümünü Temizle</button>' +
      '<button class="d" id="nf-close" style="width:100%;margin-top:6px">Kapat</button>', { onClose: function () { render(); } });
    sh.querySelector('#nf-close').onclick = function () { UI.closeSheet(); };
    sh.querySelector('#nf-clear').onclick = function () {
      var c = UI.openSheet('<h2>Tümünü temizle</h2><p>Tüm bildirimler silinsin mi?</p>' +
        '<button class="p" id="nc-yes">Evet, temizle</button><button class="d" id="nc-no">Hayır</button>');
      c.querySelector('#nc-no').onclick = function () { UI.closeSheet(); };
      c.querySelector('#nc-yes').onclick = function () {
        API.bildirimTemizle().then(function () {
          S.notifs = { items: [], unread: 0 };
          UI.closeSheet(); UI.toast('Bildirimler temizlendi', 'success'); renderIcons();
        }).catch(function (e) { UI.toast(e.message || 'Temizlenemedi', 'error'); });
      };
    };
    var maxId = items.reduce(function (m, n) { return Math.max(m, n.id); }, 0);
    if (maxId) {
      API.bildirimOkundu(maxId).then(function () {
        S.notifs.unread = 0;
        renderIcons();
      }).catch(function () {});
    }
  }

  /** Header (+): paket alma seçenekleri — QR Okut / Kod Gir. */
  function paketEkleSheet() {
    var sh = UI.openSheet(
      '<div class="pkadd"><h2>Paket Ekle</h2>' +
        '<button class="pkbtn qr" id="pa-qr"><i>' + QR_IKON + '</i>QR Okut</button>' +
        '<button class="pkbtn kod" id="pa-kod"><i class="ki">▤</i>Kod Gir</button>' +
        '<button class="pk-cancel" id="pa-x">Vazgeç</button>' +
      '</div>');
    sh.querySelector('#pa-qr').onclick = function () { UI.closeSheet(); atamaQrOku(); };
    sh.querySelector('#pa-kod').onclick = function () { UI.closeSheet(); atamaKodSor(); };
    sh.querySelector('#pa-x').onclick = function () { UI.closeSheet(); };
  }

  /** QR okut (Telegram yerel tarayıcı) — yoksa kod girme penceresi açılır. */
  function atamaQrOku() {
    var tg = window.Telegram && Telegram.WebApp;
    if (!tg || typeof tg.showScanQrPopup !== 'function') {
      UI.toast('QR tarayıcı yalnız Telegram uygulamasında çalışır; kodu elle girin', 'error');
      atamaKodSor();
      return;
    }
    try {
      tg.showScanQrPopup({ text: 'Restoranın ekranındaki QR\'ı okutun' }, function (veri) {
        var v = String(veri || '').trim();
        // Tam URL de gelebilir: ...?startapp=atama_<token>
        var eslesme = v.match(/atama[_-]?([0-9a-f]{32})/i);
        var token = eslesme ? eslesme[1] : (/^[0-9a-f]{32}$/i.test(v) ? v : '');
        if (!token) {
          UI.toast('Bu QR bir paket kodu değil', 'error');
          return false;   // taramaya devam
        }
        try { tg.closeScanQrPopup(); } catch (e) {}
        atamaTeklifSheet(token);
        return true;
      });
    } catch (e) {
      UI.toast('QR tarayıcı açılamadı; kodu elle girin', 'error');
      atamaKodSor();
    }
  }

  /** Kod girişi: 4 kutu + kendi tuş takımı (OS klavyesi yok). */
  function atamaKodSor() {
    var girilen = '';
    var mesgul = false;
    var tuslar = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'];
    var sh = UI.openSheet(
      '<div class="kodgir">' +
        '<p class="kg-lbl">4 haneli kodu girin</p>' +
        '<div class="kg-kutular" id="kg-kutular">' + [0, 1, 2, 3].map(function () { return '<span></span>'; }).join('') + '</div>' +
        '<div class="err" id="kg-err"></div>' +
        '<div class="kg-tuslar">' + tuslar.map(function (t) {
          if (t === '') return '<span class="kg-bos"></span>';
          return '<button class="kg-tus' + (t === '⌫' ? ' sil' : '') + '" data-t="' + t + '">' + t + '</button>';
        }).join('') + '</div>' +
      '</div>');

    var kutular = sh.querySelectorAll('#kg-kutular span');
    var err = sh.querySelector('#kg-err');
    function ciz() {
      for (var i = 0; i < 4; i++) {
        kutular[i].textContent = girilen[i] || '';
        kutular[i].className = girilen[i] ? 'dolu' : '';
      }
    }
    function gonder() {
      if (mesgul) return;
      mesgul = true;
      err.textContent = '';
      API.atamaAl({ code: girilen }).then(function () {
        UI.closeSheet();
        UI.toast('Paket alındı · açık paketlerinizde', 'success');
        S.tab = 'paketlerim';
        S.damga = '';
        refresh(true);
      }).catch(function (e) {
        mesgul = false;
        girilen = '';
        ciz();
        err.textContent = e.message || 'Paket alınamadı';
      });
    }
    Array.prototype.forEach.call(sh.querySelectorAll('.kg-tus'), function (b) {
      b.onclick = function () {
        var t = b.getAttribute('data-t');
        if (t === '⌫') girilen = girilen.slice(0, -1);
        else if (girilen.length < 4) girilen += t;
        ciz();
        if (girilen.length === 4) setTimeout(gonder, 120);
      };
    });
    ciz();
  }

  /** QR/yönlendirme ile gelen paket: kart göster → "Kabul et". */
  function atamaTeklifSheet(token) {
    API.atamaTeklif(token).then(function (t) {
      var sh = UI.openSheet(
        '<h2>📦 Paket kartı</h2>' +
        '<div class="card" style="padding:12px;margin-bottom:10px">' +
          '<div class="atam-l"><b>' + esc(t.restaurant || 'Restoran') + '</b></div>' +
          '<div class="atam-l"><span>Bölge</span><b>' + esc(t.region || 'Belirtilmedi') + '</b></div>' +
          '<div class="atam-l"><span>Ödeme</span><b>' + esc(t.payment || 'Belirtilmedi') + '</b></div>' +
          (t.note ? '<div class="atam-l"><span>Not</span><b>' + esc(t.note) + '</b></div>' : '') +
        '</div>' +
        '<button class="p" id="ta-ok">Kabul et</button>' +
        '<button class="g" id="ta-x" style="margin-top:6px">Vazgeç</button>');
      sh.querySelector('#ta-ok').onclick = function () {
        var b = sh.querySelector('#ta-ok');
        b.disabled = true;
        API.atamaAl({ token: token }).then(function () {
          UI.closeSheet();
          UI.toast('Paket alındı · açık paketlerinizde', 'success');
          S.tab = 'paketlerim';
          S.damga = '';
          refresh(true);
        }).catch(function (e) {
          b.disabled = false;
          UI.toast(e.message || 'Kabul edilemedi', 'error');
        });
      };
      sh.querySelector('#ta-x').onclick = function () { UI.closeSheet(); };
    }).catch(function (e) {
      UI.toast(e.message || 'Paket bulunamadı', 'error');
    });
  }

  /** Derin linkten gelen atama token'ı (QR → Telegram startapp). */
  function atamaToken() {
    try {
      var tg = window.Telegram && Telegram.WebApp;
      var sp = (tg && tg.initDataUnsafe && tg.initDataUnsafe.start_param) || '';
      if (!sp) sp = (window.TG && TG.startParam && TG.startParam()) || '';
      if (!sp) sp = new URLSearchParams(location.search).get('atama') || '';
      if (!sp) {
        var m = String(location.hash || '').match(/atama[_-]([0-9a-f]{32})/i);
        if (m) sp = m[1];
      }
      sp = String(sp || '').trim();
      var mm = sp.match(/atama[_-]?([0-9a-f]{32})/i);
      if (mm) return mm[1];
      if (!sp) return '';
      if (sp.indexOf('atama_') === 0) return sp.slice(6);   // startapp=atama_<token>
      if (sp.indexOf('atama=') === 0) return sp.slice(6);
      return /^[0-9a-f]{32}$/i.test(sp) ? sp : '';          // doğrudan token (?atama=<token>)
    } catch (e) { return ''; }
  }

  /** Kurye: restoran/yönetici iptal ettiğinde TAMAM'a kadar açık kalan bildirim. */
  function iptalBildirim() {
    if (S.iptalAcik) return;
    API.iptaller().then(function (r) {
      var it = (r && r.items && r.items[0]) || null;
      if (!it || S.iptalAcik) return;
      S.iptalAcik = it.id;
      var dk = it.minutes == null ? '—' : (it.minutes + ' dk');
      var ucret = it.fee ? money(it.fee) : 'hakediş yok';
      var sh = UI.openSheet(
        '<div class="iptalpop">' +
          '<div class="atampop-ic">🔴</div>' +
          '<h2>Sipariş iptal edildi</h2>' +
          '<p><b>' + esc(it.restaurant || 'Restoran') + '</b> siparişi iptal etti. Paket üzerinizden alındı.</p>' +
          '<div class="card" style="padding:12px;margin-bottom:10px;text-align:left">' +
            '<div class="atam-l"><span>Talep</span><b>#' + it.batch + '-' + it.number + '</b></div>' +
            '<div class="atam-l"><span>Bölge</span><b>' + esc(it.region || '—') + '</b></div>' +
            '<div class="atam-l"><span>Ödeme</span><b>' + esc(it.payment || '—') + '</b></div>' +
            '<div class="atam-l"><span>Geçen süre</span><b>' + dk + '</b></div>' +
            '<div class="atam-l"><span>Hakedişiniz</span><b class="hakedis">' + ucret + '</b></div>' +
            '<div class="atam-l"><span>İptal eden</span><b>' + esc(it.by_name || '—') + '</b></div>' +
            (it.reason ? '<div class="atam-l"><span>Neden</span><b>' + esc(it.reason) + '</b></div>' : '') +
          '</div>' +
          '<button class="p" id="ip-tamam">Tamam</button>' +
        '</div>');
      // Sabit ekran: dışına dokununca kapanmasın
      var ovl = document.getElementById('ovl');
      if (ovl) ovl.onclick = null;
      sh.querySelector('#ip-tamam').onclick = function () {
        API.iptalTamam(it.id).catch(function () {}).then(function () {
          S.iptalAcik = null;
          UI.closeSheet();
          S.damga = '';
          refresh(true);
        });
      };
    }).catch(function () {});
  }

  /**
   * RESTORAN: kurye iptal bildirimlerini kendi zamanlayıcısıyla izle.
   * Neden ayrı: restoran "Sipariş Ekle"/"Paketlerim"/"Rapor" sekmelerinde
   * /api/durum yoklaması çalışmıyor → bildirim kartı hiç açılmıyordu.
   */
  function startRestIptalWatch() {
    if (S.riptalWatch) return;
    S.riptalWatch = true;
    var dongu = function () {
      if (curRole() !== 'restoran' || document.hidden) return;
      if (UI.sheetOpen()) return;          // açık pencereyi bölme
      if (S.riptalAcik) return;
      restIptalBildirim();
    };
    setTimeout(dongu, 1500);
    setInterval(dongu, 25000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) dongu(); });
  }

  /** RESTORAN: kurye paketi iptal ettiğinde kart (kurye ekranındaki ile aynı dil). */
  function restIptalBildirim() {
    if (S.riptalAcik) return;
    API.restoranIptaller().then(function (r) {
      var it = (r && r.items && r.items[0]) || null;
      if (!it || S.riptalAcik) return;
      S.riptalAcik = it.id;
      var dk = it.minutes == null ? '—' : (it.minutes + ' dk');
      var ucret = it.fee ? money(it.fee) : 'ücret yok';
      var sh = UI.openSheet(
        '<div class="iptalpop">' +
          '<div class="atampop-ic">🔴</div>' +
          '<h2>Kurye siparişi iptal etti</h2>' +
          '<p><b>' + esc(it.courier_name || 'Kurye') + '</b> paketi teslim etmeden iptal etti. ' +
            'Paket artık açık değil; siparişi yeniden oluşturabilirsiniz.</p>' +
          '<div class="card" style="padding:12px;margin-bottom:10px;text-align:left">' +
            '<div class="atam-l"><span>Talep</span><b>#' + it.batch + '-' + it.number + '</b></div>' +
            '<div class="atam-l"><span>Bölge</span><b>' + esc(it.region || '—') + '</b></div>' +
            '<div class="atam-l"><span>Ödeme</span><b>' + esc(it.payment || '—') + '</b></div>' +
            '<div class="atam-l"><span>Geçen süre</span><b>' + dk + '</b></div>' +
            '<div class="atam-l"><span>Kurye hakedişi</span><b class="hakedis">' + ucret + '</b></div>' +
            '<div class="atam-l"><span>İptal eden</span><b>' + esc(it.by_name || '—') + ' (Kurye)</b></div>' +
            (it.reason ? '<div class="atam-l"><span>Neden</span><b>' + esc(it.reason) + '</b></div>' : '') +
          '</div>' +
          '<button class="p" id="rip-tamam">Tamam</button>' +
        '</div>');
      var ovl = document.getElementById('ovl');
      if (ovl) ovl.onclick = null;   // sabit ekran: dışına dokununca kapanmasın
      sh.querySelector('#rip-tamam').onclick = function () {
        API.restoranIptalTamam(it.id).catch(function () {}).then(function () {
          S.riptalAcik = null;
          UI.closeSheet();
          S.damga = '';
          refresh(true);
        });
      };
    }).catch(function () {});
  }

  function renderDrawer() {
    var d = $('drawer-nav');
    if (!d) return;
    var role = curRole();
    var u = (S.session && S.session.user) || {};
    var ad = String(u.name || (role === 'restoran' ? 'Restoran' : 'Kurye')).trim();
    var harf = (ad[0] || 'K').toUpperCase();
    var durum = !u.online ? 'offline' : (u.busy ? 'busy' : 'online');
    var durumAd = durum === 'online' ? 'Online' : durum === 'busy' ? ('Meşgul' + (u.busy_reason ? ' · ' + u.busy_reason : '')) : 'Offline';

    var h = '<div class="dw-user">' +
      '<span class="dw-av">' + esc(harf) + '</span>' +
      '<span class="dw-meta"><b>' + esc(ad) + '</b>' +
        '<small><i class="dw-dot ' + durum + '"></i>' + esc(durumAd) + '</small></span></div>';

    // Durum yalnız kuryede; sayfa sekmeleri (Havuz/Açık Paketler/Geçmiş) alt menüde olduğu için burada YOK.
    if (role !== 'restoran') {
      var sebepler = MESGUL_SEBEPLERI;
      var seciliSebep = u.busy ? (u.busy_reason || 'Mola') : null;
      var satir = function (kod, ad, sag) {
        var secili = durum === kod;
        return '<button class="dw-st ' + kod + (secili ? ' on' : '') + '" data-dst="' + kod + '">' +
          '<i class="dw-dot ' + kod + '"></i><span>' + ad + '</span>' + (sag || '') + '</button>';
      };
      var sebeplerGrid = '<div class="dw-why-list">' + sebepler.map(function (r) {
        return '<button class="dw-why-opt' + (seciliSebep === r ? ' on' : '') + '" data-why="' + esc(r) + '">' + esc(r) + '</button>';
      }).join('') + '</div>';

      h += '<h3 class="dw-h">Durum</h3><div class="dw-status">' +
        satir('online', 'Online') +
        satir('busy', 'Meşgul', S.durumAcik || durum === 'busy'
          ? (durum === 'busy' && !S.durumAcik ? '<em class="dw-why">' + esc(seciliSebep) + '</em>' : '<em class="dw-tick">✓</em>')
          : '') +
        (S.durumAcik ? sebeplerGrid : '') +   // sebepler Meşgul ile Offline ARASINDA açılır
        satir('offline', 'Offline') +
        '</div>';
    }

    h += '<div class="dw-bottom">' +
      '<button data-dt="sistem"><i>⚙</i><span>Sistem</span></button>' +
      '<button data-dt="profil"><i>👤</i><span>Profil</span></button>' +
      '<button data-dt="destek"><i>☎</i><span>Destek</span></button>' +
      '<button data-va="vardiya"><i>📅</i><span>Vardiyalarım</span></button>' +
      '<button data-da="refresh"><i>↻</i><span>Yenile</span></button>' +
      '<button data-da="logout" class="dw-exit"><i>⏻</i><span>Çıkış</span></button>' +
      '</div>';

    d.innerHTML = h;
    Array.prototype.forEach.call(d.querySelectorAll('[data-dt]'), function (b) {
      b.onclick = function () { S.tab = b.getAttribute('data-dt'); closeDrawer(); render(); refresh(false); };
    });
    Array.prototype.forEach.call(d.querySelectorAll('[data-va]'), function (b) {
      b.onclick = function () { closeDrawer(); location.href = '/vardiya'; };
    });
    Array.prototype.forEach.call(d.querySelectorAll('[data-dst]'), function (b) {
      b.onclick = function () {
        var st = b.getAttribute('data-dst');
        var aktif = (S.mine && S.mine.packages) ? S.mine.packages.length : 0;
        if (st !== 'online' && aktif > 0) {
          closeDrawer();
          setTimeout(function () { bilgiSheet('Durum değiştirilemedi', DURUM_KILIT_MSG); }, 120);
          return;
        }
        if (st === 'busy') {
          if (!S.durumAcik) { S.durumAcik = true; renderDrawer(); return; }
          S.durumAcik = false;
          renderDrawer();
          return;
        }
        closeDrawer();
        setKuryeDurum(st, null);
      };
    });
    Array.prototype.forEach.call(d.querySelectorAll('[data-why]'), function (b) {
      b.onclick = function () {
        var aktif = (S.mine && S.mine.packages) ? S.mine.packages.length : 0;
        if (aktif > 0) {
          closeDrawer();
          setTimeout(function () { bilgiSheet('Durum değiştirilemedi', DURUM_KILIT_MSG); }, 120);
          return;
        }
        S.durumAcik = false;
        setKuryeDurum('busy', b.getAttribute('data-why'), true);
      };
    });
    Array.prototype.forEach.call(d.querySelectorAll('[data-da]'), function (b) {
      b.onclick = function () {
        var a = b.getAttribute('data-da');
        if (a === 'logout') { localStorage.removeItem('loginToken'); localStorage.removeItem('loginTokenUser'); localStorage.removeItem('pinToken'); localStorage.removeItem('pinTokenUser'); location.reload(); return; }
        closeDrawer();
        if (a === 'refresh') hardReload();
      };
    });
  }

  function closeDrawer() {
    var d = $('drawer'), sc = $('dscrim');
    if (d) d.hidden = true;
    if (sc) sc.hidden = true;
  }
  function bindDrawer() {
    var sc = $('dscrim');
    if (sc) sc.onclick = closeDrawer;
  }

  function render() {
    updateWho();
    var ct = $('cta'); if (ct && !(curRole() === 'restoran' && S.tab === 'talep')) ct.innerHTML = '';
    var role = curRole();
    if (role === 'restoran') {
      if (S.tab === 'talep') renderTalep();
      else if (S.tab === 'rapor') renderRestRapor();
      else if (S.tab === 'sistem') renderSistem();
      else if (S.tab === 'destek') renderDestek();
      else if (S.tab === 'kurallar') renderKurallar();
    else if (S.tab === 'profil') renderProfil();
      else renderRestPaketlerim();
      renderDrawer();
      return;
    }
    if (S.tab === 'loglar') renderLogs();
    else if (S.tab === 'sistem') renderSistem();
    else if (S.tab === 'destek') renderDestek();
    else if (S.tab === 'kurallar') renderKurallar();
    else if (S.tab === 'profil') renderProfil();
    else if (S.tab === 'paketlerim') renderPaketlerim();
    else if (S.tab === 'gecmis') renderGecmis();
    else renderHavuz();
    renderIcons();
    renderDrawer();
  }

  function loadRest() {
    var f = S.tab === 'rapor' ? 'all' : S.restFilter;
    return Promise.all([
      API.paketlerimRestoran(f),
      API.atamalar().catch(function () { return { items: [] }; }),
    ]).then(function (r) {
      S.restItems = r[0];
      S.atamalar = (r[1] && r[1].items) || [];
      render();
    });
  }

  function refresh(full) {
    var ae = document.activeElement;
    if (ae && /^(INPUT|SELECT|TEXTAREA)$/.test(ae.tagName)) return Promise.resolve();
    var role = curRole();
    if (role === 'restoran') {
      if (S.tab === 'paketlerim') return loadRest().catch(function () {});
      // Rapor: sessiz yoklama YOK — yalnız sekme açılışı / aşağı çekme / ↻ (kota koruması)
      if (S.tab === 'rapor') { if (full) renderRestRapor(); return Promise.resolve(); }
      render();
      return Promise.resolve();
    }
    // Faz C: tek uç — havuz + teklifler + bildirimler (+ gerekiyorsa kendi paketlerim)
    var kendi = !!(full || S.tab === 'paketlerim');
    var jobs = [API.durumOzet(S.damga || '', kendi).then(function (r) {
      if (r && r.unchanged) return;
      S.damga = r.v || '';
      if (r.pool) S.pool = r.pool;
      if (r.vardiya) S.vardiya = r.vardiya;
      if (r.offers) S.offers = r.offers;
      if (r.notifs) S.notifs = r.notifs;
      if (r.mine) S.mine = r.mine;
    })];
    if (full || S.tab === 'gecmis') jobs.push(API.gecmis().then(function (r) { S.history = r; }));
    if (full || S.tab === 'kazanc' || (S.tab === 'gecmis' && S.histTab === 'kazanc')) jobs.push(API.kazanc(S.kazancRange, S.kazancDate).then(function (r) { S.earnings = r; }));
    return Promise.all(jobs).then(function () {
      render();
      if (curRole() === 'kurye' && (S.offers || []).length && !UI.sheetOpen()) offersPopup();
      var assigns = ((S.notifs && S.notifs.items) || []).filter(function (n) { return n.kind === 'assign' && n.id > ((S.notifs && S.notifs.last_read) || 0); });
      if (curRole() === 'kurye' && assigns.length && !UI.sheetOpen()) assignmentPopup(assigns);
      if (curRole() === 'kurye' && !S.iptalAcik) iptalBildirim();
      if (curRole() === 'restoran' && !S.riptalAcik) restIptalBildirim();
    }).catch(function (e) {
      // Sessiz yutma ekranı "Bağlanıyor…"da bırakıyordu → artık loglanır ve ekrana yazılır.
      try { API.log('REFRESH HATA: ' + ((e && e.message) || e)); } catch (x) {}
      if (e && e.maintenance) { bakimEkrani(e.message); return; }
      var m = $('mn');
      if (m && /Bağlanıyor/.test(m.textContent || '')) {
        m.innerHTML = '<div class="empty"><b>Bağlantı kurulamadı</b>' + esc((e && e.message) || 'Bilinmeyen hata') +
          '<br><small>Tekrar denemek için menüden çıkıp yeniden girin.</small></div>';
      }
    });
  }

  /* geri sayım (öncelik penceresi) */
  function tick() {
    var el = document.getElementById('prt');
    if (!el || !S.pool || !S.pool.priority) return;
    var left = Math.ceil((S.pool.priority.until - Date.now()) / 1000);
    if (left <= 0) { refresh(); return; }
    el.textContent = UI.clock(left);
  }

  /* ---------------- başlat ---------------- */
  function startSession(s) {
  S.session = s;
  S.role = s.role || 'courier';
  if (S.role === 'yonetici') { yoneticiEkrani(); return; }
  S.tab = S.role === 'restoran' ? 'talep' : 'havuz';
  var badge = document.getElementById('mode');
  if (badge) badge.textContent = (API.mode === 'real' ? 'CANLI' : 'MİMİK VERİ');
  if (API.mode !== 'real' && API.lastError) {
    var w = document.getElementById('authwarn');
    if (w) { w.hidden = false; w.textContent = 'Telegram kimliği alınamadı: ' + API.lastError + ' — Loglar sekmesinden ayrıntıya bakın.'; }
    if (/süresi doldu/i.test(API.lastError) && !sessionStorage.getItem('authReloaded')) {
      sessionStorage.setItem('authReloaded', '1');
      setTimeout(hardReload, 400);
      return;
    }
  }
  refresh(true);
  if (curRole() === 'restoran') startRestIptalWatch();
  // Adaptif: 10 sn (iş var) / 30 sn (boş) ± %20 jitter; sekme gizliyken istek atılmaz
  (function dongu() {
    setTimeout(function () {
      if (!document.hidden) refresh(false);
      dongu();
    }, yoklamaGecikme());
  })();
  setInterval(tick, 1000);
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) refresh(false);
  });
  }

  function pinGate(s) {
    API.pinDurum().then(function (d) {
      if (!d.has_pin) return renderPinCreate(s);
      var tok = localStorage.getItem('pinToken') || '';
      var tokUser = localStorage.getItem('pinTokenUser') || '';
      var exp = Number((tok.split('.')[0] || '0'));
      if (tok && String((s.user || {}).id) !== tokUser) { tok = ''; localStorage.removeItem('pinToken'); localStorage.removeItem('pinTokenUser'); }
      if (!window.__pinVerified && (!tok || exp < Math.floor(Date.now() / 1000))) return renderPinEnter(s, d.phone);
      window.__pinVerified = true;
      startSession(s);
    }).catch(function () { startSession(s); });
  }

  function renderPinCreate(s) {
    setHeader('PIN oluştur', '4 haneli güvenlik PIN’i');
    $('hdr-right').innerHTML = '';
    $('nv').innerHTML = '';
    $('mn').innerHTML = '<div class="card" style="padding:14px">' +
      '<p class="note">Uygulamayı her açtığınızda sorulacak 4 haneli PIN belirleyin.</p>' +
      '<div class="fld"><label>Yeni PIN</label><div class="pinwrap"><input id="pin1" inputmode="numeric" maxlength="4" type="password" placeholder="••••" autocomplete="new-password"><button type="button" class="eye" data-eye="pin1">👁</button></div></div>' +
      '<div class="fld"><label>PIN (tekrar)</label><div class="pinwrap"><input id="pin2" inputmode="numeric" maxlength="4" type="password" placeholder="••••" autocomplete="new-password"><button type="button" class="eye" data-eye="pin2">👁</button></div></div>' +
      '<div class="err" id="pinerr"></div>' +
      '<button class="p" id="pinsave" style="width:100%">PIN Oluştur</button></div>';
    $('pinsave').onclick = function () {
      var p1 = $('pin1').value.trim(), p2 = $('pin2').value.trim(), err = $('pinerr');
      err.textContent = '';
      if (!/^\d{4}$/.test(p1)) { err.textContent = 'PIN 4 haneli olmalı'; return; }
      if (p1 !== p2) { err.textContent = 'PIN’ler uyuşmuyor'; return; }
      API.pinOlustur(p1).then(function (r) {
        localStorage.setItem('pinToken', r.token);
        localStorage.setItem('pinTokenUser', String((s.user || {}).id));
        window.__pinVerified = true;
        UI.toast('PIN oluşturuldu', 'success');
        startSession(s);
      }).catch(function (e) { err.textContent = e.message || 'Oluşturulamadı'; });
    };
    Array.prototype.forEach.call(document.querySelectorAll('[data-eye]'), function (b) {
      b.onclick = function () {
        var inp = document.getElementById(b.getAttribute('data-eye'));
        if (!inp) return;
        inp.type = inp.type === 'password' ? 'text' : 'password';
        b.textContent = inp.type === 'password' ? '👁' : '🙈';
      };
    });
  }

  function renderPinChange() {
    setHeader('PIN Belirle', 'İlk giriş');
    $('hdr-right').innerHTML = '';
    $('nv').innerHTML = '';
    $('mn').innerHTML = '<div class="card" style="padding:14px">' +
      '<p class="note">Güvenlik için yöneticinizin verdiği PIN\'i değiştirin.</p>' +
      '<div class="fld"><label>Mevcut PIN</label><div class="pinwrap"><input id="pc-old" inputmode="numeric" maxlength="4" type="password" value="1234"><button type="button" class="eye" data-eye="pc-old">👁</button></div></div>' +
      '<div class="fld"><label>Yeni PIN</label><div class="pinwrap"><input id="pc-new" inputmode="numeric" maxlength="4" type="password" placeholder="••••"><button type="button" class="eye" data-eye="pc-new">👁</button></div></div>' +
      '<div class="fld"><label>Yeni PIN (tekrar)</label><div class="pinwrap"><input id="pc-new2" inputmode="numeric" maxlength="4" type="password" placeholder="••••"><button type="button" class="eye" data-eye="pc-new2">👁</button></div></div>' +
      '<div class="err" id="pc-err"></div>' +
      '<button class="p" id="pc-save" style="width:100%">Kaydet ve Devam Et</button></div>';
    $('pc-save').onclick = function () {
      var o = $('pc-old').value.trim(), n = $('pc-new').value.trim(), n2 = $('pc-new2').value.trim(), e = $('pc-err');
      e.textContent = '';
      if (!/^\d{4}$/.test(n)) { e.textContent = 'Yeni PIN 4 haneli olmalı'; return; }
      if (n !== n2) { e.textContent = 'PIN\'ler uyuşmuyor'; return; }
      if (n === o) { e.textContent = 'Yeni PIN eskisinden farklı olmalı'; return; }
      API.pinDegistir(o, n).then(function () {
        UI.toast('PIN güncellendi', 'success');
        location.reload();
      }).catch(function (err) { e.textContent = err.message || 'Güncellenemedi'; });
    };
    Array.prototype.forEach.call(document.querySelectorAll('[data-eye]'), function (b) {
      b.onclick = function () {
        var inp = document.getElementById(b.getAttribute('data-eye'));
        if (!inp) return;
        inp.type = inp.type === 'password' ? 'text' : 'password';
        b.textContent = inp.type === 'password' ? '👁' : '🙈';
      };
    });
  }

  /** Yönetici hesabı Mini App'te: salt okunur özet + panele geçiş. */
  var yoneticiGosterildi = false;
  function yoneticiEkrani() {
    if (yoneticiGosterildi) return;
    yoneticiGosterildi = true;
    setHeader('Yönetici', 'Salt okunur · işlemler panelde');
    $('hdr-right').innerHTML = '';
    $('nv').innerHTML = '';
    $('cta').innerHTML = '';
    $('mn').innerHTML =
      '<div class="card" style="padding:14px">' +
        '<b style="display:block;font-size:15px;margin-bottom:4px">Yönetim işlemleri web panelde</b>' +
        '<p class="note" style="margin-top:0">Bu ekran yalnız özet gösterir; paket atama, ödeme, vardiya gibi ' +
        'işlemler yönetim panelinden yapılır.</p>' +
        '<div id="ye-ozet" class="note">Yükleniyor…</div>' +
        '<button class="p" id="ye-git" style="width:100%;margin-top:12px">🖥 Yönetim panelini aç</button>' +
        '<button id="ye-vd" style="width:100%;margin-top:6px">📅 Vardiya sayfası</button>' +
      '</div>';
    $('ye-git').onclick = function () { location.href = '/admin'; };
    $('ye-vd').onclick = function () { location.href = '/vardiya'; };
    API.yonetim('saha').then(function (d) {
      var k = d.kurye || {}, s = d.sayac || {};
      $('ye-ozet').innerHTML =
        'Bugün: <b>' + (s.paket || 0) + '</b> paket · <b>' + (s.teslim || 0) + '</b> teslim · <b>' + (s.iptal || 0) + '</b> iptal<br>' +
        'Kurye: <b>' + (k.online || 0) + '</b> online · <b>' + (k.mesgul || 0) + '</b> meşgul · <b>' + (k.offline || 0) + '</b> offline<br>' +
        'Havuzda bekleyen: <b>' + (s.havuzda || 0) + '</b> · Geciken: <b>' + (s.geciken || 0) + '</b><br>' +
        'Ödenmeyen: <b>' + money(s.odenmeyen_tl || 0) + '</b>';
    }).catch(function () {
      $('ye-ozet').textContent = 'Özet alınamadı. Paneli açabilirsiniz.';
    });
  }

  function renderLogin() {
    setHeader('Giriş', 'Telefon ve PIN');
    $('hdr-right').innerHTML = '';
    $('nv').innerHTML = '';
    $('mn').innerHTML = '<div class="card" style="padding:14px">' +
      '<div class="fld"><label>Telefon</label><input id="lgphone" inputmode="tel" autocomplete="tel" placeholder="05xx xxx xx xx"></div>' +
      '<div class="fld"><label>4 haneli PIN</label><div class="pinwrap"><input id="lgpin" inputmode="numeric" maxlength="4" type="password" autocomplete="current-password" placeholder="••••"><button type="button" class="eye" data-eye="lgpin">👁</button></div></div>' +
      '<div class="err" id="lgerr"></div>' +
      '<button class="p" id="lgok" style="width:100%">Giriş Yap</button>' +
      '<p class="note" style="margin-top:10px">Hesabınız yoksa yöneticinizden talep edin. İlk girişte PIN değiştirmeniz istenir.</p>' +
      '<div class="testwarn">TEST GİRİŞİ · tüm PIN’ler 1234 · kaldırılacak</div>' +
      '<div id="lglistbox"><p class="note">Kullanıcılar yükleniyor…</p></div></div>';
    $('lgok').onclick = function () {
      var phone = ($('lgphone').value || '').trim(), pin = ($('lgpin').value || '').trim(), err = $('lgerr');
      err.textContent = '';
      if (phone.replace(/\D/g, '').length < 3) { err.textContent = 'Telefon numarasını tam girin'; return; }
      if (!/^\d{4}$/.test(pin)) { err.textContent = 'PIN 4 haneli olmalı'; return; }
      $('lgok').disabled = true;
      API.giris(phone, pin).then(function (r) {
        localStorage.setItem('loginToken', r.token);
        localStorage.setItem('loginTokenUser', String(r.id));
        localStorage.removeItem('pinToken');
        localStorage.removeItem('pinTokenUser');
        if (r.pin_must_change) { renderPinChange(); return; }
        if (r.role === 'yonetici') { yoneticiEkrani(); return; }
        location.reload();
      }).catch(function (e) { $('lgok').disabled = false; err.textContent = e.message || 'Giriş yapılamadı'; });
    };
    Array.prototype.forEach.call(document.querySelectorAll('[data-eye]'), function (b) {
      b.onclick = function () {
        var inp = document.getElementById(b.getAttribute('data-eye'));
        if (!inp) return;
        inp.type = inp.type === 'password' ? 'text' : 'password';
        b.textContent = inp.type === 'password' ? '👁' : '🙈';
      };
    });
    API.girisKullanicilar().then(function (r) {
      var box = $('lglistbox');
      var items = r.items || [];
      var order = function (x) { return x.role === 'restoran' ? 0 : x.role === 'kurye' ? 1 : 2; };
      items.sort(function (a, b) { return order(a) - order(b) || String(a.name).localeCompare(String(b.name)); });
      var rows = [];
      items.forEach(function (x) {
        var id = String(x.phone || x.id).replace(/\D/g, '').slice(-10);
        var label = x.role === 'yonetici' ? 'Yönetici' : x.role === 'restoran' ? 'Restoran' : 'Kurye';
        rows.push({ id: id, name: x.name, label: label });
      });
      box.innerHTML = '<div class="testlist">' + rows.map(function (x) {
        return '<button data-phone="' + esc(x.id) + '"><b>' + esc(x.name) + ' <em>' + x.label + '</em></b>' +
          '<span>' + esc(x.id) + ' · PIN ' + esc(r.pin || '1234') + '</span></button>';
      }).join('') + '</div>';
      Array.prototype.forEach.call(box.querySelectorAll('[data-phone]'), function (b) {
        b.onclick = function () {
          Array.prototype.forEach.call(box.querySelectorAll('[data-phone]'), function (x) { x.classList.remove('on'); });
          b.classList.add('on');
          $('lgphone').value = b.getAttribute('data-phone');
          $('lgpin').value = r.pin || '1234';
          $('lgok').focus();
        };
      });
    }).catch(function (e) {
      var box = $('lglistbox');
      if (box) box.innerHTML = '<p class="err">' + esc(e.message || 'Kullanıcı listesi alınamadı') + '</p>';
    });
  }

  function renderPinEnter(s, phone) {
    setHeader('Giriş', 'PIN ile devam');
    $('hdr-right').innerHTML = '';
    $('nv').innerHTML = '';
    $('mn').innerHTML = '<div class="card" style="padding:14px">' +
      '<p class="note">Telefon: <b>' + esc(phone || '—') + '</b></p>' +
      '<div class="fld"><label>4 haneli PIN</label><input id="pin" inputmode="numeric" maxlength="4" type="password"></div>' +
      '<div class="err" id="pinerr"></div>' +
      '<button class="p" id="pinok" style="width:100%">Giriş Yap</button></div>';
    $('pinok').onclick = function () {
      var pin = $('pin').value.trim(), err = $('pinerr');
      err.textContent = '';
      if (!/^\d{4}$/.test(pin)) { err.textContent = 'PIN 4 haneli olmalı'; return; }
      API.pinDogrula(pin).then(function (r) {
        localStorage.setItem('pinToken', r.token);
        localStorage.setItem('pinTokenUser', String((s.user || {}).id));
        window.__pinVerified = true;
        startSession(s);
      }).catch(function (e) { err.textContent = e.message || 'Hatalı PIN'; });
    };
  }

  // Adaptif yoklama gecikmesi: iş varken 10 sn, boşta 30 sn (±%20 jitter). Sekme gizliyken döngü durur.
  // DİKKAT: bu fonksiyon MODÜL kapsamında olmalı — boot() ve pinGate() ikisi de kullanır.
  function yoklamaGecikme() {
    var isVar = 0;
    if (S.mine && S.mine.packages) isVar += S.mine.packages.length;
    if (S.pool && S.pool.packages) isVar += S.pool.packages.length;
    var taban = isVar > 0 ? 10000 : 30000;
    return (window.API && API.jitter) ? API.jitter(taban, 0.2) : taban;
  }

  function boot() {
    sessionStorage.removeItem('actAs');
    API.init().catch(function (e) {
      if (e && e.code === 'maintenance') { bakimEkrani(e.message); return null; }
      throw e;
    }).then(function (s) {
      if (!s) return;
      if (API.mode === 'real' && !localStorage.getItem('loginToken')) { renderLogin(); return; }
      if (s && s.role === 'yonetici') { yoneticiEkrani(); return; }
      if (s && s.need_login) { renderLogin(); return; }

      if (API.mode === 'real' && !localStorage.getItem('loginToken') && s && s.role !== 'yonetici') { pinGate(s); return; }
      S.session = s;
      S.role = s.role || 'courier';
      if (S.role === 'yonetici') { yoneticiEkrani(); return; }
      S.tab = S.role === 'restoran' ? 'talep' : 'havuz';
      var badge = document.getElementById('mode');
      if (badge) badge.textContent = (API.mode === 'real' ? 'CANLI' : 'MİMİK VERİ');
      if (API.mode !== 'real' && API.lastError) {
        var w = document.getElementById('authwarn');
        if (w) { w.hidden = false; w.textContent = 'Telegram kimliği alınamadı: ' + API.lastError + ' — Loglar sekmesinden ayrıntıya bakın.'; }
        if (/süresi doldu/i.test(API.lastError) && !sessionStorage.getItem('authReloaded')) {
          sessionStorage.setItem('authReloaded', '1');
          setTimeout(hardReload, 400);
          return;
        }
      }
      refresh(true);
      if (S.role === 'restoran') startRestIptalWatch();   // kurye iptal bildirimleri (bağımsız zamanlayıcı)
      // QR ile gelen atama isteği (kurye onayı)
      S.sonAtamaToken = atamaToken();
      if (S.sonAtamaToken) setTimeout(function () { atamaTeklifSheet(S.sonAtamaToken); }, 500);
      // Uygulama açıkken Telegram yeni start_param ile geri dönerse (yeniden boot olmaz) yakala
      var tokenBekle = function () {
        var t = atamaToken();
        if (t && t !== S.sonAtamaToken) {
          S.sonAtamaToken = t;
          if (!UI.sheetOpen()) atamaTeklifSheet(t);
        }
      };
      setInterval(tokenBekle, 1500);
      document.addEventListener('visibilitychange', function () { if (!document.hidden) tokenBekle(); });
      // Adaptif yoklama: iş varken 10 sn, boşta 30 sn (senkron dalgayı jitter kırar)
      (function dongu() {
        setTimeout(function () {
          if (!document.hidden) refresh(false);
          dongu();
        }, yoklamaGecikme());
      })();
      setInterval(tickElapsed, 30000);
      setInterval(tick, 1000);
      document.addEventListener('visibilitychange', function () {
        if (!document.hidden) refresh(false);
      });
    }).catch(function (e) {
      if (e && e.code === 'pin_change_required') { renderPinChange(); return; }
      if (!e || e.status === 401 || e.status === 403 || e.code === 'login_required' || e.code === 'need_login') {
        renderLogin();
        return;
      }
      $('hdr-right').innerHTML = '';
      $('nv').innerHTML = '';
      $('mn').innerHTML = '<div class="empty"><b>Bağlantı kurulamadı</b>' + esc(e.message || '') +
        '<br><br>İnternet bağlantınızı kontrol edip tekrar deneyin.</div>';
    });
  }

  window.addEventListener('online', function () { qRun(); });
  setInterval(function () { if (!document.hidden) qRun(); }, 30000);
  window.addEventListener('error', function (e) { if (window.API && API.log) API.log('JS hata: ' + (e.message || e.error)); });
  window.addEventListener('unhandledrejection', function (e) { if (window.API && API.log) API.log('Promise hata: ' + (e.reason && e.reason.message ? e.reason.message : e.reason)); });
  function bindPullToRefresh() {
    var ptr = { start: null, dist: 0 };
    var el = function () { return document.getElementById('ptr'); };
    function reset() { ptr.start = null; ptr.dist = 0; var e = el(); if (e) e.hidden = true; }
    document.addEventListener('touchstart', function (e) {
      if (UI.sheetOpen() || window.scrollY > 0 || e.touches.length !== 1) return;
      var t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
      ptr.start = e.touches[0].clientY; ptr.dist = 0;
    }, { passive: true });
    document.addEventListener('touchmove', function (e) {
      if (ptr.start == null || e.touches.length !== 1) return;
      var d = e.touches[0].clientY - ptr.start;
      if (d <= 0) { var e0 = el(); if (e0) e0.hidden = true; return; }
      ptr.dist = d;
      var ind = el();
      if (ind && d > 20) {
        ind.hidden = false;
        ind.textContent = d > 80 ? 'Bırakın, yenileniyor…' : '↓ Yenilemek için çekin';
      }
    }, { passive: true });
    document.addEventListener('touchend', function () {
      if (ptr.start == null) return;
      var d = ptr.dist; reset();
      if (d > 80) { refresh(true); UI.toast('Yenilendi', 'success'); }
    }, { passive: true });
  }

  document.addEventListener('DOMContentLoaded', function () { bindPullToRefresh(); bindDrawer(); boot(); });
})();
