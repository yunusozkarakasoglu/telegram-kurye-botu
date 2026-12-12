/* ==========================================================================
   admin.js — Yönetici paneli (masaüstü web)
   Aynı /api/* sözleşmesini kullanır; sözleşme: docs/API-SOZLESME.md
   ========================================================================== */
(function () {
  'use strict';
  var $ = UI.$, esc = UI.esc, money = UI.money, kmf = UI.km, dt = UI.dt;

  var S = { tab: 'anasayfa', homeTab: 'ozet', kuryeTab: 'list', restTab: 'list', data: {}, session: null, ozetGroup: '' };

  var TABS = [
    ['ozet', 'Canlı Saha'], ['havuz', 'Havuz'], ['sontalepler', 'Son Talepler'], ['iptaller', 'İptal Siparişler'],
    ['bolgeler', 'Bölgeler'], ['restoranlar', 'Restoranlar'], ['kuryeler', 'Kuryeler'],
    ['kuryedurum', 'Kurye Durumu'], ['rapor', 'Raporlar'], ['odemeler', 'Ödemeler'], ['cari', 'Kredi / Cari'], ['mesaj', 'Mesaj'],
    ['profil', 'Profil'], ['ayarlar', 'Ayarlar']
  ];

  function head(t, s) { $('adm-title').textContent = t; $('adm-sub').textContent = s || ''; }
  // Anasayfa tek görünüm: Canlı Saha. İç sekmeler kaldırıldı.
  function renderTabs() {
    var el = $('adm-tabs');
    if (!el) return;
    el.innerHTML = '';
    el.hidden = true;
  }

  /* ---------- menü ikonları (inline SVG · CDN yok) ---------- */
  var ICONS = {
    saha: '<svg viewBox="0 0 24 24"><path d="M3 12h4l3 8 4-16 3 8h4"/></svg>',
    kuryeler: '<svg viewBox="0 0 24 24"><circle cx="6" cy="17" r="3"/><circle cx="18" cy="17" r="3"/><path d="M9 17h6"/><path d="M6 14l3-7h5l3 7"/></svg>',
    restoranlar: '<svg viewBox="0 0 24 24"><path d="M4 10h16v9a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z"/><path d="M4 10l2-6h12l2 6"/></svg>',
    kuryedurum: '<svg viewBox="0 0 24 24"><path d="M12 21s7-6.6 7-11a7 7 0 1 0-14 0c0 4.4 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>',
    vardiya: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 11h18"/><path d="M8 15h3M8 18h6"/></svg>',
    rapor: '<svg viewBox="0 0 24 24"><path d="M4 20V6"/><path d="M4 20h16"/><path d="M8 18v-6M13 18V8M18 18v-4"/></svg>',
    odemeler: '<svg viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18"/><circle cx="17" cy="15" r="1.5"/></svg>',
    mesaj: '<svg viewBox="0 0 24 24"><path d="M21 15a2 2 0 0 1-2 2H8l-4 4V5a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2z"/></svg>',
    ayarlar: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/></svg>',
    bakim: '<svg viewBox="0 0 24 24"><path d="M12 3l7 3v6c0 4.4-3 8-7 9-4-1-7-4.6-7-9V6z"/></svg>',
    bilgi: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v6"/><circle cx="12" cy="7.8" r=".9" fill="currentColor" stroke="none"/></svg>',
    profil: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="3.5"/><path d="M5 20c0-3.5 3.1-6 7-6s7 2.5 7 6"/></svg>',
    yenile: '<svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20 4v5h-5"/></svg>',
    cikis: '<svg viewBox="0 0 24 24"><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3"/><path d="M10 8l-4 4 4 4"/><path d="M6 12h9"/></svg>'
  };

  function navItem(key, label, bdg, bdgCls) {
    var on = S.tab === key || (key === 'saha' && (S.tab === 'anasayfa' || S.tab === 'saha'));
    return '<button class="p-nav-item' + (on ? ' on' : '') + '" data-t="' + key + '">' +
      '<span class="p-ico">' + (ICONS[key] || '') + '</span>' +
      '<span class="p-lbl">' + label + '</span>' +
      (bdg ? '<span class="p-bdg ' + (bdgCls || '') + '">' + bdg + '</span>' : '') +
      '</button>';
  }

  /** Sol menü: gruplu (SAHA · OPERASYON · SİSTEM) + alt işlemler. */
  function nav() {
    var el = $('adm-nav');
    if (!el) return;
    el.innerHTML =
      '<div class="p-nav-sec">SAHA</div>' +
      navItem('saha', 'Canlı Saha', S.pillHavuz ? String(S.pillHavuz) : '', 'warn') +
      '<div class="p-nav-sec">OPERASYON</div>' +
      navItem('kuryeler', 'Kuryeler') +
      navItem('restoranlar', 'Restoranlar') +
      navItem('kuryedurum', 'Kurye Durumu') +
      navItem('vardiya', 'Vardiyalar') +
      navItem('rapor', 'Raporlar') +
      navItem('odemeler', 'Ödemeler', S.pillOdenmeyen ? String(S.pillOdenmeyen) : '', 'warn') +
      navItem('cari', 'Kredi / Cari') +
      navItem('mesaj', 'Mesaj') +
      '<div class="p-nav-sec">SİSTEM</div>' +
      navItem('ayarlar', 'Sistem') +
      navItem('bakim', 'Bakım / Yedek') +
      navItem('bilgi', 'Bilgi') +
      navItem('profil', 'Profil') +
      '<div class="p-nav-sep"></div>' +
      '<button class="p-nav-item" id="adm-refresh"><span class="p-ico">' + ICONS.yenile + '</span><span class="p-lbl">Yenile</span></button>' +
      '<button class="p-nav-item" id="adm-logout"><span class="p-ico">' + ICONS.cikis + '</span><span class="p-lbl">Çıkış</span></button>';
    Array.prototype.forEach.call(el.querySelectorAll('[data-t]'), function (b) {
      b.onclick = function () {
        S.tab = b.getAttribute('data-t');
        document.body.classList.remove('p-open');
        render();
      };
    });
    var rf = document.getElementById('adm-refresh');
    if (rf) rf.onclick = function () {
      document.body.classList.remove('p-open');
      render();
      UI.toast('Yenilendi', 'success');
    };
    var lo = document.getElementById('adm-logout');
    if (lo) lo.onclick = function () {
      if (window.ADMLogin) { ADMLogin.logout(); return; }
      localStorage.removeItem('loginToken'); localStorage.removeItem('loginTokenUser');
      localStorage.removeItem('pinToken'); localStorage.removeItem('pinTokenUser');
      location.replace('/');
    };
  }

  /** Üst bar sayaçları (Canlı Saha verisinden beslenir). */
  function pills(k, s) {
    var on = document.getElementById('adm-online');
    var pool = document.getElementById('adm-pool');
    if (k && typeof k.online !== 'undefined') {
      if (on) {
        on.textContent = k.online;
        if (on.parentNode && k.mesgul) on.parentNode.title = k.mesgul + ' meşgul · ' + (k.offline || 0) + ' çevrimdışı';
      }
      S.pillHavuz = s && typeof s.havuzda !== 'undefined' ? s.havuzda : S.pillHavuz;
    }
    if (s && typeof s.havuzda !== 'undefined') {
      if (pool) pool.textContent = s.havuzda;
      S.pillHavuz = s.havuzda;
    }
    if (s && typeof s.odenmeyen_adet !== 'undefined') S.pillOdenmeyen = s.odenmeyen_adet;
  }

  /** Üst bar araması: o anki ekrandaki tablo satırlarını/metin satırlarını süzer. */
  function filtrele(q) {
    var body = document.getElementById('adm-body');
    if (!body) return;
    var ara = String(q || '').trim().toLocaleLowerCase('tr');
    var satirlar = body.querySelectorAll('table tr, .srow, .listline');
    Array.prototype.forEach.call(satirlar, function (el) {
      if (el.querySelector('th')) return;
      var var_mi = !ara || (el.textContent || '').toLocaleLowerCase('tr').indexOf(ara) >= 0;
      el.style.display = var_mi ? '' : 'none';
    });
  }

  function bindSearch() {
    var inp = document.getElementById('adm-search');
    if (!inp || inp.dataset.bound) return;
    inp.dataset.bound = '1';
    var z = null;
    inp.addEventListener('input', function () {
      clearTimeout(z);
      z = setTimeout(function () { filtrele(inp.value); }, 150);
    });
    inp.addEventListener('search', function () { filtrele(inp.value); });
  }

  /* ---------- masaüstü tablo yardımcıları ---------- */
  /** Tablo başlığı aç (kapanışı tblEnd yapar). */
  function tbl(heads) {
    return '<div class="tw"><table class="p-tbl"><thead><tr>' + heads.join('') + '</tr></thead><tbody>';
  }
  /** Boş tablo satırı. */
  function tblEmpty(cols, mesaj) {
    return '<tr><td colspan="' + cols + '" class="tw-empty">' + esc(mesaj || 'Kayıt yok') + '</td></tr>';
  }
  /** Sıralanabilir başlık hücresi. */
  function thSort(state, key, ad, sayi) {
    var ok = state.k === key ? (state.d > 0 ? ' ▲' : ' ▼') : '';
    return '<th' + (sayi ? ' class="num"' : '') + '><button class="th-sort" data-sort="' + key + '">' + esc(ad) + ok + '</button></th>';
  }
  /** Toplu işlem çubuğu (seçim yokken gizli). */
  function bulkBar(etiket) {
    return '<div class="bulkbar" id="bulkbar" hidden><b id="bulk-n">0</b> seçili' +
      '<span class="sp"></span><button class="p-btn" data-bulk="toggle">' + (etiket || 'Durumu değiştir') + '</button></div>';
  }
  /** Seçim kutuları + toplu işlem bağlama. */
  function bindBulk() {
    var wrap = $('adm-body');
    if (!wrap) return;
    var allBox = wrap.querySelector('#sel-all');
    var bar = wrap.querySelector('#bulkbar');
    function kutular() { return Array.prototype.slice.call(wrap.querySelectorAll('[data-sel]')); }
    function secilen() {
      return kutular().filter(function (b) { return b.checked; }).map(function (b) { return Number(b.getAttribute('data-sel')); });
    }
    function guncelle() {
      var n = secilen().length;
      if (!bar) return;
      bar.hidden = n === 0;
      var c = bar.querySelector('#bulk-n');
      if (c) c.textContent = n;
    }
    if (allBox) allBox.onchange = function () {
      kutular().forEach(function (b) { b.checked = allBox.checked; });
      guncelle();
    };
    kutular().forEach(function (b) { b.onchange = guncelle; });
    if (bar) {
      Array.prototype.forEach.call(bar.querySelectorAll('[data-bulk]'), function (btn) {
        btn.onclick = function () {
          var ids = secilen();
          if (!ids.length) return;
          UI.onay('Hesap durumu', ids.length + ' hesap için durum değiştirilsin mi?', 'Değiştir').then(function (evet) {
          if (!evet) { btn.disabled = false; return; }
          btn.disabled = true;
          var sira = Promise.resolve(), n = 0;
          ids.forEach(function (id) {
            sira = sira.then(function () {
              return API.yonetim('hesap', { id: id, action: 'toggle' }).then(function () { n++; });
            });
          });
          sira.then(function () { UI.toast(n + ' hesap güncellendi', 'success'); render(); })
            .catch(function (e) { UI.toast(e.message || 'İşlem başarısız', 'error'); btn.disabled = false; });
          });
        };
      });
    }
    guncelle();
  }
  /** Sıralama başlıklarına tıklama. */
  function bindSort(state, yeniden) {
    Array.prototype.forEach.call($('adm-body').querySelectorAll('[data-sort]'), function (b) {
      b.onclick = function () {
        var k = b.getAttribute('data-sort');
        if (state.k === k) state.d = -state.d;
        else { state.k = k; state.d = 1; }
        yeniden();
      };
    });
  }
  /** CSV indir (Excel uyumlu: BOM + noktalı virgül). */
  function csvIndir(ad, satirlar) {
    var govde = satirlar.map(function (r) {
      return r.map(function (c) {
        var t = String(c == null ? '' : c).replace(/"/g, '""');
        return '"' + t + '"';
      }).join(';');
    }).join('\r\n');
    var blob = new Blob(['\ufeff' + govde], { type: 'text/csv;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = ad;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
    UI.toast('CSV indirildi', 'success');
  }

  function panel(html) { var el = $('adm-body'); el.innerHTML = html; return el; }
  /** Ayarlar sekmeleri: içerik #ay-body'ye yazılır, sekme çubuğu korunur. */
  function panelAy(html) {
    var el = document.getElementById('ay-body') || document.getElementById('adm-body');
    el.innerHTML = html;
    return el;
  }

  /* ---------------- ekranlar ---------------- */
  function ozetFiltreSheet() {
    var f = S.ozetFilter || {};
    var gun = function (off) { var d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + off); return d; };
    var iso = function (d) { return d.toISOString().slice(0, 10); };
    var bas = f.from ? new Date(f.from * 1000) : gun(0);
    var bit = f.to ? new Date((f.to - 1) * 1000) : gun(0);
    var sec = { preset: f.preset || 'today', status: f.status || '', pay: f.pay || '', grup: f.grup || '' };
    var sh = UI.openSheet(
      '<div class="sheethead"><h2>Filtrele</h2><div class="shead-acts">' +
        '<button class="sheetc" id="of-clear" title="Filtreyi temizle">↺</button>' +
        '<button class="sheetx" id="of-x" title="Kapat">✕</button></div></div>' +
      '<div class="fld"><label>Zaman</label><div class="seg four">' +
        [['today', 'Bugün'], ['yesterday', 'Dün'], ['range', 'Tarih aralığı'], ['all', 'Tümü']].map(function (x) {
          return '<button data-t="' + x[0] + '" class="' + (sec.preset === x[0] ? 'on' : '') + '">' + x[1] + '</button>';
        }).join('') + '</div></div>' +
      '<div id="of-dates" style="display:' + (sec.preset === 'range' ? 'block' : 'none') + '">' +
        '<div class="fld"><label>Başlangıç</label><input id="of-from" type="date" value="' + iso(bas) + '"></div>' +
        '<div class="fld"><label>Bitiş</label><input id="of-to" type="date" value="' + iso(bit) + '"></div>' +
      '</div>' +
      '<div class="fld"><label>Durum</label><div class="seg two">' +
        [['', 'Tümü'], ['havuz', 'Havuzda bekliyor'], ['kabul', 'Kabul edildi'], ['aktarim', 'Aktarım onayı'],
         ['yolda', 'Kuryede / Yolda'], ['teslim', 'Teslim edildi'], ['iptal', 'İptal edildi'], ['late', 'Gecikenler']]
          .map(function (x) { return '<button data-st="' + x[0] + '" class="' + (sec.status === x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') +
      '</div></div>' +
      '<div class="fld"><label>Ödeme durumu</label><div class="seg four">' +
        [['', 'Tümü'], ['var', 'Ödeme alındı'], ['yok', 'Ödeme alınmadı']].map(function (x) {
          return '<button data-pay="' + x[0] + '" class="' + (sec.pay === x[0] ? 'on' : '') + '">' + x[1] + '</button>';
        }).join('') + '</div></div>' +
      '<div class="fld"><label>Grupla</label><div class="seg four">' +
        [['', 'Yok'], ['region', 'Bölgeye'], ['restaurant', 'Restorana']].map(function (x) {
          return '<button data-grup="' + x[0] + '" class="' + (sec.grup === x[0] ? 'on' : '') + '">' + x[1] + '</button>';
        }).join('') + '</div></div>' +
      '<button class="p" id="of-apply" style="width:100%">Filtrele</button>');

    Array.prototype.forEach.call(sh.querySelectorAll('[data-t],[data-st],[data-pay],[data-grup]'), function (b) {
      b.onclick = function () {
        var grup = b.parentElement;
        var attr = b.hasAttribute('data-t') ? 'data-t' : b.hasAttribute('data-st') ? 'data-st'
          : b.hasAttribute('data-pay') ? 'data-pay' : 'data-grup';
        var v = b.getAttribute(attr);
        if (attr === 'data-t') sec.preset = v;
        else if (attr === 'data-st') sec.status = v;
        else if (attr === 'data-pay') sec.pay = v;
        else sec.grup = v;
        Array.prototype.forEach.call(grup.children, function (x) { x.classList.remove('on'); });
        b.classList.add('on');
        if (attr === 'data-t') {
          if (v === 'today' || v === 'yesterday') {
            var d0 = v === 'yesterday' ? gun(-1) : gun(0);
            sh.querySelector('#of-from').value = iso(d0);
            sh.querySelector('#of-to').value = iso(d0);
          }
          sh.querySelector('#of-dates').style.display = v === 'range' ? 'block' : 'none';
        }
      };
    });
    sh.querySelector('#of-x').onclick = function () { UI.closeSheet(); };
    sh.querySelector('#of-clear').onclick = function () {
      S.ozetFilter = { preset: 'today', from: null, to: null, status: '', pay: '', grup: '' };
      UI.closeSheet(); viewOzet();
    };
    sh.querySelector('#of-apply').onclick = function () {
      var from = null, to = null;
      if (sec.preset === 'all') { from = null; to = null; }
      else if (sec.preset === 'today' || sec.preset === 'yesterday') {
        var d0 = sec.preset === 'yesterday' ? gun(-1) : gun(0);
        from = Math.floor(d0.getTime() / 1000); to = from + 86400;
      } else {
        var fs = sh.querySelector('#of-from').value, ts = sh.querySelector('#of-to').value;
        if (!fs || !ts) { UI.toast('Başlangıç ve bitiş seçin', 'error'); return; }
        from = Math.floor(new Date(fs + 'T00:00:00').getTime() / 1000);
        to = Math.floor(new Date(ts + 'T23:59:59').getTime() / 1000);
        if (from > to) { UI.toast('Bitiş, başlangıçtan önce olamaz', 'error'); return; }
      }
      S.ozetFilter = { preset: sec.preset, from: from, to: to, status: sec.status, pay: sec.pay, grup: sec.grup };
      UI.closeSheet(); viewOzet();
    };
  }

  /** Saha sayfası içeriği: sekme çubuğu korunsun diye #saha-body'ye yazar. */
  function panelSaha(html) {
    var el = document.getElementById('saha-body') || document.getElementById('adm-body');
    el.innerHTML = html;
    return el;
  }

  /** BAKIM/YEDEK — iki sekme: Yedekler · Bilgi. */
  function viewBakim() {
    var alt = S.bakimTab === 'bilgi' ? 'bilgi' : 'yedek';
    head('Bakım / Yedek', alt === 'bilgi' ? 'Yedekleme mimarisi' : 'Bakım modu · son yedekler');
    panel('<div class="seg two" id="bk-seg">' +
      '<button data-bk="yedek" class="' + (alt === 'yedek' ? 'on' : '') + '">Yedekler</button>' +
      '<button data-bk="bilgi" class="' + (alt === 'bilgi' ? 'on' : '') + '">Bilgi</button>' +
      '</div><div id="bk-body"></div>');
    Array.prototype.forEach.call(document.querySelectorAll('[data-bk]'), function (b) {
      b.onclick = function () { S.bakimTab = b.getAttribute('data-bk'); viewBakim(); };
    });
    if (alt === 'bilgi') bilgiIcerik(document.getElementById('bk-body'), true);
    else bakimYedekler();
  }

  function bakimYedekler() {
    API.yonetim('bakim').then(function (b) {
      var host = document.getElementById('bk-body');
      host.innerHTML =
        '<div class="card" style="padding:14px;margin-bottom:12px">' +
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">' +
            '<div><b>Bakım modu</b><div class="note" style="margin-top:2px">' +
              (b.acik ? 'AÇIK — kurye/restoran işlem yapamaz, kuyruk korunur.'
                      : 'Kapalı — sistem normal çalışıyor.') +
              (b.kaynak === 'env' ? ' <b>(env ile sabitlenmiş)</b>' : '') + '</div></div>' +
            '<button class="' + (b.acik ? 'd' : 'p') + '" id="bk-toggle" style="min-width:110px">' +
              (b.acik ? 'Kapat' : 'Aç') + '</button>' +
          '</div>' +
        '</div>' +
        '<h3 style="font-size:15px;margin:14px 0 6px">⚡ Cloudflare · zamana dönüş <span class="note">(son 30 gün)</span></h3>' +
        '<div id="bk-zaman"></div>' +
        '<h3 style="font-size:15px;margin:16px 0 6px">🗂️ GitHub yedekleri</h3>' +
        '<div id="bk-ayar" class="note" style="margin:0 0 8px"></div>' +
        '<div id="bk-list"><div class="empty">Yükleniyor…</div></div>' +
        '<div id="bk-durum" style="margin-top:6px"></div>' +
        '<p class="note">Yedekler <b>packonexpress/Telegram-App--kurye-yedek</b> deposunda, günde 3 kez alınır.</p>';
      var tgl = document.getElementById('bk-toggle');
      tgl.onclick = function () {
        tgl.disabled = true;
        API.yonetim('bakim', { acik: !b.acik }).then(function (r) {
          UI.toast(r.acik ? 'Bakım modu AÇILDI' : 'Bakım modu kapatıldı', 'success');
          setTimeout(viewBakim, 300);
        }).catch(function (e) { tgl.disabled = false; UI.toast(e.message || 'Değiştirilemedi', 'error'); });
      };
      zamanBlogu();
      yedekAyarKutusu();
      yedekListesi();
    }).catch(showError);
  }

  /** Yedek saklama sayısı (3-30) — D1 settings.yedek_sakla */
  function yedekAyarKutusu() {
    var host = document.getElementById('bk-ayar');
    if (!host) return;
    API.yonetim('yedekAyar').then(function (d) {
      host.innerHTML = 'Saklama: <input id="ys-n" type="number" min="3" max="30" value="' + (d.sakla || 5) +
        '" style="width:64px;display:inline-block;padding:4px 8px;margin:0 6px"> dosya ' +
        '<button class="sm" id="ys-kaydet" style="min-height:30px">Kaydet</button>';
      var b = document.getElementById('ys-kaydet');
      if (b) b.onclick = function () {
        var n = Number(document.getElementById('ys-n').value);
        API.yonetim('yedekAyar', { sakla: n }).then(function (r) {
          UI.toast('Saklama sayısı: ' + r.sakla, 'success');
        }).catch(function (e) { UI.toast(e.message || 'Kaydedilemedi', 'error'); });
      };
    }).catch(function () { host.textContent = ''; });
  }

  /** Cloudflare Time Travel bloğu: 1/3/5/10/15/30 dk + özel tarih-saat. */
  function zamanBlogu() {
    var host = document.getElementById('bk-zaman');
    if (!host) return;
    var onaylar = [1, 3, 5, 10, 15, 30];
    host.innerHTML =
      '<div class="card" style="padding:12px">' +
        '<div class="note" style="margin:0 0 8px">Aynı veritabanı seçilen ana <b>geri sarılır</b> ' +
          '(kopya oluşmaz). GitHub yedeğinden daha tazedir; sonrasındaki işler kaybolur.</div>' +
        '<div class="rp-sh-grid" style="grid-template-columns:repeat(3,minmax(0,1fr))">' +
          onaylar.map(function (dk) {
            return '<button data-tt="' + dk + '">' + dk + ' dk</button>';
          }).join('') +
        '</div>' +
        '<div class="acts" style="gap:8px;margin-top:8px;align-items:flex-end">' +
          '<div class="fld" style="flex:1;margin:0"><label>Belirli an</label>' +
            '<input type="datetime-local" id="tt-nezaman"></div>' +
          '<button class="sm" id="tt-sec">Seç</button>' +
        '</div>' +
        '<div id="tt-durum" class="note" style="margin-top:8px"></div>' +
      '</div>';
    Array.prototype.forEach.call(host.querySelectorAll('[data-tt]'), function (b) {
      b.onclick = function () { zamanOnay(Number(b.getAttribute('data-tt'))); };
    });
    host.querySelector('#tt-sec').onclick = function () {
      var v = host.querySelector('#tt-nezaman').value;
      if (!v) { UI.toast('Tarih ve saat seçin', 'error'); return; }
      var hedef = new Date(v);
      var dk = Math.round((Date.now() - hedef.getTime()) / 60000);
      if (dk < 1) { UI.toast('Geçmiş bir an seçin', 'error'); return; }
      zamanOnay(dk, hedef.toISOString());
    };
    zamanDurum();
  }

  function zamanDurum() {
    API.yonetim('zamanDurum').then(function (d) {
      var kutu = document.getElementById('tt-durum');
      if (!kutu) return;
      var c = d.calisma, s = d.son, html = '';
      if (s) html += 'Son istek: <b>' + esc(s.timestamp || '') + '</b> · ' +
        new Date(s.at * 1000).toLocaleString('tr-TR') + '<br>';
      if (c) {
        var et = c.durum === 'completed' ? (c.sonuc === 'success' ? '✔ başarılı' : '✘ başarısız') : '⏳ çalışıyor';
        html += 'Actions: <b>' + et + '</b>' + (c.url ? ' · <a href="' + esc(c.url) + '" target="_blank" rel="noopener">loglar</a>' : '');
      }
      kutu.innerHTML = html;
    }).catch(function () {});
  }

  function zamanOnay(dakika, iso) {
    var hedefIso = iso || new Date(Date.now() - dakika * 60000).toISOString();
    var tr = new Date(hedefIso).toLocaleString('tr-TR');
    API.yonetim('bakim').then(function (b) {
      if (!b.acik) { bakimGerekliSheetTT(hedefIso, tr, dakika); return; }
      zamanOnaySheet(hedefIso, tr, dakika);
    }).catch(function (e) { UI.toast(e.message || 'Durum okunamadı', 'error'); });
  }

  function bakimGerekliSheetTT(iso, tr, dakika) {
    var sh = UI.openSheet(
      '<h2>Önce bakım modu açılmalı</h2>' +
      '<p>Zamana dönüş sırasında <b>yazma durdurulmalı</b>.</p>' +
      '<div class="acts" style="gap:8px;flex-wrap:nowrap">' +
        '<button class="g" id="tg-no" style="flex:1">Vazgeç</button>' +
        '<button class="p" id="tg-ac" style="flex:1">Bakımı aç ve devam et</button></div>');
    sh.querySelector('#tg-no').onclick = function () { UI.closeSheet(); };
    sh.querySelector('#tg-ac').onclick = function () {
      var btn = sh.querySelector('#tg-ac'); btn.disabled = true; btn.textContent = 'Açılıyor…';
      API.yonetim('bakim', { acik: true }).then(function () {
        UI.closeSheet();
        setTimeout(function () { viewBakim(); zamanOnaySheet(iso, tr, dakika); }, 400);
      }).catch(function (e) { btn.disabled = false; btn.textContent = 'Bakımı aç ve devam et'; UI.toast(e.message || 'Açılamadı', 'error'); });
    };
  }

  function zamanOnaySheet(iso, tr, dakika) {
    var sh = UI.openSheet(
      '<h2>Zamana dön</h2>' +
      '<p><b>' + esc(tr) + '</b> (' + (dakika >= 1 ? dakika + ' dk önce' : 'seçilen an') + ') anına geri sarılacak.</p>' +
      '<p class="note"><b>Dikkat:</b> Bu andan sonraki tüm işler kaybolur. Sistem önce güvenlik yedeği alır. ' +
        'Time Travel yalnız son 30 günü kapsar.</p>' +
      '<div class="fld"><label>Onay için <b>ZAMANA-DON</b> yazın</label>' +
        '<input id="tt-onay" placeholder="ZAMANA-DON" autocomplete="off" autocapitalize="characters"></div>' +
      '<div class="note" id="tt-ipucu" style="min-height:16px;margin:-4px 0 8px">Bakım modu: <b>açık</b></div>' +
      '<div class="acts" style="gap:8px;flex-wrap:nowrap">' +
        '<button class="g" id="tt-no" style="flex:1">Vazgeç</button>' +
        '<button class="d" id="tt-yes" style="flex:1" disabled>Zamana dön</button></div>');
    var girdi = sh.querySelector('#tt-onay'), evet = sh.querySelector('#tt-yes'), ipucu = sh.querySelector('#tt-ipucu');
    function tazele() {
      var ok = (girdi.value || '').trim() === 'ZAMANA-DON';
      evet.disabled = !ok;
      ipucu.innerHTML = ok ? 'Onay alındı — geri sarma başlatılabilir.'
        : 'Bakım modu: <b>açık</b> · buton, onay metni yazılınca etkinleşir.';
      ipucu.style.color = ok ? '#34d399' : '';
    }
    girdi.oninput = tazele; tazele(); girdi.focus();
    sh.querySelector('#tt-no').onclick = function () { UI.closeSheet(); };
    evet.onclick = function () {
      if (evet.disabled) return;
      UI.closeSheet();
      API.yonetim('zamanaDon', { timestamp: iso })
        .then(function (r) { UI.toast(r.mesaj || 'Başlatıldı', 'success'); setTimeout(zamanDurum, 2000); })
        .catch(function (e) { UI.toast(e.message || 'Başlatılamadı', 'error'); });
    };
  }

  /** Son 6 yedek + seçip geri yükleme (GitHub Actions). */
  function yedekListesi() {
    var host = document.getElementById('bk-list');
    if (!host) return;
    API.yonetim('yedekler').then(function (d) {
      var items = d.items || [];
      if (d.uyari) {
        host.innerHTML = '<div class="empty"><b>Yedek deposu bağlı değil</b>' + esc(d.uyari) + '</div>';
        return;
      }
      if (!items.length) {
        host.innerHTML = '<div class="empty">Henüz yedek yok</div>';
        return;
      }
      host.innerHTML = items.map(function (y, i) {
        return '<div class="yrow">' +
          '<div class="yrow-l"><b>' + esc(y.tarih) + '</b>' +
            '<small>' + esc(y.ad) + ' · ' + y.boyut_kb + ' KB' + (i === 0 ? ' · <em class="yte">en yeni</em>' : '') + '</small></div>' +
          '<button class="sm" data-geri="' + esc(y.ad) + '">Geri yükle</button></div>';
      }).join('') +
        '<p class="note">Geri yükleme için <b>bakım modu açık</b> olmalı (yukarıdaki anahtar). ' +
          'Süre ~1 dk; bitince Telegram bildirimi gelir, sayfa otomatik yenilenmez.</p>';

      Array.prototype.forEach.call(host.querySelectorAll('[data-geri]'), function (b) {
        b.onclick = function () { yedekGeriYukle(b.getAttribute('data-geri')); };
      });
      yedekDurum();
    }).catch(function (e) {
      host.innerHTML = '<div class="empty"><b>Liste alınamadı</b>' + esc(e.message || '') + '</div>';
    });
  }

  function yedekDurum() {
    API.yonetim('yedekDurum').then(function (d) {
      var c = d.calisma, s = d.son;
      var kutu = document.getElementById('bk-durum');
      if (!kutu) return;
      var html = '';
      if (s) html += '<div class="note">Son istek: <b>' + esc(s.dosya) + '</b> · ' +
        new Date(s.at * 1000).toLocaleString('tr-TR') + '</div>';
      if (c) {
        var etiket = c.durum === 'completed' ? (c.sonuc === 'success' ? '✔ başarılı' : '✘ başarısız') : '⏳ çalışıyor';
        html += '<div class="note">Actions: <b>' + etiket + '</b>' +
          (c.url ? ' · <a href="' + esc(c.url) + '" target="_blank" rel="noopener">loglar</a>' : '') + '</div>';
      }
      kutu.innerHTML = html;
    }).catch(function () {});
  }

  function yedekGeriYukle(dosya) {
    // ÖNEMLİ: geri yükleme yalnız bakım modu açıkken yapılabilir (yazma durmalı).
    API.yonetim('bakim').then(function (b) {
      if (!b.acik) { bakimGerekliSheet(dosya); return; }
      geriYukleOnaySheet(dosya);
    }).catch(function (e) { UI.toast(e.message || 'Durum okunamadı', 'error'); });
  }

  /** Bakım kapalıyken: net mesaj + tek dokunuşla açıp devam etme. */
  function bakimGerekliSheet(dosya) {
    var sh = UI.openSheet(
      '<h2>Önce bakım modu açılmalı</h2>' +
      '<p>Geri yükleme sırasında <b>veritabanına yazma durdurulmalı</b>. ' +
        'Aksi hâlde yarıda kalan işler karışabilir.</p>' +
      '<p class="note">Bakım modu açıkken kurye/restoran işlem yapamaz; ' +
        'bekleyen işlemler <b>kaybolmaz</b>, bağlantı gelince gönderilir.</p>' +
      '<div class="acts" style="gap:8px;flex-wrap:nowrap">' +
        '<button class="g" id="bg-no" style="flex:1">Vazgeç</button>' +
        '<button class="p" id="bg-ac" style="flex:1">Bakımı aç ve devam et</button></div>');
    sh.querySelector('#bg-no').onclick = function () { UI.closeSheet(); };
    sh.querySelector('#bg-ac').onclick = function () {
      var btn = sh.querySelector('#bg-ac');
      btn.disabled = true; btn.textContent = 'Açılıyor…';
      API.yonetim('bakim', { acik: true }).then(function () {
        UI.closeSheet();
        UI.toast('Bakım modu açıldı', 'success');
        setTimeout(function () { viewBakim(); geriYukleOnaySheet(dosya); }, 400);
      }).catch(function (e) { btn.disabled = false; btn.textContent = 'Bakımı aç ve devam et'; UI.toast(e.message || 'Açılamadı', 'error'); });
    };
  }

  /** Onay: yazma doğrulaması canlı (buton ancak metin eşleşince açılır). */
  function geriYukleOnaySheet(dosya) {
    var sh = UI.openSheet(
      '<h2>Geri yükle</h2>' +
      '<p><b>' + esc(dosya) + '</b> yedeği veritabanına yazılacak.</p>' +
      '<p class="note"><b>Dikkat:</b> Mevcut veriler bu yedeğin alındığı ana döner; ' +
        'o saatten sonraki işler kaybolur. Sistem önce otomatik güvenlik yedeği alır.</p>' +
      '<div class="fld"><label>Onay için <b>GERI-YUKLE</b> yazın</label>' +
        '<input id="gy-onay" placeholder="GERI-YUKLE" autocomplete="off" autocapitalize="characters"></div>' +
      '<div class="note" id="gy-ipucu" style="min-height:16px;margin:-4px 0 8px">Bakım modu: <b>açık</b></div>' +
      '<div class="acts" style="gap:8px;flex-wrap:nowrap">' +
        '<button class="g" id="gy-no" style="flex:1">Vazgeç</button>' +
        '<button class="d" id="gy-yes" style="flex:1" disabled>Geri yükle</button></div>');
    var girdi = sh.querySelector('#gy-onay');
    var evet = sh.querySelector('#gy-yes');
    var ipucu = sh.querySelector('#gy-ipucu');
    function tazele() {
      var dogru = (girdi.value || '').trim() === 'GERI-YUKLE';
      evet.disabled = !dogru;
      ipucu.innerHTML = dogru ? 'Onay alındı — geri yükleme başlatılabilir.'
        : 'Bakım modu: <b>açık</b> · buton, onay metni yazılınca etkinleşir.';
      ipucu.style.color = dogru ? '#34d399' : '';
    }
    girdi.oninput = tazele;
    tazele();
    girdi.focus();
    sh.querySelector('#gy-no').onclick = function () { UI.closeSheet(); };
    evet.onclick = function () {
      if (evet.disabled) return;
      UI.closeSheet();
      API.yonetim('yedegeDon', { dosya: dosya })
        .then(function (r) { UI.toast(r.mesaj || 'Başlatıldı', 'success'); setTimeout(yedekListesi, 1500); })
        .catch(function (e) { UI.toast(e.message || 'Başlatılamadı', 'error'); });
    };
  }

  /** BİLGİ — sistem haritası: ne nerede, kime bağlı, nasıl geri dönülür. */
  function viewBilgi() {
    head('Bilgi', 'Sistem haritası · nerede ne var');
    panel('<div id="bg-body"><div class="empty">Yükleniyor…</div></div>');
    bilgiIcerik(document.getElementById('bg-body'), false);
  }

  function bilgiIcerik(host, yedekOdak) {
    if (!host) return;
    API.yonetim('bilgi').then(function (d) {
      var kart = function (baslik, satirlar) {
        return '<div class="card" style="padding:14px;margin-bottom:10px">' +
          '<b style="display:block;margin-bottom:8px">' + esc(baslik) + '</b>' +
          satirlar.map(function (x) {
            return '<div class="brow"><span>' + x[0] + '</span><b>' + x[1] + '</b></div>';
          }).join('') + '</div>';
      };
      var v = d.veri || {}, w = d.worker || {}, vb = d.veritabani || {}, yd = d.yedek || {}, b = d.bot || {};
      var sistem = kart('Sistem', [
        ['Ürün', esc((d.sistem || {}).ad || '')],
        ['Arayüz', esc((d.sistem || {}).arayuz || '')],
        ['Roller', esc(((d.sistem || {}).rol || []).join(' · '))],
        ['Saat dilimi', esc((d.sistem || {}).zaman_dilimi || '')],
      ]);
      var alan = kart('Alan adları (nerede yayında)', [
        ['Canlı', '<a href="https://' + esc((d.alan_adi || {}).canli || '') + '" target="_blank" rel="noopener">' + esc((d.alan_adi || {}).canli || '') + '</a>'],
        ['Yönetici paneli', esc((d.alan_adi || {}).canli || '') + '/admin'],
        ['Sağlık', esc((d.alan_adi || {}).saglik || '')],
        ['Staging', esc((d.alan_adi || {}).staging || '')],
        ['Zone sahibi', esc((d.alan_adi || {}).zone_sahibi || '')],
      ]);
      var uyg = kart('Uygulama (Cloudflare Worker)', [
        ['Worker', esc(w.ad || '') + ' · ' + esc(w.hesap || '')],
        ['Staging worker', esc(w.staging || '')],
        ['Plan', esc(w.plan || '')],
        ['Cron', esc(w.cron || '')],
        ['Runtime', esc(w.runtime || '')],
      ]);
      var veri = kart('Veritabanı (D1 / SQLite)', [
        ['D1', esc(vb.ad || '') + ' · <code>' + esc(vb.id || '') + '</code>'],
        ['Staging D1', esc(vb.staging || '')],
        ['Time Travel', esc(vb.time_travel || '')],
        ['İçerik', v.paket + ' paket · ' + v.siparis + ' sipariş · ' + v.hesap + ' hesap (' + v.kurye + ' kurye · ' + v.restoran + ' restoran)'],
      ]);
      var yedek = kart('Yedekleme', [
        ['Otomatik', esc(yd.zamanlama || '')],
        ['İkinci depo', esc(yd.ikinci_depo || '')],
        ['Saklama', esc(yd.saklama || '')],
        ['Biçim', esc(yd.bicim || '')],
        ['Tatbikat', esc(yd.tatbikat || '')],
      ]);
      var bot = kart('Telegram botu', [
        ['Bot', esc(b.ad || '')],
        ['Görev', esc(b.gorev || '')],
      ]);
      var depo = kart('Kod ve yedek nerede?', [
        ['Kod', esc((d.depolar || {}).kod || '')],
        ['Yedek dosyaları', esc((d.depolar || {}).yedek || '')],
        ['Secret adları', esc((d.secretlar || []).join(' · '))],
      ]);
      var lim = d.limitler || {};
      var limit = kart('Limitler ve kurallar', [
        ['Kurye başına paket', esc(String(lim.kurye_basina_paket || ''))],
        ['Yazma hızı', esc(lim.yazma_hizi || '')],
        ['Atama kodu', esc(lim.atama_kodu || '')],
        ['Yoklama', esc(lim.yoklama || '')],
      ]);
      var bagim = kart('Bağımlılıklar (biri düşerse ne olur?)', [
        ['Telegram', 'Mini App açılmaz + bildirim gitmez (istemci kuyruğu korunur)'],
        ['Cloudflare Workers/D1', 'Uygulama durur → yedekten geri dönüş (RTO ~1 dk)'],
        ['GitHub', 'Yedek/izleme durur; canlı sistem çalışmaya devam eder'],
        ['Cloudflare API token', 'Deploy ve yedek export durur; sistem çalışır'],
        ['packonexpress.com zone', 'Alan adı çözümlenmez → workers.dev adresi yedek yol'],
      ]);
      var geri = kart('Geri dönüş yolları', [
        ['Kod hatası', 'npx wrangler rollback / ./tools/yayin.sh --geri-al &lt;id&gt;'],
        ['Veri hatası (son 30 gün)', 'D1 Time Travel: restore --timestamp/--bookmark'],
        ['Cloudflare hesabı gitti', 'Yedek deposundan SQL → yeni D1 → deploy'],
        ['Acil durdurma', 'Bakım/Yedek → Bakım modu AÇ'],
      ]);
      host.innerHTML =
        '<p class="note" style="margin:0 0 10px">Bu sayfa <b>sistem haritasıdır</b>: hangi veri nerede duruyor, neye bağlı, arıza anında hangi kapı kullanılır.</p>' +
        (yedekOdak ? yedek + geri + bagim : sistem + alan + uyg + veri + yedek + bot + depo + limit + bagim + geri);
    }).catch(showError);
  }

  /** SAHA — ana ekran. İki sekme: Canlı Saha · Gün sonu. */
  function viewSaha() {
    var alt = S.sahaTab === 'gunsonu' ? 'gunsonu' : 'canli';
    head('Saha', alt === 'canli' ? 'Canlı saha · bugünkü durum' : 'Gün sonu · manuel özet');
    panel(
      '<div class="seg two" id="saha-seg">' +
        '<button data-sh="canli" class="' + (alt === 'canli' ? 'on' : '') + '">Canlı saha</button>' +
        '<button data-sh="gunsonu" class="' + (alt === 'gunsonu' ? 'on' : '') + '">Gün sonu</button>' +
      '</div><div id="saha-body"></div>'
    );
    Array.prototype.forEach.call(document.querySelectorAll('[data-sh]'), function (b) {
      b.onclick = function () { S.sahaTab = b.getAttribute('data-sh'); viewSaha(); };
    });
    if (alt === 'gunsonu') viewGunSonu();
    else viewCanliSaha();
  }

  /** Canlı saha: kurye durumu + havuz + geciken + bugünkü ödeme özeti. */
  function viewCanliSaha() {
    API.yonetim('saha').then(function (d) {
      var k = d.kurye || {}, s = d.sayac || {}, e = d.esikler || {};
      pills(k, s);
      var saat = new Date(d.at * 1000).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
      var kart = function (v, l, cls) {
        return '<div class="kpi ' + (cls || '') + '"><div class="v">' + esc(v == null ? '—' : v) + '</div>' +
          '<div class="l">' + esc(l) + '</div></div>';
      };
      var sure = function (dk) {
        dk = Number(dk || 0);
        return dk >= 60 ? Math.floor(dk / 60) + ' sa ' + (dk % 60) + ' dk' : dk + ' dk';
      };

      var kuryeSatir = (d.kuryeler || []).map(function (c) {
        var durum = c.busy ? 'Meşgul' + (c.busy_reason ? ' (' + c.busy_reason + ')' : '') : c.online ? 'Online' : 'Offline';
        var renk = c.busy ? 'busy' : c.online ? 'online' : 'offline';
        return '<div class="srow"><div class="srow-l"><b>' + esc(c.name) + '</b>' +
          '<small>' + c.aktif + ' paket üzerinde · limit ' + (k.limit || 3) +
          (c.assign_lock_until && c.assign_lock_until * 1000 > Date.now() ? ' · 🔑 atama kilidi' : '') + '</small></div>' +
          '<div class="srow-r"><span class="dot ' + renk + '"></span><em>' + esc(durum) + '</em></div></div>';
      }).join('');

      var gecikenSatir = (d.geciken || []).map(function (g) {
        return '<div class="srow late" data-pkg="' + g.id + '">' +
          '<div class="srow-l"><b>#' + g.batch + '-' + g.number + ' · ' + esc(g.restaurant) + '</b>' +
          '<small>' + (g.tur === 'havuz' ? 'Havuzda bekliyor' : 'Kurye: ' + esc(g.courier_name || '—')) +
          (g.region ? ' · ' + esc(g.region) : '') + '</small></div>' +
          '<div class="srow-r"><span class="stg">' + sure(g.dk) + '</span></div></div>';
      }).join('');

      var havuzSatir = (d.havuz || []).map(function (h) {
        return '<div class="srow waiting" data-pkg="' + h.id + '">' +
          '<div class="srow-l"><b>#' + h.batch + '-' + h.number + ' · ' + esc(h.restaurant) + '</b>' +
          '<small>' + (h.region ? esc(h.region) : '—') + (h.payment ? ' · ' + esc(h.payment) : '') + '</small></div>' +
          '<div class="srow-r"><em>' + sure(h.dk) + '</em></div></div>';
      }).join('');

      panelSaha(
        '<div class="ph-row"><div class="note">Saat ' + esc(saat) + ' · eşik: havuz ' + (e.havuz_dk || 10) +
          ' dk · kuryede ' + (e.kurye_dk || 45) + ' dk</div>' +
          '<div><span id="sh-ref" class="ph-ref" title="Yenile">↻</span></div></div>' +
        '<div class="kpis k4">' +
          kart(k.online + ' / ' + k.mesgul + ' / ' + k.offline, 'Kurye on/meşgul/off', 'k3col') +
          kart(s.havuzda, 'Havuzda bekleyen') +
          kart(s.geciken, 'Geciken') +
          kart(s.odenmeyen_tl ? money(s.odenmeyen_tl) : '0 TL', 'Ödenmeyen (' + s.odenmeyen_adet + ')') +
        '</div>' +
        '<div class="kpis k4">' +
          kart(s.paket, 'Bugün paket') + kart(s.teslim, 'Teslim') +
          kart(s.iptal, 'İptal') + kart(money(s.hakedis_tl), 'Bugün hakediş') +
        '</div>' +
        '<div class="saha-cols">' +
          '<div class="saha-col">' +
            '<div class="sh-title"><h3>GECİKEN <span>(' + (d.geciken || []).length + ')</span></h3></div>' +
            '<div class="slist">' + (gecikenSatir || '<div class="empty">Geciken paket yok 🎉</div>') + '</div>' +
          '</div>' +
          '<div class="saha-col">' +
            '<div class="sh-title"><h3>HAVUZDA BEKLEYEN <span>(' + s.havuzda + ')</span></h3></div>' +
            '<div class="slist">' + (havuzSatir || '<div class="empty">Havuz boş</div>') + '</div>' +
          '</div>' +
          '<div class="saha-col">' +
            '<div class="sh-title"><h3>KURYE DURUMU <span>(' + (d.kuryeler || []).length + ')</span></h3></div>' +
            '<div class="slist">' + (kuryeSatir || '<div class="empty">Kurye yok</div>') + '</div>' +
          '</div>' +
        '</div>'
      );

      var rf = document.getElementById('sh-ref');
      if (rf) rf.onclick = function () { viewCanliSaha(); UI.toast('Güncellendi', 'success'); };
      Array.prototype.forEach.call(document.querySelectorAll('#saha-body [data-pkg]'), function (row) {
        row.onclick = function () {
          API.yonetim('siparis', { id: row.getAttribute('data-pkg') }).then(function (r) {
            if (r && r.item) siparisSheet(r.item);
            else UI.toast('Sipariş bulunamadı', 'error');
          }).catch(function (e) { UI.toast(e.message || 'Sipariş açılamadı', 'error'); });
        };
      });
    }).catch(showError);
  }

  /** Vardiyalar: çalışma saatleri + slot ızgarası + yayın (modül: admin-vardiya.js). */
  function viewVardiya() {
    if (window.ADMVardiya) { window.ADMVardiya.baslat(panel, head); return; }
    head('Vardiyalar', 'Çalışma saatleri · slotlar · yayın');
    panel('<div class="empty"><b>Modül yüklenemedi</b>admin-vardiya.js bulunamadı.</div>');
  }

  /** Gün sonu: MANUEL özet (tarih seç → Özet al). İsteğe bağlı Telegram'a gönder. */
  function viewGunSonu() {
    var tarih = S.gunSonuTarih || '';
    panelSaha('<div class="filters"><label class="note">Tarih</label>' +
      '<input type="date" id="gs-date" value="' + esc(tarih) + '">' +
      '<button class="p sm" id="gs-al">Özet al</button>' +
      '<button class="sm" id="gs-gonder">Telegram’a gönder</button></div>' +
      '<div id="gs-body"><div class="empty">Tarih seçip “Özet al”a basın.</div></div>');
    document.getElementById('gs-al').onclick = function () { gunSonuGetir(document.getElementById('gs-date').value); };
    document.getElementById('gs-gonder').onclick = function () {
      API.yonetim('gunSonuGonder', { date: S.gunSonuTarih || '' }).then(function () {
        UI.toast('Gün sonu özeti Telegram’a gönderildi', 'success');
      }).catch(function (e) { UI.toast(e.message || 'Gönderilemedi', 'error'); });
    };
    if (S.gunSonuTarih) gunSonuGetir(S.gunSonuTarih);
  }

  function gunSonuGetir(tarih) {
    S.gunSonuTarih = tarih || '';
    API.yonetim('gunSonu', { date: tarih }).then(function (d) {
      var o = d.ozet || {};
      var sure = function (sn) {
        sn = Number(sn || 0);
        return sn >= 60 ? Math.round(sn / 60) + ' dk' : sn + ' sn';
      };
      var kart = function (v, l) { return '<div class="kpi"><div class="v">' + esc(v) + '</div><div class="l">' + esc(l) + '</div></div>'; };
      var satirlar = (d.kuryeler || []).map(function (k) {
        var kapali = k.odenmeyen_tl === 0;
        return '<tr><td>' + esc(k.name) + '</td><td class="num">' + k.paket + '</td>' +
          '<td class="num">' + kmf(k.km) + '</td><td class="num">' + money(k.tl) + '</td>' +
          '<td class="num">' + (kapali ? '✔' : money(k.odenmeyen_tl)) + '</td>' +
          '<td class="num">' + (k.gelmedi ? '<span class="p-badge r">' + k.gelmedi + '</span>' : '—') + '</td></tr>';
      }).join('');
      var bolge = (d.bolgeler || []).slice(0, 12).map(function (b) {
        return '<div class="gs-bolge"><span>' + esc(b.ad) + '</span><b>' + b.adet + '</b></div>';
      }).join('');
      document.getElementById('gs-body').innerHTML =
        '<div class="kpis k4">' +
          kart(o.paket, 'Paket') + kart(o.teslim, 'Teslim') +
          kart(o.iptal, 'İptal') + kart(kmf(o.km), 'Toplam km') +
        '</div>' +
        '<div class="kpis k4">' +
          kart(sure(o.sure_sn), 'Ort. süre') + kart(money(o.hakedis_tl), 'Hakediş') +
          kart(money(o.odenen_tl), 'Ödenen') + kart(money(o.odenmeyen_tl), 'Ödenmeyen') +
          (o.gelmedi ? kart(o.gelmedi, 'Gelmedi') : '') +
        '</div>' +
        '<div class="sh-title"><h3>KURYE BAZLI <span>(' + esc(d.date) + ')</span></h3></div>' +
        '<table class="tbl"><thead><tr><th>Kurye</th><th class="num">Paket</th><th class="num">Km</th>' +
          '<th class="num">Hakediş</th><th class="num">Ödenmeyen</th><th class="num">Gelmedi</th></tr></thead><tbody>' +
          (satirlar || '<tr><td colspan="6">Kayıt yok</td></tr>') + '</tbody></table>' +
        '<div class="sh-title"><h3>BÖLGE DAĞILIMI</h3></div>' +
        '<div class="gs-bolgeler">' + (bolge || '<div class="empty">Kayıt yok</div>') + '</div>';
    }).catch(showError);
  }

  function viewOzet() {
    head('Canlı Saha', 'Sistem durumu');
    if (!S.ozetFilter) S.ozetFilter = { preset: 'today', from: null, to: null, status: '', pay: '', grup: '' };

    function yukle(refresh) {
      API.yonetim('siparisler', { from: S.ozetFilter.from, to: S.ozetFilter.to }).then(function (d) {
        var f = S.ozetFilter;
        var all = d.items || [];
        var kpi = d.kpi || {};
        var list = all.filter(function (p) {
          if (f.status) {
            var s = String(p.status || '');
            if (f.status === 'havuz' && !/Havuzda bekliyor/i.test(s)) return false;
            if (f.status === 'kabul' && s !== 'Kabul edildi') return false;
            if (f.status === 'aktarim' && !/Aktarım onayı/i.test(s)) return false;
            if (f.status === 'yolda' && !/Yolda|Kuryede/i.test(s)) return false;
            if (f.status === 'teslim' && s !== 'Teslim edildi') return false;
            if (f.status === 'iptal' && s !== 'İptal edildi') return false;
            if (f.status === 'late' && !p.late) return false;
          }
          if (f.pay === 'var' && p.payment_received !== true) return false;
          if (f.pay === 'yok' && p.payment_received !== false) return false;
          return true;
        });

        function satir(p) {
          var cls = p.cancelled_at ? 'cancelled' : p.delivered_at ? 'delivered'
            : /Yolda/i.test(p.status) ? 'onway' : /Kabul/i.test(p.status) ? 'accepted' : 'waiting';
          var dk = p.minutes == null ? '—' : p.minutes + ' dk';
          return '<div class="srow ' + cls + '">' +
            '<div class="srow-l"><b>#' + p.batch + '-' + p.number + ' · ' + esc(p.restaurant) +
              (p.region ? ' · ' + esc(p.region) : '') + '</b>' +
              '<small>' + esc(p.courier_name ? 'Kurye: ' + p.courier_name : 'Kurye bekliyor') +
              (p.payment ? ' · ' + esc(p.payment) : '') +
              (p.courier_note ? ' · 📝 ' + esc(p.courier_note) : '') + '</small></div>' +
            '<div class="srow-r"><span class="stg">' + esc(p.status || '—') + '</span>' +
              '<em class="' + (p.late ? 'late' : '') + '">' + dk + '</em></div>' +
          '</div>';
        }

        var govde;
        if (!list.length) govde = '<div class="empty">Bu filtrede sipariş yok.</div>';
        else if (!f.grup) govde = list.map(satir).join('');
        else {
          var key = f.grup === 'region' ? 'region' : 'restaurant';
          var groups = {};
          list.forEach(function (p) { var k = p[key] || 'Belirtilmedi'; (groups[k] = groups[k] || []).push(p); });
          govde = Object.keys(groups).sort().map(function (k) {
            return '<div class="ghead"><span class="gname">' + esc(k) + '</span>' +
              '<span class="gcount">' + groups[k].length + ' paket</span></div>' + groups[k].map(satir).join('');
          }).join('');
        }

        var odemeler = [['', 'Tümü'], ['var', 'Ödeme alındı'], ['yok', 'Ödeme alınmadı']];
        var aktifFiltre = (f.preset && f.preset !== 'today' ? 1 : 0) + (f.status ? 1 : 0) + (f.grup ? 1 : 0) + (f.pay ? 1 : 0);
        var fbtn = (aktifFiltre ? '<button class="fclear" id="oz-clear" title="Filtreleri temizle">✕</button>' : '') +
          '<button class="fbtn" id="oz-filter">⚙ Filtre' + (aktifFiltre ? ' (' + aktifFiltre + ')' : '') + '</button>';

        panelSaha(
          '<div class="ph-row"><div><span id="oz-ref" class="ph-ref" title="Yenile">↻</span></div></div>' +
          '<div class="kpis">' +
            kpiKart(kpi.restaurants, 'Aktif restoran') +
            kpiKart(kpi.couriers, 'Aktif kurye') +
            kpiKart(kpi.packages, 'Toplam paket (bugün)') +
            kpiKart(kpi.cancelled, 'İptal') +
          '</div>' +
          '<div class="sh-title"><h3>SİPARİŞLER <span>(' + (f.preset === 'today' ? 'bugün' : f.preset === 'yesterday' ? 'dün' : f.preset === 'range' ? 'tarih aralığı' : 'tümü') + ')</span></h3><div class="acts">' + fbtn + '</div></div>' +
          '<div class="slist">' + govde + '</div>'
        );

        if (refresh) UI.toast('Güncellendi', 'success');
        $('oz-ref').onclick = function () { viewOzet(); };
        $('oz-filter').onclick = function () { ozetFiltreSheet(); };
        var fc = $('oz-clear');
        if (fc) fc.onclick = function () {
          S.ozetFilter = { preset: 'today', from: null, to: null, status: '', pay: '', grup: '' };
          viewOzet();
        };

        Array.prototype.forEach.call($('adm-body').querySelectorAll('.srow'), function (row, i) {
          row.onclick = function () {
            var p = list[i];
            if (p) { S.pkgSheet = p; siparisSheet(p); }
          };
        });
      }).catch(showError);
    }

    function kpiKart(deger, etiket) {
      return '<div class="kpi"><b>' + (deger == null ? '—' : deger) + '</b><small>' + etiket + '</small></div>';
    }

    yukle(false);
  }

  function kpi(l, v) { return '<div class="kpi"><div class="v">' + esc(v) + '</div><div class="l">' + esc(l) + '</div></div>'; }

  /** Yönetici notu düzenle (yalnız yönetici kartında görünür). */
  function yoneticiNot(p, kutu, sh) {
    var mevcut = kutu === 'restoran' ? (p.note || '') : kutu === 'kurye' ? (p.courier_note || '') : (p.admin_note || '');
    var s2 = UI.openSheet('<h2>' + (kutu === 'yonetici' ? 'Yönetici notu' : kutu === 'kurye' ? 'Kurye notu (yönetici)' : 'Restoran notu (yönetici)') + '</h2>' +
      '<div class="fld"><label>Not</label><input class="p" id="yn-not" maxlength="500" value="' + esc(mevcut) + '"></div>' +
      '<button class="p" id="yn-ok" style="width:100%">Kaydet</button>' +
      '<button class="d" id="yn-vaz" style="width:100%;margin-top:6px">Vazgeç</button>');
    s2.querySelector('#yn-vaz').onclick = function () { UI.closeSheet(); };
    s2.querySelector('#yn-ok').onclick = function () {
      var metin = s2.querySelector('#yn-not').value || '';
      var istek = kutu === 'yonetici'
        ? API.yonetim('paketNot', { id: p.id, note: metin })
        : API.yonetim('paketNot', { id: p.id, note: metin, alan: kutu });
      istek.then(function () {
        if (kutu === 'yonetici') p.admin_note = metin || null;
        else if (kutu === 'kurye') p.courier_note = metin || null;
        else p.note = metin || null;
        UI.closeSheet();
        UI.toast('Not kaydedildi', 'success');
        siparisSheet(p);
      }).catch(function (e) { UI.toast(e.message || 'Not kaydedilemedi', 'error'); });
    };
  }

  function siparisSheet(p) {
    var kapali = !!p.cancelled_at || !!p.delivered_at;
    var sh = UI.openSheet('<div id="sp-sk"></div>' +
      (kapali ? '' : '<div class="acts" style="margin-top:10px"><button class="p w" id="sp-ata">Kuryeye Ata</button></div>'), { full: true });
    var kok = sh.querySelector('#sp-sk');
    kok.innerHTML = SK.html(p, 'yonetici');
    SK.baglan(kok, p, 'yonetici', {
      iptal: function (x) { adminIptal(x); },
      cikis: function () { UI.closeSheet(); },
      notDuzenle: function (x, kutu) { yoneticiNot(x, kutu, sh); },
    });
    var ata = sh.querySelector('#sp-ata');
    if (!ata) return;
    ata.onclick = function () {
      API.yonetim('kuryeler').then(function (d) {
        var free = (d.couriers || []).filter(function (c) { return c.online && c.active && !c.locked && (c.active_packages || 0) === 0; });
        if (!free.length) { UI.toast('Boşta kurye yok', 'error'); return; }
        var s2 = UI.openSheet('<h2>Kuryeye Ata</h2>' +
          '<div class="fld"><label>Boştaki kurye</label><select id="sp-sel">' +
            '<option value="">Kurye seçin…</option>' + free.map(function (c) { return '<option value="' + c.id + '">' + esc(c.name) + '</option>'; }).join('') +
          '</select></div>' +
          '<button class="p" id="sp-ok" style="width:100%">Ata</button>' +
          '<button class="d" id="sp-vaz" style="width:100%;margin-top:6px">Vazgeç</button>');
        s2.querySelector('#sp-vaz').onclick = function () { UI.closeSheet(); };
        s2.querySelector('#sp-ok').onclick = function () {
          var cid = s2.querySelector('#sp-sel').value;
          if (!cid) { UI.toast('Kurye seçin', 'error'); return; }
          API.yonetim('kuryeAta', { pkgId: p.id, courierId: Number(cid) }).then(function () {
            UI.closeSheet(); UI.toast('Kurye atandı', 'success'); viewOzet();
          }).catch(function (e) { UI.toast(e.message || 'Atanamadı', 'error'); });
        };
      }).catch(function (e) { UI.toast(e.message || 'Kurye listesi alınamadı', 'error'); });
    };
  }

  /** Yönetici iptali: gerekçe sor → /api/restoran benzeri iptal ucu (yönetici yetkisiyle). */
  function adminIptal(p) {
    var sebepler = (S && S.ayar && S.ayar.reasons) || ['Müşteri iptal etti', 'Adres yanlış', 'Restoran kapandı', 'Gecikme', 'Diğer'];
    var s2 = UI.openSheet('<h2>Siparişi iptal et</h2>' +
      '<div class="fld"><label>Gerekçe</label><select class="p" id="ai-sebep">' +
        sebepler.map(function (x) { return '<option>' + esc(x) + '</option>'; }).join('') + '</select></div>' +
      '<button class="w pkexit" id="ai-ok" style="width:100%">İptal et</button>' +
      '<button class="d" id="ai-vaz" style="width:100%;margin-top:6px">Vazgeç</button>');
    s2.querySelector('#ai-vaz').onclick = function () { UI.closeSheet(); };
    s2.querySelector('#ai-ok').onclick = function () {
      API.yonetim('siparisIptal', { id: p.id, reason: s2.querySelector('#ai-sebep').value }).then(function () {
        UI.closeSheet(); UI.toast('Sipariş iptal edildi'); viewOzet();
      }).catch(function (e) { UI.toast(e.message || 'İptal edilemedi', 'error'); });
    };
  }


  function waitingSheet(id, waiting) {
    var w = waiting.filter(function (x) { return x.id === id; })[0];
    if (!w) return;
    API.yonetim('kuryeler').then(function (d) {
      var free = (d.couriers || []).filter(function (c) { return c.online && c.active && !c.locked && (c.active_packages || 0) === 0; });
      var opts = '<option value="">Kurye seçin…</option>' + free.map(function (c) { return '<option value="' + c.id + '">' + esc(c.name) + '</option>'; }).join('');
      var sh = UI.openSheet('<h2>' + esc(w.label) + '</h2>' +
        '<p><b>' + esc(w.restaurant) + '</b>' + (w.region ? ' · ' + esc(w.region) : '') + '<br>' +
        'Bekleme: <b class="late">' + w.minutes + ' dk</b></p>' +
        (opts ? '<div class="fld"><label>Boştaki kurye</label><select id="wsel" class="at">' + opts + '</select></div>' +
          '<button class="p" id="wata" style="width:100%">Kuryeye Ata</button>'
        : '<p class="note">Boşta (üzerinde paket olmayan, online) kurye yok.</p>') +
        '<button class="d" id="wclose" style="width:100%;margin-top:6px">Kapat</button>');
      sh.querySelector('#wclose').onclick = function () { UI.closeSheet(); };
      var ata = sh.querySelector('#wata');
      if (ata) ata.onclick = function () {
        var cid = sh.querySelector('#wsel').value;
        if (!cid) { UI.toast('Kurye seçin', 'error'); return; }
        API.yonetim('kuryeAta', { pkgId: w.id, courierId: Number(cid) }).then(function () {
          UI.closeSheet(); UI.toast('Kurye atandı', 'success'); render();
        }).catch(function (e) { UI.toast(e.message || 'Atanamadı', 'error'); });
      };
    }).catch(function (e) { UI.toast(e.message || 'Kurye listesi alınamadı', 'error'); });
  }

  function viewHavuz() {
    head('Havuz', 'Satır bazlı kurye atama');
    function load(refresh) {
    API.yonetim('havuz').then(function (d) {
      var all = d.packages || [];
      var q = '';
      function draw() {
        var rows = all.filter(function (p) {
          if (!q) return true;
          return (p.restaurant || '').toLocaleLowerCase('tr').indexOf(q) >= 0 ||
            (p.region || '').toLocaleLowerCase('tr').indexOf(q) >= 0 ||
            p.label.toLocaleLowerCase('tr').indexOf(q) >= 0;
        }).map(function (p) {
          var opts = '<option value="">Kurye seçin…</option>' + (d.couriers || []).map(function (c) {
            return '<option value="' + c.id + '">' + esc(c.name) + '</option>';
          }).join('');
          return '<div class="acard"><div class="ahd"><b>' + esc(p.label) + '</b><span class="tag">' + esc(p.payment || '') + '</span></div>' +
            '<div class="ameta"><b>' + esc(p.restaurant) + '</b></div>' +
            '<div class="ameta">' + esc(p.region || '—') + ' · ' + dt(p.created_at) + '</div>' +
            '<div class="acts"><select class="at" data-p="' + p.id + '">' + (opts || '<option value="">Kurye yok</option>') + '</select>' +
            '<button class="sm p" data-ata="' + p.id + '">Ata</button>' +
            '<button class="sm d" data-iptal="' + p.id + '">İptal</button></div></div>';
        }).join('');
        panel('<div class="filters"><input id="hq" placeholder="Restoran / bölge / sipariş ara…"><button class="p" id="hv-ref" style="padding:10px 18px;font-size:15px">↻ Yenile</button></div>' +
          '<div class="acards">' + (rows || '<div class="empty">Havuzda paket yok</div>') + '</div>');
        $('hq').value = q;
        $('hq').oninput = function () { q = ($('hq').value || '').toLocaleLowerCase('tr'); draw(); };
        $('hv-ref').onclick = function () { this.disabled = true; this.textContent = 'Yükleniyor…'; load(true); };
        Array.prototype.forEach.call($('adm-body').querySelectorAll('[data-ata]'), function (b) {
          b.onclick = function () {
            var id = b.getAttribute('data-ata');
            var sel = $('adm-body').querySelector('.at[data-p="' + id + '"]');
            if (!sel || !sel.value) { UI.toast('Kurye seçin', 'error'); return; }
            API.yonetim('kuryeAta', { pkgId: Number(id), courierId: Number(sel.value) }).then(function () {
              UI.toast('Kurye atandı', 'success'); render();
            }).catch(function (e) { UI.toast(e.message || 'İşlem başarısız', 'error'); });
          };
        });
        Array.prototype.forEach.call($('adm-body').querySelectorAll('[data-iptal]'), function (b) {
          b.onclick = function () { UI.toast('İptal işlemi Worker API ile yapılır'); };
        });
      }
      draw();
      if (refresh) UI.toast('Güncellendi', 'success');
    }).catch(showError);
    }
    load(false);
  }

  function viewKuryeler() {
    head('Kuryeler', 'Aktif/pasif yönetimi');
    var kseg = '<div class="seg three"><button data-kt="list" class="' + (S.kuryeTab === 'list' ? 'on' : '') + '">Kuryeler</button>' +
      '<button data-kt="analiz" class="' + (S.kuryeTab === 'analiz' ? 'on' : '') + '">📊 Analiz</button>' +
      '<button data-kt="davet" class="' + (S.kuryeTab === 'davet' ? 'on' : '') + '">＋ Kurye Ekle</button></div>';
    if (S.kuryeTab === 'analiz') {
      panel(kseg);
      var kah = document.createElement('div'); kah.id = 'k-analiz'; $('adm-body').appendChild(kah);
      if (window.ADM_ANALIZ) window.ADM_ANALIZ.kurye(kah);
      Array.prototype.forEach.call($('adm-body').querySelectorAll('[data-kt]'), function (bb) {
        bb.onclick = function () { S.kuryeTab = bb.getAttribute('data-kt'); render(); };
      });
      return;
    }
    if (S.kuryeTab === 'davet') {
      panel(kseg);
      var kh = document.createElement('div'); kh.id = 'invite-host'; $('adm-body').appendChild(kh);
      kullaniciEklePane(kh, 'kurye');
      Array.prototype.forEach.call($('adm-body').querySelectorAll('[data-kt]'), function (bb) {
        bb.onclick = function () { S.kuryeTab = bb.getAttribute('data-kt'); render(); };
      });
      return;
    }
    API.yonetim('kuryeler').then(function (d) {
      var all = d.couriers || [];
      var filter = 'all', q = '';
      if (!S.kSort) S.kSort = { k: 'name', d: 1 };
      function durumCip(c) {
        if (c.busy) return '<span class="p-badge a">Meşgul</span>';
        if (c.online) return '<span class="p-badge g">Online</span>';
        return '<span class="p-badge">Offline</span>';
      }
      function sirali(list) {
        var st = S.kSort;
        return list.slice().sort(function (a, b) {
          var x, y;
          if (st.k === 'online') { x = a.busy ? 2 : a.online ? 1 : 0; y = b.busy ? 2 : b.online ? 1 : 0; }
          else if (st.k === 'active') { x = a.active ? 1 : 0; y = b.active ? 1 : 0; }
          else { x = a[st.k]; y = b[st.k]; }
          var r = (typeof x === 'string' || typeof y === 'string')
            ? String(x || '').localeCompare(String(y || ''), 'tr')
            : (Number(x || 0) - Number(y || 0));
          return r * st.d;
        });
      }
      function hesapCip(aktif) {
        return aktif ? '<span class="p-badge g">Aktif</span>' : '<span class="p-badge r">Pasif</span>';
      }
      function draw() {
        var liste = sirali(all.filter(function (c) {
          if (filter === 'online' && !c.online) return false;
          if (filter === 'offline' && c.online) return false;
          if (filter === 'active' && !c.active) return false;
          if (filter === 'passive' && c.active) return false;
          if (q && (c.name || '').toLocaleLowerCase('tr').indexOf(q) < 0 && (c.phone || '').indexOf(q) < 0) return false;
          return true;
        }));
        function kart(c) {
          return '<div class="acard"><div class="ahd"><b>' + esc(c.name) + '</b>' + hesapCip(c.active) + '</div>' +
            '<div class="ameta">' + durumCip(c) + ' · Aktif paket: ' + (c.active_packages || 0) + '</div>' +
            '<div class="ameta">' + (c.phone ? '☎ ' + esc(c.phone) : 'Telefon yok') + '</div>' +
            '<div class="acts"><button class="sm" data-profil="' + c.id + '">Profil</button>' +
            '<button class="sm" data-edit="' + c.id + '">Düzenle</button>' +
            '<button class="sm" data-acc="' + c.id + '" data-act="toggle">' + (c.active ? 'Pasif Yap' : 'Aktif Yap') + '</button>' +
            '<button class="sm" data-pk="' + c.id + '">Paketler</button>' +
            '<button class="sm d" data-acc="' + c.id + '" data-act="delete">Sil</button>' +
            (c.phone ? '<a class="tel big" href="tel:' + esc(c.phone) + '" title="Ara">📞</a>' : '') + '</div></div>';
        }
        function tr(c) {
          return '<tr>' +
            '<td class="sel"><input type="checkbox" data-sel="' + c.id + '" aria-label="Seç"></td>' +
            '<td><b>' + esc(c.name) + '</b>' + (c.is_admin ? ' <span class="p-badge b">Yönetici</span>' : '') + '</td>' +
            '<td>' + (c.phone ? esc(c.phone) : '<span class="muted">—</span>') + '</td>' +
            '<td>' + durumCip(c) + '</td>' +
            '<td class="num">' + (c.active_packages || 0) + '</td>' +
            '<td>' + hesapCip(c.active) + '</td>' +
            '<td class="acts-cell">' +
              '<button class="p-btn" data-profil="' + c.id + '">Profil</button>' +
              '<button class="p-btn" data-edit="' + c.id + '">Düzenle</button>' +
              '<button class="p-btn" data-acc="' + c.id + '" data-act="toggle">' + (c.active ? 'Pasif' : 'Aktif') + '</button>' +
              '<button class="p-btn" data-pk="' + c.id + '">Paketler</button>' +
              (c.phone ? '<a class="p-btn" href="tel:' + esc(c.phone) + '" title="Ara">☎</a>' : '') +
            '</td></tr>';
        }
        panel(kseg +
          '<div class="filters"><input id="q" placeholder="İsim veya telefon ara…"><select id="f">' +
            '<option value="all">Tümü</option><option value="online">Online</option><option value="offline">Offline</option>' +
            '<option value="active">Aktif</option><option value="passive">Pasif</option></select>' +
            '<span class="sp"></span>' +
            '<button class="p-btn" id="k-csv">CSV indir</button></div>' +
          '<div class="d-mob"><div class="acards">' + (liste.map(kart).join('') || '<div class="empty">Kayıt yok</div>') + '</div></div>' +
          '<div class="d-desk">' + bulkBar('Aktif / Pasif yap') +
            tbl(['<th class="sel"><input type="checkbox" id="sel-all" aria-label="Tümünü seç"></th>',
              thSort(S.kSort, 'name', 'Kurye'), thSort(S.kSort, 'phone', 'Telefon'),
              thSort(S.kSort, 'online', 'Durum'), thSort(S.kSort, 'active_packages', 'Aktif paket', 1),
              thSort(S.kSort, 'active', 'Hesap'), '<th class="acts-th">İşlem</th>']) +
            (liste.map(tr).join('') || tblEmpty(7)) + '</tbody></table></div></div>' +
          '<p class="note d-desk">Pasif hesap giriş yapamaz; kayıtlar korunur (soft delete). Toplu işlem için satırları seçin.</p>');
        Array.prototype.forEach.call($('adm-body').querySelectorAll('[data-kt]'), function (bb) {
          bb.onclick = function () { S.kuryeTab = bb.getAttribute('data-kt'); render(); };
        });
        $('f').value = filter; $('q').value = q;
        $('f').onchange = function () { filter = $('f').value; draw(); };
        $('q').oninput = function () { q = ($('q').value || '').toLocaleLowerCase('tr'); draw(); };
        var csvBtn = $('k-csv');
        if (csvBtn) csvBtn.onclick = function () {
          csvIndir('kuryeler.csv', [['Ad', 'Telefon', 'Durum', 'Aktif paket', 'Hesap']].concat(liste.map(function (c) {
            return [c.name, c.phone || '', c.busy ? 'Meşgul' : c.online ? 'Online' : 'Offline', c.active_packages || 0, c.active ? 'Aktif' : 'Pasif'];
          })));
        };
        bindSort(S.kSort, draw);
        bindBulk();
        bindAccountActions(all);
        Array.prototype.forEach.call($('adm-body').querySelectorAll('[data-profil]'), function (b) {
          b.onclick = function () {
            if (window.ADM_PROFIL) window.ADM_PROFIL.ac(Number(b.getAttribute('data-profil')), draw);
          };
        });
      }
      draw();
    }).catch(showError);
  }

  function viewRestoranlar() {
    head('Restoranlar', 'Hesap yönetimi');
    var rseg = '<div class="seg three"><button data-rt2="list" class="' + (S.restTab === 'list' ? 'on' : '') + '">Restoranlar</button>' +
      '<button data-rt2="analiz" class="' + (S.restTab === 'analiz' ? 'on' : '') + '">📊 Analiz</button>' +
      '<button data-rt2="davet" class="' + (S.restTab === 'davet' ? 'on' : '') + '">＋ Restoran Ekle</button></div>';
    if (S.restTab === 'analiz') {
      panel(rseg);
      var rah = document.createElement('div'); rah.id = 'r-analiz'; $('adm-body').appendChild(rah);
      if (window.ADM_ANALIZ) window.ADM_ANALIZ.restoran(rah);
      Array.prototype.forEach.call($('adm-body').querySelectorAll('[data-rt2]'), function (bb) {
        bb.onclick = function () { S.restTab = bb.getAttribute('data-rt2'); render(); };
      });
      return;
    }
    if (S.restTab === 'davet') {
      panel(rseg);
      var rh = document.createElement('div'); rh.id = 'invite-host'; $('adm-body').appendChild(rh);
      kullaniciEklePane(rh, 'restoran');
      Array.prototype.forEach.call($('adm-body').querySelectorAll('[data-rt2]'), function (bb) {
        bb.onclick = function () { S.restTab = bb.getAttribute('data-rt2'); render(); };
      });
      return;
    }
    API.yonetim('restoranlar').then(function (d) {
      var all = d.restaurants || [];
      var filter = 'all', q = '';
      if (!S.rSort) S.rSort = { k: 'name', d: 1 };
      function hesapCip(aktif) {
        return aktif ? '<span class="p-badge g">Aktif</span>' : '<span class="p-badge r">Pasif</span>';
      }
      function konumMetni(r) {
        if (r.map_url) return 'Harita';
        if (r.latitude != null && r.longitude != null) return Number(r.latitude).toFixed(4) + ', ' + Number(r.longitude).toFixed(4);
        return '—';
      }
      function sirali(list) {
        var st = S.rSort;
        return list.slice().sort(function (a, b) {
          var x = a[st.k], y = b[st.k];
          if (st.k === 'active') { x = a.active ? 1 : 0; y = b.active ? 1 : 0; }
          if (st.k === 'konum') { x = konumMetni(a); y = konumMetni(b); }
          var r = (typeof x === 'string' || typeof y === 'string')
            ? String(x || '').localeCompare(String(y || ''), 'tr')
            : (Number(x || 0) - Number(y || 0));
          return r * st.d;
        });
      }
      function draw() {
        var liste = sirali(all.filter(function (r) {
          if (filter === 'active' && !r.active) return false;
          if (filter === 'passive' && r.active) return false;
          if (q && (r.name || '').toLocaleLowerCase('tr').indexOf(q) < 0 &&
              (r.contact_name || '').toLocaleLowerCase('tr').indexOf(q) < 0 && (r.phone || '').indexOf(q) < 0) return false;
          return true;
        }));
        function kart(r) {
          return '<div class="acard"><div class="ahd"><b>' + esc(r.name) + '</b>' + hesapCip(r.active) + '</div>' +
            '<div class="ameta">Yetkili: ' + esc(r.contact_name || '—') + '</div>' +
            '<div class="ameta">' + (r.phone ? '☎ ' + esc(r.phone) + ' <a class="tel" href="tel:' + esc(r.phone) + '">📞</a>' : 'Telefon yok') + '</div>' +
            '<div class="acts"><button class="sm" data-profil="' + r.id + '">Profil</button>' +
            '<button class="sm" data-edit="' + r.id + '">Düzenle</button>' +
            '<button class="sm" data-kredi="' + r.id + '">💰 Kredi Yükle</button>' +
            '<button class="sm" data-acc="' + r.id + '" data-act="toggle">' + (r.active ? 'Pasif Yap' : 'Aktif Yap') + '</button>' +
            '<button class="sm d" data-acc="' + r.id + '" data-act="delete">Sil</button></div></div>';
        }
        function tr(r) {
          return '<tr>' +
            '<td class="sel"><input type="checkbox" data-sel="' + r.id + '" aria-label="Seç"></td>' +
            '<td><b>' + esc(r.name) + '</b></td>' +
            '<td>' + (r.contact_name ? esc(r.contact_name) : '<span class="muted">—</span>') + '</td>' +
            '<td>' + (r.phone ? esc(r.phone) : '<span class="muted">—</span>') + '</td>' +
            '<td>' + esc(konumMetni(r)) + '</td>' +
            '<td>' + hesapCip(r.active) + '</td>' +
            '<td class="acts-cell">' +
              '<button class="p-btn" data-profil="' + r.id + '">Profil</button>' +
              '<button class="p-btn" data-edit="' + r.id + '">Düzenle</button>' +
              '<button class="p-btn" data-kredi="' + r.id + '">💰 Kredi</button>' +
              '<button class="p-btn" data-acc="' + r.id + '" data-act="toggle">' + (r.active ? 'Pasif' : 'Aktif') + '</button>' +
              (r.phone ? '<a class="p-btn" href="tel:' + esc(r.phone) + '" title="Ara">☎</a>' : '') +
            '</td></tr>';
        }
        panel(rseg +
          '<div class="filters"><input id="rq" placeholder="Restoran / yetkili / telefon ara…">' +
            '<button class="sm " data-f="all">Tümü</button>' +
            '<button class="sm " data-f="active">Aktif</button>' +
            '<button class="sm " data-f="passive">Pasif</button>' +
            '<span class="sp"></span><button class="p-btn" id="r-csv">CSV indir</button></div>' +
          '<div class="d-mob"><div class="acards">' + (liste.map(kart).join('') || '<div class="empty">Kayıt yok</div>') + '</div></div>' +
          '<div class="d-desk">' + bulkBar('Aktif / Pasif yap') +
            tbl(['<th class="sel"><input type="checkbox" id="sel-all" aria-label="Tümünü seç"></th>',
              thSort(S.rSort, 'name', 'Restoran'), thSort(S.rSort, 'contact_name', 'Yetkili'),
              thSort(S.rSort, 'phone', 'Telefon'), thSort(S.rSort, 'konum', 'Konum'),
              thSort(S.rSort, 'active', 'Hesap'), '<th class="acts-th">İşlem</th>']) +
            (liste.map(tr).join('') || tblEmpty(7)) + '</tbody></table></div></div>' +
          '<p class="note d-desk">Pasif yapılan hesap giriş yapamaz; raporlar korunur (soft delete).</p>');
        Array.prototype.forEach.call($('adm-body').querySelectorAll('[data-rt2]'), function (bb) {
          bb.onclick = function () { S.restTab = bb.getAttribute('data-rt2'); render(); };
        });
        $('rq').value = q;
        $('rq').oninput = function () { q = ($('rq').value || '').toLocaleLowerCase('tr'); draw(); };
        Array.prototype.forEach.call($('adm-body').querySelectorAll('[data-f]'), function (b) {
          b.classList.toggle('p', filter === b.getAttribute('data-f'));
          b.onclick = function () { filter = b.getAttribute('data-f'); draw(); };
        });
        var csvBtn = $('r-csv');
        if (csvBtn) csvBtn.onclick = function () {
          csvIndir('restoranlar.csv', [['Restoran', 'Yetkili', 'Telefon', 'Konum', 'Hesap']].concat(liste.map(function (r) {
            return [r.name, r.contact_name || '', r.phone || '', konumMetni(r), r.active ? 'Aktif' : 'Pasif'];
          })));
        };
        bindSort(S.rSort, draw);
        bindBulk();
        bindAccountActions(all);
        Array.prototype.forEach.call($('adm-body').querySelectorAll('[data-profil]'), function (b) {
          b.onclick = function () {
            if (window.ADM_PROFIL) window.ADM_PROFIL.ac(Number(b.getAttribute('data-profil')), draw);
          };
        });
        Array.prototype.forEach.call($('adm-body').querySelectorAll('[data-kredi]'), function (b) {
          b.onclick = function () { krediYukle(Number(b.getAttribute('data-kredi'))); };
        });
        Array.prototype.forEach.call($('adm-body').querySelectorAll('[data-edit]'), function (b) {
          b.onclick = function () {
            var r = all.filter(function (x) { return x.id === Number(b.getAttribute('data-edit')); })[0] || {};
            accountEdit(Number(b.getAttribute('data-edit')), 'restoran', r.name, r.phone, r.contact_name, r.location);
          };
        });
      }
      draw();
    }).catch(showError);
  }

  function accountEdit(id, role, name, phone, contact, konum) {
    var sh = UI.openSheet(
      '<h2>Düzenle · ' + esc(name) + '</h2>' +
      '<div class="fld"><label>Ad</label><input id="e-name" value="' + esc(name) + '"></div>' +
      (role === 'restoran' ? '<div class="fld"><label>Yetkili adı</label><input id="e-contact" value="' + esc(contact || '') + '"></div>' : '') +
      (role === 'restoran' ? '<div class="fld"><label>Restoran konumu (Maps linki veya lat,lng)</label>' +
        '<input id="e-loc" value="' + esc(konum || '') + '" placeholder="https://maps.app.goo.gl/…"></div>' : '') +
      (role === 'restoran' ? '<div class="fld"><label>Çalışma tipi</label>' +
        '<select id="e-mod" style="height:40px;width:100%;background:#121416;border:1px solid var(--line2);border-radius:8px;color:var(--tx)">' +
          '<option value="kredi">Bakiyeli (ön ödemeli)</option><option value="anlik">Anlık ödeme</option></select></div>' +
        '<div class="fld"><label>Kredi limiti (TL, eksi sınır)</label><input id="e-limit" type="number" value="0"></div>' : '') +
      '<div class="fld"><label>Telefon</label><input id="e-phone" inputmode="tel" value="' + esc(phone || '') + '"></div>' +
      '<div class="err" id="e-err"></div>' +
      '<button class="p" id="e-save">Kaydet</button>' +
      '<button class="d" id="e-cancel">Vazgeç</button>');
    if (role === 'restoran') {
      API.get('/api/yonetim/cari?taraf=restoran&id=' + id).then(function (d) {
        var em = sh.querySelector('#e-mod'), el = sh.querySelector('#e-limit');
        if (em && d.hesap) em.value = String(d.hesap.odeme_bicimi || 'anlik');
        if (el && d.hesap) el.value = Number(d.hesap.kredi_limiti || 0);
      }).catch(function () {});
    }
    sh.querySelector('#e-cancel').onclick = function () { UI.closeSheet(); };
    sh.querySelector('#e-save').onclick = function () {
      var body = { id: id, name: sh.querySelector('#e-name').value.trim(), phone: sh.querySelector('#e-phone').value.trim() };
      if (role === 'restoran') {
        body.contact_name = sh.querySelector('#e-contact').value.trim();
        body.location = (sh.querySelector('#e-loc').value || '').trim();
        var em = sh.querySelector('#e-mod'), el = sh.querySelector('#e-limit');
        if (em) body.odeme_bicimi = em.value;
        if (el) body.kredi_limiti = Number(el.value || 0);
      }
      API.yonetim('hesapGuncelle', body).then(function () {
        UI.closeSheet(); UI.toast('Kaydedildi', 'success'); render();
      }).catch(function (e) { sh.querySelector('#e-err').textContent = e.message || 'Kaydedilemedi'; });
    };
  }

  function bindAccountActions(all) {
    Array.prototype.forEach.call($('adm-body').querySelectorAll('[data-acc]'), function (b) {
      b.onclick = function () {
        var act = b.getAttribute('data-act');
        var id = Number(b.getAttribute('data-acc'));
        if (act === 'delete') {
          UI.onay('Hesap silinsin mi?', 'Soft delete: kayıtlar korunur, hesap pasifleşir.', 'Sil').then(function (evet) {
            if (!evet) return;
            API.yonetim('hesap', { id: id, action: act }).then(function () {
              UI.toast('Kaydedildi', 'success'); render();
            }).catch(function (e) { UI.toast(e.message || 'İşlem başarısız', 'error'); });
          });
          return;
        }
        API.yonetim('hesap', { id: id, action: act }).then(function () {
          UI.toast('Kaydedildi', 'success'); render();
        }).catch(function (e) { UI.toast(e.message || 'İşlem başarısız', 'error'); });
      };
    });
    Array.prototype.forEach.call($('adm-body').querySelectorAll('[data-pk]'), function (b) {
      b.onclick = function () {
        var id = Number(b.getAttribute('data-pk'));
        API.yonetim('kuryePaketler', { courier: id }).then(function (r) {
          var items = r.packages || [];
          UI.openSheet('<h2>Aktif paketler</h2>' + (items.length ? items.map(function (p) {
            return '<div class="offeritem"><b>#' + p.batch + '-' + p.number + ' · ' + esc(p.restaurant) + '</b>' +
              '<small>' + esc(p.region || '') + ' · ' + esc(p.status) + (p.cancelled_by_name ? ' · İptal: ' + esc((p.cancelled_by_role === 'restoran' ? 'Restoran' : p.cancelled_by_role === 'kurye' ? 'Kurye' : 'Yönetici') + ' ' + p.cancelled_by_name) : '') + ' · ' +
              (p.distance_km == null ? 'km yok' : esc(String(p.distance_km)) + ' km') + ' · ' +
              (p.fee_tl == null ? 'ücret yok' : money(p.fee_tl)) + '</small></div>';
          }).join('') : '<div class="empty">Aktif paket yok.</div>') +
            '<button class="d" id="pk-close" style="width:100%;margin-top:8px">Kapat</button>');
          $('pk-close').onclick = function () { UI.closeSheet(); };
        }).catch(function (e) { UI.toast(e.message || 'Alınamadı', 'error'); });
      };
    });
    Array.prototype.forEach.call($('adm-body').querySelectorAll('[data-edit]'), function (b) {
      b.onclick = function () {
        var id = Number(b.getAttribute('data-edit'));
        var row = all.filter(function (x) { return x.id === id; })[0] || {};
        var konum = row.map_url || (row.latitude != null && row.longitude != null
          ? String(row.latitude) + ',' + String(row.longitude) : '');
        accountEdit(id, row.latitude !== undefined || row.contact_name !== undefined ? 'restoran' : 'kurye',
          row.name || '', row.phone || '', row.contact_name || '', konum);
      };
    });
  }

  function showError(e) {
    panel('<div class="empty"><b>Bağlantı hatası</b>' + esc(e.message || 'İstek başarısız') + '</div>');
  }

  function viewBolgeler(sekmeIci) {
    if (!sekmeIci) head('Bölgeler', 'Restoran bölge listesi');
    var hedef = sekmeIci ? panelAy : panel;
    API.yonetim('bolgeler').then(function (d) {
      hedef('<div class="filters"><input id="nr" placeholder="Yeni bölge…"><button class="p sm" id="add">Ekle</button></div>' +
        '<div id="blist">' + (d.regions || []).map(function (r, i) {
          return '<div class="brow" data-name="' + esc(r) + '">' +
            '<span class="bname"><b>' + (i + 1) + '.</b> ' + esc(r) + '</span>' +
            '<span class="bactions">' +
              '<button class="sm" data-up="' + esc(r) + '" title="Yukarı taşı">▲</button>' +
              '<button class="sm" data-down="' + esc(r) + '" title="Aşağı taşı">▼</button>' +
              '<button class="sm d" data-del="' + esc(r) + '" title="Sil">✕</button>' +
            '</span></div>';
        }).join('') + '</div>' +
        '<p class="note" style="margin:8px 0 2px"><b>Değişiklikler otomatik kaydedilir.</b> ' +
          'Ekle · ✕ sil · ▲▼ sırala işlemleri anında sunucuya yazılır (ayrıca “Kaydet”e gerek yok).</p>' +
        '<p class="note">Restoranın ve kuryenin bölge listesi buradan beslenir.</p>');
      $('add').onclick = function () {
        API.yonetim('bolge', { action: 'add', name: $('nr').value.trim() }).then(function () {
          UI.toast('Bölge eklendi', 'success'); render();
        }).catch(function (e) { UI.toast(e.message || 'Eklenemedi', 'error'); });
      };
      bindRegionMove();
      Array.prototype.forEach.call($('adm-body').querySelectorAll('[data-del]'), function (b) {
        b.onclick = function () {
          var ad = b.getAttribute('data-del');
          // Silme onayı (yanlış dokunuşu önler)
          var sh = UI.openSheet(
            '<h2>Bölgeyi sil</h2>' +
            '<p><b>' + esc(ad) + '</b> bölgesi silinsin mi?</p>' +
            '<p class="note">Bölge yalnız seçim listesinden kalkar; mevcut siparişler ve kayıtlar silinmez.</p>' +
            '<div class="acts" style="gap:8px;flex-wrap:nowrap">' +
              '<button class="g" id="bd-no" style="flex:1">Hayır</button>' +
              '<button class="d" id="bd-yes" style="flex:1">Evet, sil</button>' +
            '</div>');
          sh.querySelector('#bd-no').onclick = function () { UI.closeSheet(); };
          sh.querySelector('#bd-yes').onclick = function () {
            UI.closeSheet();
            API.yonetim('bolge', { action: 'del', name: ad }).then(function () {
              UI.toast('Bölge silindi', 'success'); render();
            }).catch(function (e) { UI.toast(e.message || 'Silinemedi', 'error'); });
          };
        };
      });
    }).catch(showError);
  }

  function bindRegionMove() {
    var list = $('blist');
    if (!list) return;
    function renumber() {
      Array.prototype.forEach.call(list.querySelectorAll('.brow'), function (row, i) {
        row.querySelector('.bname b').textContent = (i + 1) + '.';
      });
    }
    function save() {
      var order = Array.prototype.map.call(list.querySelectorAll('.brow'), function (r) { return r.getAttribute('data-name'); });
      API.yonetim('bolgeSirala', { regions: order }).then(function () {
        UI.toast('Sıralama kaydedildi', 'success');
      }).catch(function (e) { UI.toast(e.message || 'Kaydedilemedi', 'error'); });
    }
    function move(row, dir) {
      if (!row) return;
      if (dir < 0 && row.previousElementSibling) list.insertBefore(row, row.previousElementSibling);
      if (dir > 0 && row.nextElementSibling) list.insertBefore(row.nextElementSibling, row);
      renumber();
      save();
    }
    Array.prototype.forEach.call(list.querySelectorAll('[data-up]'), function (b) {
      b.onclick = function () { move(b.closest('.brow'), -1); };
    });
    Array.prototype.forEach.call(list.querySelectorAll('[data-down]'), function (b) {
      b.onclick = function () { move(b.closest('.brow'), 1); };
    });
  }

  function viewProfil() {
    if (!S.profilTab) S.profilTab = 'yoneticiler';
    head('Profil', 'Yöneticiler · Şifre');
    panel('<div class="seg two" id="pf-seg">' +
      '<button data-pf="yoneticiler" class="' + (S.profilTab === 'yoneticiler' ? 'on' : '') + '">Yöneticiler</button>' +
      '<button data-pf="sifre" class="' + (S.profilTab === 'sifre' ? 'on' : '') + '">Şifre</button></div>' +
      '<div id="pf-body"></div>');
    Array.prototype.forEach.call($('pf-seg').children, function (b) {
      b.onclick = function () { S.profilTab = b.getAttribute('data-pf'); viewProfil(); };
    });
    if (S.profilTab === 'sifre') drawSifre();
    else drawYoneticiler();
  }

  function drawYoneticiler() {
    var host = $('pf-body');
    host.innerHTML = '<div class="card" style="padding:14px;margin-bottom:12px">' +
      '<b style="display:block;margin-bottom:8px">Yönetici ekle</b>' +
      '<div class="fld"><label>Adı Soyadı</label><input id="yn-name" placeholder="Ad Soyad"></div>' +
      '<div class="fld"><label>Telefon</label><input id="yn-phone" inputmode="tel" placeholder="0546 208 99 00"></div>' +
      '<div class="err" id="yn-err"></div>' +
      '<button class="p" id="yn-add">Yönetici Ekle</button>' +
      '<p class="note">Eklenen yönetici <b>Destek</b> sayfasında restoran ve kuryelere kart olarak görünür; ayrıca kendi telefonu ve PIN’i ile giriş yapabilir (ilk girişte PIN değiştirir).</p>' +
      '</div>' +
      '<div id="yn-list"><div class="empty">Yükleniyor…</div></div>';

    $('yn-add').onclick = function () {
      var err = $('yn-err'); err.textContent = '';
      var ad = $('yn-name').value.trim(), tel = $('yn-phone').value.trim();
      if (ad.length < 2) { err.textContent = 'Ad soyad girin.'; return; }
      if (!/^\+?[0-9 ()\-]{10,20}$/.test(tel)) { err.textContent = 'Telefon geçersiz. Örnek: 05462089900'; return; }
      var btn = $('yn-add'); btn.disabled = true;
      API.yonetim('yonetici', { name: ad, phone: tel }).then(function (r) {
        btn.disabled = false;
        UI.toast('Yönetici eklendi', 'success');
        UI.openSheet('<h2>Yönetici eklendi</h2>' +
          '<p><b>' + esc(r.name) + '</b> · ' + esc(r.phone) + '</p>' +
          '<p>Giriş PIN’i: <b style="font-size:20px;letter-spacing:4px">' + esc(r.pin) + '</b></p>' +
          '<p class="note">Bu PIN’i yöneticiye iletin; ilk girişte değiştirmesi istenir.</p>' +
          '<div class="acts" style="gap:8px"><button class="p" id="yo-tamam" style="flex:1">Tamam</button></div>');
        var ts = document.querySelector('#yo-tamam');
        if (ts) ts.onclick = function () { UI.closeSheet(); };
        drawYoneticiler();
      }).catch(function (e) {
        btn.disabled = false;
        err.textContent = e.message || 'Eklenemedi';
      });
    };

    API.yonetim('yoneticiler').then(function (d) {
      var items = (d && d.items) || [];
      $('yn-list').innerHTML = items.length ? items.map(function (y) {
        var harf = esc(String(y.name || '?').trim().charAt(0).toUpperCase());
        return '<div class="ycard">' +
          '<div class="yava">' + harf + '</div>' +
          '<div class="ymeta"><b>' + esc(y.name) + (y.self ? ' <em class="ybadge">siz</em>' : '') +
            (!y.active ? ' <em class="ybadge off">pasif</em>' : '') + '</b>' +
            '<small>' + esc(y.phone || 'Telefon yok') + '</small></div>' +
          '<div class="yacts">' +
            (y.phone ? '<a class="ycall" href="tel:' + esc(y.phone) + '">📞 Ara</a>' : '') +
            (y.self ? '' : '<button class="sm d" data-ydel="' + y.id + '" title="Sil">✕</button>') +
          '</div></div>';
      }).join('') : '<div class="empty">Henüz yönetici yok</div>';

      Array.prototype.forEach.call($('yn-list').querySelectorAll('[data-ydel]'), function (b) {
        b.onclick = function () {
          var id = Number(b.getAttribute('data-ydel'));
          var kart = b.closest('.ycard');
          var ad = kart ? (kart.querySelector('b') || {}).textContent : '';
          var sh = UI.openSheet('<h2>Yöneticiyi sil</h2>' +
            '<p><b>' + esc(ad || '') + '</b> silinsin mi? Destek sayfasından kalkar ve girişi kapanır.</p>' +
            '<div class="acts" style="gap:8px;flex-wrap:nowrap">' +
              '<button class="g" id="yd-no" style="flex:1">Hayır</button>' +
              '<button class="d" id="yd-yes" style="flex:1">Evet, sil</button></div>');
          sh.querySelector('#yd-no').onclick = function () { UI.closeSheet(); };
          sh.querySelector('#yd-yes').onclick = function () {
            UI.closeSheet();
            API.yonetim('yoneticiSil', { id: id }).then(function () {
              UI.toast('Yönetici silindi', 'success'); drawYoneticiler();
            }).catch(function (e) { UI.toast(e.message || 'Silinemedi', 'error'); });
          };
        };
      });
    }).catch(function (e) {
      $('yn-list').innerHTML = '<div class="empty"><b>Liste alınamadı</b>' + esc(e.message || '') + '</div>';
    });
  }

  function drawSifre() {
    var u = (S.session && S.session.user) || {};
    var kilit = '';   // düz metin PIN saklanmıyor → mevcut PIN alanı boş
    $('pf-body').innerHTML =
      '<div class="card" style="padding:14px;max-width:420px">' +
        '<b style="display:block;margin-bottom:8px">Kendi bilgilerim</b>' +
        '<div class="fld"><label>Adı Soyadı</label><input id="pf-name" value="' + esc(u.name || '') + '"></div>' +
        '<div class="fld"><label>Telefon</label><input id="pf-phone" inputmode="tel" value="' + esc(u.phone || '') + '" placeholder="0546 208 99 00"></div>' +
        '<div class="err" id="pf-err"></div>' +
        '<button class="p" id="pf-save">Bilgileri Kaydet</button>' +
      '</div>' +
      '<div class="card" style="padding:14px;max-width:420px;margin-top:12px">' +
        '<b style="display:block;margin-bottom:8px">PIN değiştir</b>' +
        '<div class="fld"><label>Mevcut PIN</label><div class="pinwrap"><input id="pf-old" type="password" inputmode="numeric" maxlength="4" value="' + kilit + '">' +
          '<button type="button" class="eye" data-eye="pf-old">👁</button></div></div>' +
        '<div class="fld"><label>Yeni PIN</label><div class="pinwrap"><input id="pf-new" type="password" inputmode="numeric" maxlength="4" placeholder="••••">' +
          '<button type="button" class="eye" data-eye="pf-new">👁</button></div></div>' +
        '<div class="fld"><label>Yeni PIN (tekrar)</label><div class="pinwrap"><input id="pf-new2" type="password" inputmode="numeric" maxlength="4" placeholder="••••">' +
          '<button type="button" class="eye" data-eye="pf-new2">👁</button></div></div>' +
        '<div class="err" id="pf-pinerr"></div>' +
        '<button class="p" id="pf-pinsave">PIN\'i Güncelle</button>' +
      '</div>';

    $('pf-save').onclick = function () {
      var err = $('pf-err'); err.textContent = '';
      API.profil({ name: $('pf-name').value.trim(), phone: $('pf-phone').value.trim() }).then(function (r) {
        S.session.user = r.user;
        UI.toast('Bilgiler kaydedildi', 'success');
        drawSifre();
      }).catch(function (e) { err.textContent = e.message || 'Kaydedilemedi'; });
    };
    $('pf-pinsave').onclick = function () {
      var err = $('pf-pinerr'); err.textContent = '';
      var o = $('pf-old').value.trim(), n = $('pf-new').value.trim(), n2 = $('pf-new2').value.trim();
      if (!/^\d{4}$/.test(n)) { err.textContent = 'Yeni PIN 4 haneli olmalı'; return; }
      if (n !== n2) { err.textContent = 'Yeni PIN\'ler uyuşmuyor'; return; }
      if (n === o) { err.textContent = 'Yeni PIN eskisinden farklı olmalı'; return; }
      API.pinDegistir(o, n).then(function () {
        UI.toast('PIN güncellendi', 'success');
        drawSifre();
      }).catch(function (e) { err.textContent = e.message || 'Güncellenemedi'; });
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

  var AYARLAR = [['fiyat', 'Fiyatlandırma'], ['kurallar', 'Kurallar'], ['bolgeler', 'Bölgeler'], ['tanilama', 'Tanılama'], ['logs', 'Logs']];

  function viewAyarlar() {
    if (!S.ayarTab) S.ayarTab = 'fiyat';
    head('Sistem', 'Fiyatlandırma · Kurallar · Bölgeler · Tanılama · Logs');
    panel('<div class="seg ayar-seg ayar-5" id="ay-seg">' + AYARLAR.map(function (a) {
      return '<button data-ay="' + a[0] + '" class="' + (S.ayarTab === a[0] ? 'on' : '') + '">' + a[1] + '</button>';
    }).join('') + '</div><div id="ay-body"></div>');
    Array.prototype.forEach.call($('ay-seg').children, function (b) {
      b.onclick = function () { S.ayarTab = b.getAttribute('data-ay'); viewAyarlar(); };
    });
    if (S.ayarTab === 'kurallar') drawKurallar();
    else if (S.ayarTab === 'bolgeler') viewBolgeler(true);
    else if (S.ayarTab === 'tanilama') drawTanilama();
    else if (S.ayarTab === 'logs') drawLogs();
    else drawTarife();
  }

  function drawTarife(altBolum) {
    var hedef = altBolum ? document.getElementById('ay-tarife') : null;
    API.yonetim('tarife').then(function (d) {
      var tariff = d.tariff || [];
      var bounds = d.tariff_bounds || [];
      var labels = d.tariff_intervals || [];
      var html = '<div class="ay2">' +
        '<div>' +
          '<h3 style="font-size:14px;margin:0 0 8px">Taban ücret</h3>' +
          '<div class="fld"><label>0–3 km sabit ücret (TL)</label>' +
          '<input id="t0" type="number" value="' + (tariff[0] || 0) + '"></div>' +
          '<div class="fld" style="margin-top:10px"><label>10+ km sonrası km başı ek ücret (TL)</label>' +
          '<input id="textra" type="number" min="0" value="' + (d.extra_per_km != null ? d.extra_per_km : 100) + '"></div>' +
          '<button class="p" id="tsave" style="margin-top:10px">Kaydet</button>' +
          '<p class="note">Not: 10 km üzerindeki her tam/km dilimi için bu tutar taban ücrete eklenir. ' +
          'Örnek: 12,1 km → 640 TL + 3 × ek ücret.</p>' +
        '</div>' +
        '<div>' +
          '<h3 style="font-size:14px;margin:0 0 8px">Sabit ücretler (km aralığı)</h3>' +
          '<div class="tier-grid">' +
          tariff.slice(1).map(function (v, i) {
            return '<div class="tier-row"><span>' + esc(labels[i + 1] || ((i + 1) + ' km')) + ' km</span>' +
              '<input type="number" data-t="' + (i + 1) + '" value="' + v + '"></div>';
          }).join('') + '</div>' +
        '</div>' +
      '</div>';
      if (hedef) hedef.innerHTML = html; else panelAy(html);
      $('tsave').onclick = function () {
        var values = [Number($('t0').value) || 0];
        Array.prototype.forEach.call($('adm-body').querySelectorAll('[data-t]'), function (inp) {
          values[Number(inp.getAttribute('data-t'))] = Number(inp.value) || 0;
        });
        API.yonetim('tarifeKaydet', { tariff: values, extra_per_km: Number($('textra').value) || 0 })
          .then(function () { UI.toast('Tarife kaydedildi', 'success'); })
          .catch(function (e) { UI.toast(e.message || 'Kaydedilemedi', 'error'); });
      };
    }).catch(showError);
  }

  function drawKurallar() {
    API.yonetim('tarife').then(function (d) {
      var st = d.settings || d || {};
      var r = st.rules || {};
      var alan = function (id, baslik, deger) {
        return '<div class="fld"><label>' + baslik + '</label><textarea id="' + id + '" rows="4">' + esc(deger || '') + '</textarea></div>';
      };
      panelAy('<h3 style="font-size:15px;margin:0 0 8px">Kurye paket limiti</h3>' +
        '<div class="fld" style="max-width:220px"><label>Aynı anda taşınabilecek paket (1–99)</label>' +
        '<input id="lim" type="number" min="1" max="99" value="' + (st.limit || 3) + '"></div>' +
        '<h3 style="font-size:15px;margin:0 0 8px">Çalışma saatleri</h3>' +
        '<div class="acts" style="gap:8px;max-width:420px">' +
          '<div class="fld" style="flex:1;margin:0"><label>Açılış</label><input id="open" type="time" value="' + esc(st.open_time || '07:00') + '"></div>' +
          '<div class="fld" style="flex:1;margin:0"><label>Kapanış</label><input id="close" type="time" value="' + esc(st.close_time || '22:00') + '"></div>' +
        '</div>' +
        '<h3 style="font-size:15px;margin:16px 0 8px">Metinler</h3>' +
        alan('r-mesafeler', 'Mesafeler', r.mesafeler) +
        alan('r-teslimat', 'Teslimat süresi', r.teslimat) +
        alan('r-iptal', 'İptal durumları (paket iptali + 10 dk hakediş kuralı)', r.iptal) +
        '<p class="note" style="margin:-4px 0 10px">Bu metin bilgilendirme amaçlıdır; <b>hakediş hesabı koddan</b> yapılır: ' +
          'alınmadı → 0 · 0–10 dk → 0 · 10+ dk → <b>taban ücret ' + money((st.tariff || [0])[0] || 0) + '</b> · kurye iptali → tam ücret.</p>' +
        alan('r-cihaz', 'Cihaz (POS–Telefon)', r.cihaz) +
        alan('r-sabit', 'Sabit kurye', r.sabit) +
        '<button class="p" id="ksave" style="margin-top:6px">Kaydet</button>');
      var limZaman = null, limSon = Number($('lim').value) || 0;
      $('lim').oninput = function () {
        clearTimeout(limZaman);
        limZaman = setTimeout(function () {
          var v = Number($('lim').value);
          if (!v || v === limSon) return;
          API.yonetim('limit', { limit: v }).then(function () {
            limSon = v;
            UI.toast('Limit kaydedildi: ' + v, 'success');
          }).catch(function (e) { UI.toast(e.message || 'Kaydedilemedi', 'error'); });
        }, 600);
      };
      $('ksave').onclick = function () {
        var body = {
          open_time: $('open').value, close_time: $('close').value,
          rules: {
            mesafeler: $('r-mesafeler').value, teslimat: $('r-teslimat').value, iptal: $('r-iptal').value,
            cihaz: $('r-cihaz').value, sabit: $('r-sabit').value,
          },
        };
        API.yonetim('sistem', body).then(function () {
          UI.toast('Kurallar ve saatler kaydedildi', 'success');
        }).catch(function (e) { UI.toast(e.message || 'Kaydedilemedi', 'error'); });
      };
    }).catch(showError);
  }

  function drawTanilama() {
    var logs = (API.logs ? API.logs() : []).slice(-60);
    panelAy('<div class="card" style="padding:12px;font-size:12px">' +
        '<div><b>Mod:</b> ' + (API.mode === 'real' ? 'CANLI' : 'MİMİK') + ' · <b>initData:</b> ' +
        (window.Telegram && Telegram.WebApp && Telegram.WebApp.initData ? 'var' : 'YOK') + '</div>' +
        '<div><b>Son hata:</b> ' + esc(API.lastError || '—') + '</div></div>' +
      '<div class="card" style="padding:12px;font-size:12px;white-space:pre-wrap">' +
        (logs.length ? logs.map(esc).join('\n') : 'Kayıt yok.') + '</div>' +
      '<div id="kq" class="card" style="padding:12px;font-size:12px;margin-top:8px">Bildirim kuyruğu yükleniyor…</div>' +
      '<button class="p" id="log-send" style="width:100%;margin-top:8px">Sunucuya Gönder</button>');
    $('log-send').onclick = function () {
      API.sendLogs('tanılama').then(function () { UI.toast('Gönderildi', 'success'); })
        .catch(function (e) { UI.toast(e.message || 'Gönderilemedi', 'error'); });
    };
    // Faz D: bildirim kuyruğu durumu
    API.yonetim('kuyruk').then(function (d) {
      var c = d.counts || {};
      var olu = (d.dead || []).length;
      $('kq').innerHTML = '<div><b>Bildirim kuyruğu:</b> bekleyen ' + (c.yeni || 0) + ' · ölü ' + (c.olu || 0) + ' · toplam ' + (c.toplam || 0) + '</div>' +
        (olu ? '<div style="margin-top:6px;color:#b00">8 denemede ulaşmayan ' + olu + ' bildirim var.</div>' +
          '<button class="p sm" id="kq-tekrar" style="margin-top:8px">Ölüleri tekrar dene</button>' : '');
      var b = $('kq-tekrar');
      if (b) b.onclick = function () {
        API.yonetim('kuyrukTekrar', {}).then(function (r) {
          UI.toast('Tekrar denendi · gönderilen ' + (r.gonderilen || 0), 'success'); drawTanilama();
        }).catch(function (e) { UI.toast(e.message || 'Hata', 'error'); });
      };
    }).catch(function () { var el = $('kq'); if (el) el.textContent = 'Kuyruk bilgisi alınamadı.'; });
  }

  function drawLogs() {
    if (!S.logKaynak) S.logKaynak = '';
    panelAy('<div class="filters" style="margin-bottom:10px">' +
        '<select id="lg-kaynak">' +
          [['', 'Tümü'], ['sistem', 'Sistem'], ['kurye', 'Kurye'], ['restoran', 'Restoran'], ['yonetici', 'Yönetici'], ['istemci', 'İstemci']].map(function (x) {
            return '<option value="' + x[0] + '"' + (S.logKaynak === x[0] ? ' selected' : '') + '>' + x[1] + '</option>';
          }).join('') +
        '</select>' +
        '<button class="p sm" id="lg-yenile">↻ Yenile</button>' +
        '<button class="d sm" id="lg-temizle">Temizle</button>' +
      '</div><div id="lg-liste"><div class="empty">Yükleniyor…</div></div>');
    function yukle() {
      API.yonetim('loglar', { kaynak: S.logKaynak }).then(function (d) {
        var items = d.items || [];
        document.getElementById('lg-liste').innerHTML =
          '<div class="note" style="margin-bottom:6px">Toplam ' + (d.total || 0) + ' kayıt · son ' + items.length + '</div>' +
          (items.length ? '<div class="card" style="padding:6px 10px">' + items.map(function (l) {
            return '<div class="logrow"><span class="lt">' + dt(new Date(l.at * 1000).toISOString()) + '</span>' +
              '<span class="lk ' + esc(l.source) + '">' + esc(l.source) + '</span>' +
              '<span class="lm">' + esc(l.message) + '</span></div>';
          }).join('') + '</div>' : '<div class="empty">Kayıt yok.</div>');
      }).catch(showError);
    }
    yukle();
    $('lg-kaynak').onchange = function () { S.logKaynak = $('lg-kaynak').value; yukle(); };
    $('lg-yenile').onclick = yukle;
    $('lg-temizle').onclick = function () {
      UI.openSheet('<h2>Logları temizle</h2><p>' + (S.logKaynak ? 'Seçili kaynağın' : 'Tüm') + ' kayıtları silinsin mi?</p>' +
        '<button class="d" id="lg-ok" style="width:100%">Sil</button>' +
        '<button class="d" id="lg-vaz" style="width:100%;margin-top:6px">Vazgeç</button>');
      document.getElementById('lg-vaz').onclick = function () { UI.closeSheet(); };
      document.getElementById('lg-ok').onclick = function () {
        API.yonetim('loglarTemizle', { kaynak: S.logKaynak }).then(function (r) {
          UI.closeSheet(); UI.toast((r.deleted || 0) + ' kayıt silindi', 'success'); yukle();
        }).catch(function (e) { UI.toast(e.message || 'Silinemedi', 'error'); });
      };
    };
  }

  function viewSonTalepler() {
    head('Son Talepler', 'Son 30 talep');
    function load(refresh) {
    API.yonetim('sontalepler').then(function (d) {
      var rows = (d.batches || []).map(function (b) {
        return '<tr><td>#' + b.id + '</td><td>' + esc(b.name) + '</td><td class="num">' + b.n + '</td>' +
          '<td>' + dt(b.created_at) + '</td></tr>';
      }).join('');
      panel('<div class="filters" style="margin-bottom:8px"><button class="p" id="st-ref" style="padding:10px 18px;font-size:15px">↻ Yenile</button></div>' +
        '<table class="tbl"><thead><tr><th>Talep</th><th>Restoran</th><th class="num">Paket</th><th>Tarih</th></tr></thead>' +
        '<tbody>' + (rows || '<tr><td colspan="4">Kayıt yok</td></tr>') + '</tbody></table>');
      if (refresh) UI.toast('Güncellendi', 'success');
      $('st-ref').onclick = function () { this.disabled = true; this.textContent = 'Yükleniyor…'; load(true); };
    }).catch(showError);
    }
    load(false);
  }

  function viewKuryeDurum() {
    head('Kurye Durumu', 'Canlı bağlantı ve yük');
    API.yonetim('kuryeler').then(function (d) {
      var all = d.couriers || [], filter = 'all';
      function draw() {
        var rows = all.filter(function (c) {
          if (filter === 'online') return c.online;
          if (filter === 'offline') return !c.online;
          if (filter === 'locked') return !!c.locked;
          if (filter === 'active') return (c.active_packages || 0) > 0;
          return true;
        }).map(function (c) {
          return '<tr><td>' + esc(c.name) + '</td>' +
            '<td>' + (c.online ? '<span class="tag ok">Online</span>' : '<span class="tag">Offline</span>') + '</td>' +
            '<td>' + (c.locked ? '<span class="tag er">Kilitli</span>' : '—') + '</td>' +
            '<td class="num">' + (c.active_packages || 0) + '</td></tr>';
        }).join('');
        panel('<div class="filters">' + [['all', 'Tümü'], ['online', 'Online'], ['offline', 'Offline'], ['locked', 'Kilitli'], ['active', 'Paketli']].map(function (f) {
          return '<button class="sm ' + (filter === f[0] ? 'p' : '') + '" data-kf="' + f[0] + '">' + f[1] + '</button>';
        }).join('') + '</div>' +
          '<table class="tbl"><thead><tr><th>Kurye</th><th>Bağlantı</th><th>Durum</th><th class="num">Aktif paket</th></tr></thead>' +
          '<tbody>' + (rows || '<tr><td colspan="4">Kayıt yok</td></tr>') + '</tbody></table>');
        Array.prototype.forEach.call($('adm-body').querySelectorAll('[data-kf]'), function (b) {
          b.onclick = function () { filter = b.getAttribute('data-kf'); draw(); };
        });
      }
      draw();
    }).catch(showError);
  }

  /* ---------------- Raporlar · Dashboard + Analiz ---------------- */
  function viewRapor() {
    var tab = S.raporTab || 'dashboard';
    if (!S.raporF) S.raporF = { aralik: 'tum', from: '', to: '', odeme: 'all', taraf: 'all', tip: 'all', durum: 'all', hakedis: 'all', q: '', grupla: 'yok', acik: false };
    var F = S.raporF;
    var jeton = (S.rapJeton = (S.rapJeton || 0) + 1);
    head('Raporlar', 'Dashboard · Analiz');

    var ARALIK = [['bugun', 'Bugün'], ['hafta', 'Bu hafta'], ['ay', 'Bu ay'], ['tum', 'Tümü']];
    var ODEME = [['all', 'Tümü'], ['odenen', 'Yapıldı'], ['odenmeyen', 'Yapılmadı']];
    var GRUP = [['yok', 'Gruplama yok'], ['kurye', 'Kuryeye göre'], ['restoran', 'Restorana göre']];
    var TIP = [['all', 'Tümü'], ['kredi', 'Sisteme ödeme'], ['anlik', 'Kuryeye ödeme']];
    var HAKEDIS = [['all', 'Tümü'], ['odenen', 'Ödendi'], ['odenecek', 'Ödenecek']];
    var DURUM = [
      ['all', 'Tümü'], ['havuz', 'Havuzda'], ['kabul', 'Kabul Edildi'], ['yolda', 'Yolda'],
      ['teslim', 'Teslim Edildi'], ['iptal', 'İptal'], ['aktarim', 'Aktarıldı']
    ];
    var DURUM_ET = { havuz: 'Havuzda', kabul: 'Kabul Edildi', yolda: 'Yolda', teslim: 'Teslim Edildi', iptal: 'İptal', aktarim: 'Aktarıldı' };
    var TARAF = [
      ['all', 'Tümü', 'Tüm ödeme yönleri'],
      ['restoran_borc', 'Restoran → Kurye', 'Restoran kuryeye elden ödeyecek (ödenmemiş paketler)'],
      ['restoran_sistem', 'Restoran → Sistem', 'Restoran sisteme ödedi (kredili paketler, bakiyeden düşer)'],
      ['sistem_kurye', 'Sistem → Kurye', 'Sistem kuryeye hakediş ödeyecek (kredi hakedişi)']
    ];

    function tabs() {
      return '<div class="rap-tabs">' +
        [['dashboard', 'Dashboard'], ['analiz', 'Analiz']].map(function (t) {
          return '<button data-rap-tab="' + t[0] + '" class="' + (tab === t[0] ? 'on' : '') + '">' + t[1] + '</button>';
        }).join('') + '</div>';
    }
    function baglaTabs() {
      Array.prototype.forEach.call(document.querySelectorAll('[data-rap-tab]'), function (b) {
        b.onclick = function () { S.raporTab = b.getAttribute('data-rap-tab'); viewRapor(); };
      });
      var fb = $('rap-filtre-btn');
      if (fb) fb.onclick = function () { S.raporF.acik = true; viewRapor(); };
    }
    function ustBar(analizMi) {
      return '<div class="rap-ust">' + tabs() +
        (analizMi ? '<span class="sp" style="flex:1"></span>' +
          '<input class="rap-q" id="rap-q" type="search" placeholder="Ara: paket no, restoran, kurye…" autocomplete="off" value="' + esc(F.q || '') + '">' +
          '<button class="p-btn rap-filtre-btn' + (F.acik ? ' on' : '') + '" id="rap-filtre-btn">' +
            'Filtre ▾</button>' +
          '<button class="p-btn" id="rap-link" title="Bu raporun filtrelenmiş bağlantısını kopyala">🔗 Linki kopyala</button>' +
          '<button class="p-btn" id="rap-csv">⇩ CSV indir</button>' : '') +
        '</div>';
    }
    function kart(l, v) { return '<div class="rap-kart"><div class="lbl">' + l + '</div><div class="val">' + v + '</div></div>'; }
    function tarihKisa(ts) {
      var d = new Date(Number(ts) * 1000), p2 = function (n) { return String(n).padStart(2, '0'); };
      return p2(d.getDate()) + '.' + p2(d.getMonth() + 1) + '.' + d.getFullYear();
    }
    function durumRozet(d) {
      var m = {
        havuz: ['', 'Havuzda'], kabul: ['b', 'Kabul Edildi'], yolda: ['b', 'Yolda'],
        teslim: ['g', 'Teslim Edildi'], iptal: ['r', 'İptal'], aktarim: ['', 'Aktarıldı'],
      };
      var x = m[d] || ['', d || '—'];
      return '<span class="p-badge ' + x[0] + '">' + x[1] + '</span>';
    }
    function tarihSaat(ts) {
      if (!ts) return '<span class="muted">—</span>';
      var d = new Date(Number(ts) * 1000), p2 = function (n) { return String(n).padStart(2, '0'); };
      return tarihKisa(ts) + ' <span class="muted">' + p2(d.getHours()) + ':' + p2(d.getMinutes()) + '</span>';
    }
    function bolge(list) {
      if (!list.length) return '<div class="empty">Bu aralıkta teslim edilmiş paket yok</div>';
      var max = list.reduce(function (m, x) { return Math.max(m, x.adet || 0); }, 1);
      return '<div class="bgraph">' + list.slice(0, 12).map(function (x, i) {
        var yuzde = Math.round(((x.adet || 0) / max) * 100);
        return '<div class="brow2"><span class="bname">' + (i + 1) + '. ' + esc(x.bolge) + '</span>' +
          '<span class="bbar"><i class="' + (i === 0 ? 'top' : '') + '" style="width:' + yuzde + '%"></i></span>' +
          '<span class="bval">' + (x.adet || 0) + ' · ' + money(x.tl || 0) + '</span></div>';
      }).join('') + '</div>';
    }

    /* -------- Dashboard: 3 sütun (bölge dağılımı · aktif kuryeler · aktif restoranlar) -------- */
    if (tab === 'dashboard') {
      if (!S.rapBolge) S.rapBolge = 'bugun';
      Promise.all([API.yonetim('rapor', { range: 'today' }), API.yonetim('rapor', { range: 'all' })])
        .then(function (r) {
          if (jeton !== S.rapJeton) return;
          var d = r[0], tum = r[1];
          var o = d.ozet || {}, g = d.genel || {}, od = d.odeme || {};
          var bugunBos = !(o.paket || 0) && !(o.teslim || 0);
          var sonT = od.son_teslim ? tarihKisa(od.son_teslim) : '—';

          function bolgeListe(list, etiket) {
            if (!list || !list.length) return '<div class="empty">' + etiket + ' için kayıt yok</div>';
            var max = list.reduce(function (m, x) { return Math.max(m, x.adet || 0); }, 1);
            var topAdet = list.reduce(function (a, x) { return a + (x.adet || 0); }, 0);
            return '<div class="bgraph">' + list.slice(0, 10).map(function (x, i) {
              var yuzde = Math.max(4, Math.round(((x.adet || 0) / max) * 100));
              return '<div class="brow2"><span class="bname">' + (i + 1) + '. ' + esc(x.bolge) + '</span>' +
                '<span class="bbar"><i class="' + (i === 0 ? 'top' : '') + '" style="width:' + yuzde + '%"></i></span>' +
                '<span class="bval">' + (x.adet || 0) + ' · ' + money(x.tl || 0) + '</span></div>';
            }).join('') + '</div>' +
            '<div class="dash-dip">' + etiket + ': <b>' + topAdet + '</b> paket · ' +
              (list.length > 10 ? 'ilk 10 bölge' : list.length + ' bölge') + '</div>';
          }

          function kuryeKart(k) {
            var durum = k.busy ? 'Molada' : (k.online ? (k.aktif > 0 ? 'Sahada' : 'Restoranda') : 'Offline');
            var renk = k.busy ? 'b' : (k.online ? (k.aktif > 0 ? 'g' : 'b') : '');
            return '<div class="dk-satir dk-tek">' +
              '<div class="dk-av">' + esc((k.name || '?').charAt(0).toUpperCase()) + '</div>' +
              '<b class="dk-ad">' + esc(k.name) + '</b>' +
              '<span class="dk-paket">Bugün <b>' + k.teslim + '</b> paket</span>' +
              '<span class="p-badge ' + renk + '">' + durum + '</span></div>';
          }

          function restKart(x) {
            var yogun = (x.paket || 0) >= 8;
            return '<div class="dk-satir dk-tek">' +
              '<b class="dk-ad">' + esc(x.name) + '</b>' +
              '<span class="dk-paket">Bugün <b>' + (x.paket || 0) + '</b> paket</span>' +
              '<span class="p-badge ' + (yogun ? 'r' : 'g') + '">' + (yogun ? 'Yoğun' : 'Açık') + '</span></div>';
          }

          var aktifKurye = (d.kurye_list || []).filter(function (k) { return k.online; });
          var bugunPaket = (d.kurye_list || []).reduce(function (a, k) { return a + k.teslim; }, 0);
          var bugunRestPaket = (d.restoran_list || []).reduce(function (a, x) { return a + x.paket; }, 0);
          var bolgeKaynak = S.rapBolge === 'tum' ? (tum.bolgeler || []) : (d.bolgeler || []);
          S.raporF.acik = false;
          var _dw = document.getElementById('rap-drawer-wrap'); if (_dw) _dw.remove();
          var _gs = document.getElementById('adm-search'); if (_gs) _gs.style.display = '';

          panel(ustBar(false) +
            '<div class="rap-vurgu">Bugün · Önizleme' +
              (bugunBos ? ' <span class="rap-uyari">— bugün hareket yok · son teslim: ' + sonT + '</span>' : '') + '</div>' +
            '<div class="rap-kartlar">' +
              kart('Restoran', g.active_restaurants || 0) + kart('Kurye', g.working_couriers || 0) +
              kart('Paket', o.paket || 0) + kart('Teslim', o.teslim || 0) + kart('İptal', o.iptal || 0) +
              kart('Km', o.km || 0) + kart('Hakediş', money(o.hakedis_tl || 0)) +
              kart('Ödenen', money(od.odenen_tl || 0)) + kart('Ödenmeyen', money(od.odenmeyen_tl || 0)) +
            '</div>' +
            '<div class="rap-dipnot">Ödenen / Ödenmeyen kartları <b>tüm zamanlar</b> (Ödemeler sayfasıyla aynı kaynak · ' +
              (od.odenmeyen_adet || 0) + ' paket bekliyor) · diğer kartlar bugüne aittir.</div>' +

            '<div class="dash3">' +
              '<section class="dash-kart"><header><h3>BÖLGE DAĞILIMI</h3>' +
                '<div class="rap-chips dash-sec"><button class="rap-chip' + (S.rapBolge === 'bugun' ? ' on' : '') + '" data-bolge="bugun">Bugün</button>' +
                '<button class="rap-chip' + (S.rapBolge === 'tum' ? ' on' : '') + '" data-bolge="tum">Tüm Zamanlar</button></div>' +
              '</header><div class="dash-govde">' + bolgeListe(bolgeKaynak, S.rapBolge === 'tum' ? 'Tüm zamanlar' : 'Bugün') + '</div></section>' +

              '<section class="dash-kart"><header><h3><i class="dash-dot"></i> KURYELER <span class="muted">(Aktif)</span></h3>' +
                '<span class="p-badge g">' + aktifKurye.length + ' aktif</span></header>' +
                '<div class="dash-liste">' + ((d.kurye_list || []).length ? (d.kurye_list || []).map(kuryeKart).join('') : '<div class="empty">Kurye yok</div>') + '</div>' +
                '<div class="dash-dip">Aktif ' + aktifKurye.length + ' kurye' +
                  (aktifKurye.length > (d.kurye_list || []).length ? ' (ilk ' + (d.kurye_list || []).length + ')' : '') +
                  ' · Bugün ' + bugunPaket + ' paket</div></section>' +

              '<section class="dash-kart"><header><h3><i class="dash-dot"></i> RESTORANLAR <span class="muted">(Aktif)</span></h3>' +
                '<span class="p-badge g">' + (g.active_restaurants || 0) + ' aktif</span></header>' +
                '<div class="dash-liste">' + ((d.restoran_list || []).length ? (d.restoran_list || []).map(restKart).join('') : '<div class="empty">Restoran yok</div>') + '</div>' +
                '<div class="dash-dip">Aktif ' + (g.active_restaurants || 0) + ' restoran' +
                  ((g.active_restaurants || 0) > (d.restoran_list || []).length ? ' (ilk ' + (d.restoran_list || []).length + ')' : '') +
                  ' · Bugün ' + bugunRestPaket + ' paket</div></section>' +
            '</div>');
          baglaTabs();
          Array.prototype.forEach.call(document.querySelectorAll('[data-bolge]'), function (b) {
            b.onclick = function () { S.rapBolge = b.getAttribute('data-bolge'); viewRapor(); };
          });
        }).catch(showError);
      return;
    }

    /* -------- Analiz: tek Filtre düğmesi + 4 kart + özet + paket listesi -------- */
    function chip(alan, deger, etiket, ipucu) {
      var secili = alan === 'aralik' ? (F.aralik === deger && !F.from && !F.to) : F[alan] === deger;
      if (alan === 'taraf' && (F.taraf || 'all') === 'kurye_alacak' && deger === 'sistem_kurye') secili = true;
      return '<button class="rap-chip' + (secili ? ' on' : '') + '" data-rap-f="' + alan + '" data-rap-v="' + deger + '"' +
        (ipucu ? ' title="' + esc(ipucu) + '"' : '') + '>' + etiket + '</button>';
    }
    var secimVar = (F.aralik !== 'tum') || F.from || F.to || F.odeme !== 'all' || F.grupla !== 'yok' || (F.taraf || 'all') !== 'all' || (F.durum || 'all') !== 'all' || (F.hakedis || 'all') !== 'all' || (F.tip || 'all') !== 'all';
    function seciliEtiketler() {
      var list = [];
      if (F.from || F.to) list.push(['tarih', 'Tarih: ' + (F.from || '…') + ' → ' + (F.to || '…')]);
      else if (F.aralik !== 'tum') {
        var ad = { bugun: 'Bugün', hafta: 'Bu hafta', ay: 'Bu ay' }[F.aralik] || F.aralik;
        list.push(['aralik', 'Tarih: ' + ad]);
      }
      if ((F.tip || 'all') !== 'all') list.push(['tip', 'Tip: ' + ({ kredi: 'Sisteme ödeme', anlik: 'Kuryeye ödeme' }[F.tip] || F.tip)]);
      if ((F.odeme || 'all') !== 'all') list.push(['odeme', 'Ödeme: ' + ({ odenen: 'Yapıldı', odenmeyen: 'Yapılmadı' }[F.odeme] || F.odeme)]);
      if ((F.taraf || 'all') !== 'all') list.push(['taraf', 'Yön: ' + ({ restoran_borc: 'Restoran → Kurye', restoran_sistem: 'Restoran → Sistem', sistem_kurye: 'Sistem → Kurye', kurye_alacak: 'Sistem → Kurye' }[F.taraf] || F.taraf)]);
      if ((F.hakedis || 'all') !== 'all') list.push(['hakedis', 'Hakediş: ' + ({ odenen: 'Ödendi', odenecek: 'Ödenecek' }[F.hakedis] || F.hakedis)]);
      if ((F.durum || 'all') !== 'all') list.push(['durum', 'Durum: ' + (DURUM_ET[F.durum] || F.durum)]);
      if ((F.grupla || 'yok') !== 'yok') list.push(['grupla', 'Grupla: ' + ({ kurye: 'Kuryeye göre', restoran: 'Restorana göre' }[F.grupla] || F.grupla)]);
      if ((F.q || '').trim()) list.push(['q', 'Arama: ' + F.q]);
      if (!list.length) return '<div class="rap-secili rap-secili-bos">Seçili filtre yok</div>';
      return '<div class="rap-secili">' + list.map(function (x) {
        return '<span class="rap-etiket">' + esc(x[1]) +
          '<button data-rap-sil="' + x[0] + '" aria-label="Kaldır">×</button></span>';
      }).join('') + '</div>';
    }

    function filtreIcerik() {
      return '<div class="rap-drawer-govde">' + seciliEtiketler() +
        '<div class="rap-dgrp"><span class="rap-f-lb">TARİH</span>' +
          '<div class="rap-chips">' + ARALIK.map(function (x) { return chip('aralik', x[0], x[1]); }).join('') + '</div>' +
          '<div class="rap-dates"><input class="rap-d" type="date" id="rap-from" value="' + esc(F.from) + '">' +
          '<input class="rap-d" type="date" id="rap-to" value="' + esc(F.to) + '"></div></div>' +
        '<div class="rap-dgrp"><span class="rap-f-lb">ÖDEME TİPİ</span>' +
          '<div class="rap-chips">' + TIP.map(function (x) { return chip('tip', x[0], x[1]); }).join('') + '</div></div>' +
        '<div class="rap-dgrp"><span class="rap-f-lb">ÖDEME DURUMU</span>' +
          '<div class="rap-chips">' + ODEME.map(function (x) { return chip('odeme', x[0], x[1]); }).join('') + '</div></div>' +
        '<div class="rap-dgrp"><span class="rap-f-lb">ÖDEME YÖNÜ</span>' +
          '<div class="rap-chips">' + TARAF.map(function (x) { return chip('taraf', x[0], x[1], x[2]); }).join('') + '</div></div>' +
        '<div class="rap-dgrp"><span class="rap-f-lb">KURYE HAKEDİŞİ</span>' +
          '<div class="rap-chips">' + HAKEDIS.map(function (x) { return chip('hakedis', x[0], x[1]); }).join('') + '</div></div>' +
        '<div class="rap-dgrp"><span class="rap-f-lb">PAKET DURUMU</span>' +
          '<div class="rap-chips">' + DURUM.map(function (x) { return chip('durum', x[0], x[1]); }).join('') + '</div></div>' +
        '<div class="rap-dgrp"><span class="rap-f-lb">GRUPLA</span>' +
          '<div class="rap-chips">' + GRUP.map(function (x) { return chip('grupla', x[0], x[1]); }).join('') + '</div></div>' +
      '</div>';
    }

    /** Filtre panelini body'ye ekler (panel yeniden çizilse de açık kalır). */
    function filtrePanelSenkron() {
      var mevcut = document.getElementById('rap-drawer-wrap');
      if (!F.acik) { if (mevcut) mevcut.remove(); return; }
      var wrap = mevcut;
      if (!wrap) {
        wrap = document.createElement('div');
        wrap.id = 'rap-drawer-wrap';
        document.body.appendChild(wrap);
      }
      wrap.innerHTML = '<div class="rap-drawer-bg"></div>' +
        '<aside class="rap-drawer"><div class="rap-drawer-hd"><b>Filtreler</b>' +
          '<button class="rap-x" id="rap-drawer-x" aria-label="Kapat">×</button></div>' +
        filtreIcerik() +
        '<div class="rap-drawer-ft"><button class="rap-btn" id="rap-temizle"' + (secimVar ? '' : ' disabled') + '>Temizle</button>' +
        '<button class="rap-btn pri" id="rap-drawer-kapat">Kapat</button></div></aside>';

      wrap.querySelector('.rap-drawer-bg').onclick = function () { S.raporF.acik = false; viewRapor(); };
      wrap.querySelector('#rap-drawer-x').onclick = function () { S.raporF.acik = false; viewRapor(); };
      wrap.querySelector('#rap-drawer-kapat').onclick = function () { S.raporF.acik = false; viewRapor(); };
      Array.prototype.forEach.call(wrap.querySelectorAll('[data-rap-sil]'), function (b) {
        b.onclick = function () {
          var alan = b.getAttribute('data-rap-sil');
          if (alan === 'tarih' || alan === 'aralik') { S.raporF.aralik = 'tum'; S.raporF.from = ''; S.raporF.to = ''; }
          else if (alan === 'q') S.raporF.q = '';
          else S.raporF[alan] = (alan === 'grupla') ? 'yok' : 'all';
          S.raporF.acik = true;
          viewRapor();
        };
      });
      Array.prototype.forEach.call(wrap.querySelectorAll('[data-rap-f]'), function (b) {
        b.onclick = function () {
          var alan = b.getAttribute('data-rap-f'), deger = b.getAttribute('data-rap-v');
          F[alan] = deger;
          if (alan === 'aralik') { F.from = ''; F.to = ''; }
          S.raporF.acik = true;
          viewRapor();
        };
      });
      var rf = wrap.querySelector('#rap-from'), rt = wrap.querySelector('#rap-to');
      if (rf) rf.onchange = function () { F.from = rf.value; S.raporF.acik = true; viewRapor(); };
      if (rt) rt.onchange = function () { F.to = rt.value; S.raporF.acik = true; viewRapor(); };
      var tem = wrap.querySelector('#rap-temizle');
      if (tem) tem.onclick = function () {
        S.raporF = { aralik: 'tum', from: '', to: '', odeme: 'all', taraf: 'all', tip: 'all', durum: 'all', hakedis: 'all', grupla: 'yok', acik: true };
        viewRapor();
      };
    }

    var ARALIK_API = { bugun: 'today', hafta: 'week', ay: 'month', tum: 'all' };
    var aralikParam = (F.from || F.to) ? 'custom' : (ARALIK_API[F.aralik] || 'all');
    var q = '?range=' + encodeURIComponent(aralikParam) +
      (F.from ? '&from=' + encodeURIComponent(F.from) : '') +
      (F.to ? '&to=' + encodeURIComponent(F.to) : '') +
      '&odeme=' + encodeURIComponent(F.odeme || 'all') +
      '&taraf=' + encodeURIComponent(F.taraf || 'all') +
      '&durum=' + encodeURIComponent(F.durum || 'all') +
      '&tip=' + encodeURIComponent(F.tip || 'all');
    API.get('/api/yonetim/paket-rapor' + q).then(function (d) {
      if (jeton !== S.rapJeton) return;
      var qq = (F.q || '').toLocaleLowerCase('tr');
      var list = (d.paketler || []).filter(function (x) {
        if (qq) {
          var m = ('#' + (x.no || '') + ' ' + (x.restoran || '') + ' ' + (x.kurye || '')).toLocaleLowerCase('tr');
          if (m.indexOf(qq) < 0) return false;
        }
        if ((F.hakedis || 'all') === 'odenen') return x.kurye_odendi === true;
        if ((F.hakedis || 'all') === 'odenecek') return x.kurye_odendi === false;
        return true;
      });
      // Kartlar ve özet, tabloda görünen filtrelenmiş satırlardan hesaplanır (dinamik).
      var durumSay = {};
      list.forEach(function (x) { durumSay[x.durum] = (durumSay[x.durum] || 0) + 1; });
      var o = {
        durum: durumSay,
        paket: list.length,
        km: Math.round(list.reduce(function (a, x) { return a + (x.km || 0); }, 0) * 10) / 10,
        hakedis: list.reduce(function (a, x) { return a + (x.hakedis || 0); }, 0),
        odenmeyen: list.filter(function (x) { return !x.odendi; }).reduce(function (a, x) { return a + (x.hakedis || 0); }, 0),
        odendi_adet: list.filter(function (x) { return x.odendi; }).length,
        odenmedi_adet: list.filter(function (x) { return !x.odendi; }).length,
      };
      var satir = function (x) {
        return '<tr class="rap-satir" data-paket="' + x.id + '" title="Sipariş kartını aç">' +
          '<td>' + tarihSaat(x.tarih) + '</td>' +
          '<td class="num">#' + (x.no || '—') + '</td>' +
          '<td><b>' + esc(x.restoran) + '</b></td>' +
          '<td>' + esc(x.kurye) + '</td><td class="num">' + x.km + ' km</td>' +
          '<td class="num">' + money(x.hakedis) + '</td>' +
          '<td>' + (x.mod === 'kredi' ? '<span class="p-badge b">Sisteme ödeme</span>' : '<span class="p-badge">Kuryeye ödeme</span>') + '</td>' +
          '<td class="num">' + (x.bakiye == null ? '<span class="muted">—</span>' : money(x.bakiye)) + '</td>' +
          '<td>' + (x.restoran_odendi
            ? '<span class="p-badge g">' + (x.mod === 'kredi' ? 'Tahsil edildi' : 'Ödendi') + '</span>'
            : '<span class="p-badge r">Ödenmedi</span>') + '</td>' +
          '<td>' + (x.kurye_odendi == null
            ? '<span class="muted">—</span>'
            : (x.kurye_odendi ? '<span class="p-badge g">Ödendi</span>' : '<span class="p-badge r">Ödenecek</span>')) + '</td>' +
          '<td>' + durumRozet(x.durum) + '</td></tr>';
      };
      var govde = '';
      if (F.grupla === 'yok') {
        govde = list.map(satir).join('');
      } else {
        var anahtar = F.grupla === 'kurye' ? 'kurye' : 'restoran';
        var kova = {}, sira = [];
        list.forEach(function (x) {
          var k = x[anahtar] || '—';
          if (!kova[k]) { kova[k] = []; sira.push(k); }
          kova[k].push(x);
        });
        sira.forEach(function (k) {
          var g = kova[k];
          var km = Math.round(g.reduce(function (a, x) { return a + x.km; }, 0) * 10) / 10;
          var fee = g.reduce(function (a, x) { return a + x.hakedis; }, 0);
          var odm = g.filter(function (x) { return !x.odendi; }).reduce(function (a, x) { return a + x.hakedis; }, 0);
          govde += '<tr class="rap-grp"><td colspan="11"><b>' + esc(k) + '</b> · ' + g.length + ' paket · ' + km + ' km · ' +
            money(fee) + ' hakediş' + (odm ? ' · ödenmeyen ' + money(odm) : '') + '</td></tr>' + g.map(satir).join('');
        });
      }

      panel(ustBar(true) +
        '<div class="rap-kartlar rap-kartlar4">' +
          kart('TOPLAM PAKET', o.paket || 0) + kart('TOPLAM KM', o.km || 0) +
          kart('TOPLAM HAKEDİŞ', money(o.hakedis || 0)) + kart('ÖDENMEYEN TUTAR', money(o.odenmeyen || 0)) +
        '</div>' +
        '<div class="rap-ozet"><b>FİLTRELENEN VERİLER ÖZETİ' +
          (F.taraf === 'restoran_borc' ? ' · R → KURYE (elden ödeme bekleyen paketler)'
            : F.taraf === 'restoran_sistem' ? ' · R → SİSTEM (kredili paketler)'
            : (F.taraf === 'sistem_kurye' || F.taraf === 'kurye_alacak') ? ' · S → KURYE (sistemden alacak: kredi hakedişi ödenmemiş)' : '') +
          '</b><div>' +
          (o.paket || 0) + ' paket · ' + (o.km || 0) + ' km · ' + money(o.hakedis || 0) + ' hakediş · ' +
          money(o.odenmeyen || 0) + ' ödenmeyen · ' + (o.odendi_adet || 0) + ' yapıldı / ' +
          (o.odenmedi_adet || 0) + ' yapılmadı' +
          '<div style="margin-top:4px">Durum: ' + Object.keys(o.durum || {}).map(function (k) {
            return (DURUM_ET[k] || k) + ' ' + o.durum[k];
          }).join(' · ') + '</div></div>' +
        '<div class="sh-title"><h3>PAKET LİSTESİ</h3></div>' +
        tbl(['<th>Tarih / Saat</th>', '<th class="num">Talep no</th>', '<th>Restoran</th>', '<th>Kurye adı</th>',
          '<th class="num">Km</th>', '<th class="num">Hakediş</th>', '<th>Ödeme tipi</th>',
          '<th class="num">Kredi bakiyesi</th>', '<th>Restoran ödemesi</th>', '<th>Kurye hakedişi</th>', '<th>Durum</th>']) +
        (govde || tblEmpty(11, 'Bu filtrede kayıt yok')) + '</tbody></table></div>');

      baglaTabs();
      var gs = document.getElementById('adm-search');
      if (gs) gs.style.display = 'none';
      var rq = $('rap-q');
      if (rq) {
        var zz = null;
        rq.oninput = function () {
          clearTimeout(zz);
          zz = setTimeout(function () { S.raporF.q = rq.value; viewRapor(); }, 220);
        };
      }
      filtrePanelSenkron();
      Array.prototype.forEach.call(document.querySelectorAll('.rap-satir[data-paket]'), function (row) {
        row.onclick = function () {
          API.yonetim('siparis', { id: row.getAttribute('data-paket') }).then(function (r) {
            if (r && r.item) siparisSheet(r.item);
            else UI.toast('Sipariş bulunamadı', 'error');
          }).catch(function (e) { UI.toast(e.message || 'Sipariş açılamadı', 'error'); });
        };
      });
      Array.prototype.forEach.call(document.querySelectorAll('[data-rap-f]'), function (b) {
        b.onclick = function () {
          var alan = b.getAttribute('data-rap-f'), deger = b.getAttribute('data-rap-v');
          F[alan] = deger;
          if (alan === 'aralik') { F.from = ''; F.to = ''; }
          viewRapor();
        };
      });
      var lk = $('rap-link');
      if (lk) lk.onclick = function () {
        var url = location.origin + location.pathname + (location.hash || '');
        var kopyala = function (t) {
          if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(t);
          var ta = document.createElement('textarea');
          ta.value = t; document.body.appendChild(ta); ta.select();
          try { document.execCommand('copy'); } finally { ta.remove(); }
          return Promise.resolve();
        };
        kopyala(url).then(function () { UI.toast('Bağlantı kopyalandı', 'success'); })
          .catch(function () { UI.toast(url, 'error'); });
      };
      $('rap-csv').onclick = function () {
        csvIndir('paket-rapor.csv', [['Tarih', 'Saat', 'Talep no', 'Restoran', 'Kurye', 'Km', 'Hakediş (TL)', 'Ödeme tipi', 'Kredi bakiyesi', 'Restoran ödemesi', 'Kurye hakedişi', 'Durum']]
          .concat(list.map(function (x) {
            var d = new Date(Number(x.tarih) * 1000), p2 = function (n) { return String(n).padStart(2, '0'); };
            return [tarihKisa(x.tarih), p2(d.getHours()) + ':' + p2(d.getMinutes()), x.no || '', x.restoran, x.kurye, x.km,
              x.hakedis, x.mod === 'kredi' ? 'Sisteme ödeme' : 'Kuryeye ödeme', x.bakiye == null ? '' : x.bakiye,
              x.restoran_odendi ? 'Ödendi' : 'Ödenmedi',
              x.kurye_odendi == null ? '' : (x.kurye_odendi ? 'Ödendi' : 'Ödenecek'),
              DURUM_ET[x.durum] || x.durum || ''];
          })));
      };
    }).catch(showError);
  }

  function viewIptaller() {
    head('İptal Siparişler', 'Tümü / Bugün');
    API.yonetim('iptaller').then(function (d) {
      var rows = (d.items || []).map(function (p) {
        return '<tr><td>#' + p.req_no + '-' + p.seq + '</td><td>' + esc(p.restaurant) + '</td>' +
          '<td>' + esc(p.cancel_reason || '—') + '</td><td class="num">' + (p.fee_kurus ? money(p.fee_kurus) : '—') + '</td>' +
          '<td>' + dt(p.cancelled_at) + '</td></tr>';
      }).join('');
      panel('<table class="tbl"><thead><tr><th>Sipariş</th><th>Restoran</th><th>Gerekçe</th><th class="num">Ücret</th><th>Tarih</th></tr></thead>' +
        '<tbody>' + (rows || '<tr><td colspan="5">Kayıt yok</td></tr>') + '</tbody></table>');
    });
  }

  /* ---------------- Kredi / Cari (ön ödemeli sistem) ---------------- */
  function viewCari() {
    panel('<div class="empty">Yükleniyor…</div>');
    Promise.all([API.get('/api/yonetim/kurye-alacaklar'), API.get('/api/yonetim/restoran-tahsilat')])
      .then(function (r) {
        var ka = r[0] || {}, rt = r[1] || {};
        var kuryeler = ka.kuryeler || [], restoranlar = rt.restoranlar || [];

        var kuryeSatir = kuryeler.map(function (k) {
          return '<tr data-kurye="' + k.id + '">' +
            '<td><b>' + esc(k.name) + '</b><div class="mini">' + (k.online ? '● çevrimiçi' : '○ çevrimdışı') + '</div></td>' +
            '<td class="num">' + money(k.restoran) + '<div class="mini">' + (k.restoran_adet || 0) + ' paket</div></td>' +
            '<td class="num"><b>' + money(k.sistem) + '</b></td>' +
            '<td class="num">' + money(k.toplam) + '</td>' +
            '<td><button class="btn-s" data-ode="' + k.id + '" data-sistem="' + k.sistem + '">Öde</button></td>' +
          '</tr>';
        }).join('');

        var restSatir = restoranlar.map(function (x) {
          return '<tr data-rest="' + x.id + '">' +
            '<td><b>' + esc(x.name) + '</b><div class="mini">' + (x.mod === 'kredi' ? 'Ön ödemeli' : 'Anlık ödeme') + '</div></td>' +
            '<td class="num">' + (x.mod === 'kredi' ? money(x.bakiye) + '<div class="mini">limit ' + money(x.limit) + '</div>' : money(x.bekleyen) + '<div class="mini">' + (x.bekleyen_adet || 0) + ' paket</div>') + '</td>' +
            '<td><button class="btn-s" data-kredi="' + x.id + '">' + (x.mod === 'kredi' ? 'Kredi yükle' : 'Tahsilat gir') + '</button>' +
              ' <button class="btn-s" data-ekstre="' + x.id + '">Ekstre</button></td>' +
          '</tr>';
        }).join('');

        panel('<div class="p-hd"><h2>Kredi / Cari</h2>' +
            '<div class="mini">Kurye alacakları: restorandan (anlık) + sistemden (kredi) · Admin ödemesi yalnız <b>sistem</b> alacağından düşer.</div></div>' +
          '<section class="p-card"><h3>Kurye alacakları</h3>' +
            '<div class="mini">Sistem borcu toplamı: <b>' + money(ka.toplam_sistem || 0) + '</b> · Restoran alacağı toplamı: <b>' + money(ka.toplam_restoran || 0) + '</b></div>' +
            '<table class="p-tbl"><thead><tr><th>Kurye</th><th>Restorandan</th><th>Sistemden</th><th>Toplam</th><th></th></tr></thead>' +
            '<tbody>' + (kuryeSatir || '<tr><td colspan="5" class="empty">Alacak yok</td></tr>') + '</tbody></table></section>' +
          '<section class="p-card"><h3>Restoran carileri</h3>' +
            '<table class="p-tbl"><thead><tr><th>Restoran</th><th>Bakiye / Bekleyen</th><th></th></tr></thead>' +
            '<tbody>' + (restSatir || '<tr><td colspan="3" class="empty">Restoran yok</td></tr>') + '</tbody></table></section>');

        Array.prototype.forEach.call(document.querySelectorAll('[data-ode]'), function (b) {
          b.onclick = function () { kuryeOde(Number(b.getAttribute('data-ode')), Number(b.getAttribute('data-sistem') || 0)); };
        });
        Array.prototype.forEach.call(document.querySelectorAll('[data-kredi]'), function (b) {
          b.onclick = function () { krediYukle(Number(b.getAttribute('data-kredi'))); };
        });
        Array.prototype.forEach.call(document.querySelectorAll('[data-ekstre]'), function (b) {
          b.onclick = function () { cariEkstre(Number(b.getAttribute('data-ekstre'))); };
        });
      }).catch(function (e) {
        panel('<div class="empty">Yüklenemedi: ' + esc(e.message) + '</div>');
      });
  }

  function kuryeOde(id, sistem) {
    UI.openSheet('<h2>Kuryeye ödeme</h2>' +
      '<p class="note">Sistem alacağı: <b>' + money(sistem) + '</b> — bu tutardan fazlası ödenemez.' +
      '<br>Restorandan alacakları bu ödemeden <b>etkilenmez</b>. Ödeme <b>en eski paketten</b> başlayarak kapatılır.</p>' +
      '<div class="f"><label>Tutar (TL)</label><input id="ko-tutar" type="number" min="1" max="' + sistem + '" value="' + sistem + '"></div>' +
      '<div class="f"><label>Açıklama (opsiyonel)</label><input id="ko-not" placeholder="ör. haftalık ödeme"></div>' +
      '<div id="ko-onizleme" class="mini">Kapanacak paketler hesaplanıyor…</div>' +
      '<div class="acts"><button class="pri" id="ko-ok">Öde</button><button data-kapat>Vazgeç</button></div>');

    function onizle() {
      var t = Number(document.getElementById('ko-tutar').value || 0);
      var host = document.getElementById('ko-onizleme');
      if (!host) return;
      if (!t) { host.innerHTML = '<span class="muted">Tutar girin</span>'; return; }
      API.get('/api/yonetim/kurye-odeme-onizleme?kurye=' + id + '&tutar=' + t).then(function (r) {
        var liste = r.kapanan || [];
        if (!liste.length) { host.innerHTML = '<span class="muted">Kapanacak paket yok</span>'; return; }
        host.innerHTML = '<div style="margin:6px 0 4px"><b>Bu ödeme ' + liste.length + ' paketi kapatır</b>' +
          ' · kalan alacak: <b>' + money(r.kalan || 0) + '</b></div>' +
          liste.slice(0, 8).map(function (x) {
            return '<div class="mini">#' + x.no + ' · ' + esc(x.restoran || '') + ' · ' + money(x.tutar) +
              (x.durum === 'kismi' ? ' <span class="p-badge b">kısmi</span>' : '') + '</div>';
          }).join('') + (liste.length > 8 ? '<div class="mini muted">+ ' + (liste.length - 8) + ' paket…</div>' : '');
      }).catch(function () { host.innerHTML = '<span class="muted">Önizleme alınamadı</span>'; });
    }
    document.getElementById('ko-tutar').oninput = onizle;
    onizle();
    document.getElementById('ko-ok').onclick = function () {
      var tutar = Number(document.getElementById('ko-tutar').value || 0);
      var not = (document.getElementById('ko-not').value || '').trim();
      API.post('/api/yonetim/kurye-ode', { kurye: id, tutar: tutar, aciklama: not }).then(function (r) {
        UI.closeSheet(); UI.toast('Ödendi · kalan sistem alacağı: ' + money(r.kalan || 0)); refresh();
      }).catch(function (e) { UI.toast(e.message || 'Ödenemedi', 'error'); });
    };
  }

  function krediYukle(id) {
    API.get('/api/yonetim/cari?taraf=restoran&id=' + id).then(function (d) {
      var h = d.hesap || {}, bakiye = Number(d.bakiye || 0);
      var mod = String(h.odeme_bicimi || 'anlik');
      UI.openSheet('<h2>Kredi yükle · ' + esc(h.name || '') + '</h2>' +
        '<div class="mini" style="margin-bottom:8px">Çalışma tipi: <b>' + (mod === 'kredi' ? 'Bakiyeli' : 'Anlık') +
        '</b> · Mevcut bakiye: <b>' + money(bakiye) + '</b>' + (mod === 'kredi' && Number(h.kredi_limiti) ? ' · Limit: ' + money(h.kredi_limiti) : '') + '</div>' +
        '<p class="note">Girilen tutar restoran carisine <b>+kredi</b> olarak yazılır (tahsil edilen para).</p>' +
        '<div class="fld"><label>Tutar (TL)</label><input id="ky-tutar" type="number" min="1" placeholder="1000"></div>' +
        '<div class="fld"><label>Açıklama</label><input id="ky-not" placeholder="ör. nakit tahsilat"></div>' +
        '<div class="acts"><button class="pri" id="ky-ok">Kaydet</button><button data-kapat>Vazgeç</button></div>');
      document.getElementById('ky-ok').onclick = function () {
        var tutar = Number(document.getElementById('ky-tutar').value || 0);
        var not = (document.getElementById('ky-not').value || '').trim();
        API.post('/api/yonetim/kredi', { restoran: id, tutar: tutar, aciklama: not }).then(function (r) {
          UI.closeSheet(); UI.toast('Yüklendi · yeni bakiye: ' + money(r.bakiye || 0)); render();
        }).catch(function (e) { UI.toast(e.message || 'Kaydedilemedi', 'error'); });
      };
    }).catch(function (e) { UI.toast(e.message || 'Cari okunamadı', 'error'); });
    return;
    /* eski gövde (kullanılmıyor) */
    UI.openSheet('<h2>Kredi yükle / tahsilat</h2>' +
      '<p class="note">Girilen tutar restoran carisine <b>+kredi</b> olarak yazılır (tahsil edilen para).</p>' +
      '<div class="f"><label>Tutar (TL)</label><input id="ky-tutar" type="number" min="1" placeholder="1000"></div>' +
      '<div class="f"><label>Açıklama</label><input id="ky-not" placeholder="ör. nakit tahsilat"></div>' +
      '<div class="acts"><button class="pri" id="ky-ok">Kaydet</button><button data-kapat>Vazgeç</button></div>');
    document.getElementById('ky-ok').onclick = function () {
      var tutar = Number(document.getElementById('ky-tutar').value || 0);
      var not = (document.getElementById('ky-not').value || '').trim();
      API.post('/api/yonetim/kredi', { restoran: id, tutar: tutar, aciklama: not }).then(function (r) {
        UI.closeSheet(); UI.toast('Yüklendi · yeni bakiye: ' + money(r.bakiye || 0)); refresh();
      }).catch(function (e) { UI.toast(e.message || 'Kaydedilemedi', 'error'); });
    };
  }

  function cariEkstre(id) {
    API.get('/api/yonetim/cari?taraf=restoran&id=' + id).then(function (d) {
      var satir = (d.hareketler || []).map(function (h) {
        return '<tr><td>' + new Date(Number(h.at) * 1000).toLocaleString('tr-TR') + '</td>' +
          '<td>' + esc(h.tur) + (h.paket ? ' #' + h.paket : '') + '</td>' +
          '<td class="num">' + (h.tutar > 0 ? '+' : '') + money(h.tutar) + '</td></tr>';
      }).join('');
      UI.openSheet('<h2>Ekstre</h2><div class="mini">Bakiye: <b>' + money(d.bakiye) + '</b></div>' +
        '<div style="max-height:55vh;overflow:auto"><table class="p-tbl"><tbody>' +
        (satir || '<tr><td class="empty">Hareket yok</td></tr>') + '</tbody></table></div>' +
        '<div class="acts"><button data-kapat>Kapat</button></div>');
    }).catch(function (e) { UI.toast(e.message || 'Ekstre alınamadı', 'error'); });
  }

  function viewOdemeler() {
    head('Ödemeler', 'Tahsil edilmemiş siparişler');
    function load(refresh) {
      API.yonetim('odemeler').then(function (d) {
        var all = d.items || [], q = '', group = '';
        function draw() {
          var rows = all.filter(function (x) {
            if (!q) return true;
            return (x.restaurant || '').toLocaleLowerCase('tr').indexOf(q) >= 0 ||
              (x.courier_name || '').toLocaleLowerCase('tr').indexOf(q) >= 0;
          });
          var sum = rows.reduce(function (t, x) { return t + (x.courier_fee || 0); }, 0);
          function rowHtml(x) {
            return '<tr><td>' + dt(new Date(x.delivered_at * 1000).toISOString()) + '</td>' +
              '<td>' + esc(x.restaurant) + '</td><td>' + esc(x.courier_name || '—') + '</td>' +
              '<td class="num">' + money(x.courier_fee || 0) + '</td></tr>';
          }
          var table;
          if (!group) {
            table = '<table class="tbl"><thead><tr><th>Tarih</th><th>Restoran</th><th>Kurye</th><th class="num">Ödeme tutarı</th></tr></thead><tbody>' +
              (rows.map(rowHtml).join('') || '<tr><td colspan="4">Ödenmemiş sipariş yok</td></tr>') + '</tbody></table>';
          } else {
            var key = group === 'restaurant' ? 'restaurant' : 'courier_name';
            var g = {};
            rows.forEach(function (x) { var k = x[key] || '—'; (g[k] = g[k] || []).push(x); });
            table = Object.keys(g).sort().map(function (k) {
              var arr = g[k];
              var t = arr.reduce(function (s2, x) { return s2 + (x.courier_fee || 0); }, 0);
              return '<h3 style="font-size:14px;margin:14px 0 6px">' + esc(k) + ' · ' + arr.length + ' paket · ' + money(t) + '</h3>' +
                '<table class="tbl"><thead><tr><th>Tarih</th><th>Restoran</th><th>Kurye</th><th class="num">Ödeme tutarı</th></tr></thead><tbody>' +
                arr.map(rowHtml).join('') + '</tbody></table>';
            }).join('') || '<div class="empty">Ödenmemiş sipariş yok</div>';
          }
          panel('<div class="filters" style="margin-bottom:8px"><input id="oq" placeholder="Restoran veya kurye ara…">' +
            '<button class="sm ' + (group === 'restaurant' ? 'p' : '') + '" data-og2="restaurant">Restorana göre</button>' +
            '<button class="sm ' + (group === 'courier' ? 'p' : '') + '" data-og2="courier">Kuryeye göre</button>' +
            '<button class="p-btn" id="od-csv">CSV indir</button>' +
            '<button class="p" id="od-ref" style="padding:10px 16px">↻ Yenile</button></div>' +
            (rows.length ? '<div class="filters" style="margin-bottom:8px">' +
              '<button class="sm odok" id="od-hepsi">✔ Tümünü ödendi işaretle (' + rows.length + ')</button>' +
              '</div>' : '') +
            '<p class="note">Toplam tahsil edilmemiş: <b>' + money(sum) + '</b> · ' + rows.length + ' paket</p>' + table);
          var hepsiBtn = $('od-hepsi');
          if (hepsiBtn) hepsiBtn.onclick = function () {
            var sh = UI.openSheet('<h2>Tümünü ödendi işaretle</h2>' +
              '<p><b>' + rows.length + ' paket</b> · <b>' + money(sum) + '</b> ödendi olarak işaretlenecek.</p>' +
              '<p class="note">Yalnız bu listedeki (filtre uygulanmış) paketler etkilenir.</p>' +
              '<div class="acts" style="gap:8px;flex-wrap:nowrap">' +
                '<button class="g" id="oh-no" style="flex:1">Hayır</button>' +
                '<button class="p" id="oh-yes" style="flex:1">Evet, işaretle</button></div>');
            sh.querySelector('#oh-no').onclick = function () { UI.closeSheet(); };
            sh.querySelector('#oh-yes').onclick = function () {
              UI.closeSheet();
              API.yonetim('odemeToplu', { ids: rows.map(function (x) { return x.id; }), all: true })
                .then(function (r) {
                  UI.toast((r.count || 0) + ' paket ödendi işaretlendi', 'success');
                  load(true);
                }).catch(function (e) { UI.toast(e.message || 'İşaretlenemedi', 'error'); });
            };
          };
          $('oq').value = q;
          $('oq').oninput = function () { q = ($('oq').value || '').toLocaleLowerCase('tr'); draw(); };
          $('od-ref').onclick = function () { this.disabled = true; this.textContent = 'Yükleniyor…'; load(true); };
          var csvBtn = $('od-csv');
          if (csvBtn) csvBtn.onclick = function () {
            csvIndir('odemeler.csv', [['Tarih', 'Restoran', 'Kurye', 'Tutar (TL)']].concat(rows.map(function (x) {
              return [new Date(x.delivered_at * 1000).toISOString().slice(0, 16).replace('T', ' '),
                x.restaurant || '', x.courier_name || '', (x.courier_fee || 0)];
            })));
          };
          Array.prototype.forEach.call($('adm-body').querySelectorAll('[data-og2]'), function (b) {
            b.onclick = function () {
              var gk = b.getAttribute('data-og2');
              group = group === gk ? '' : gk;
              draw();
            };
          });
        }
        draw();
        if (refresh) UI.toast('Güncellendi', 'success');
      }).catch(showError);
    }
    load(false);
  }

  function viewMesaj() {
    head('Mesaj', 'Kurye ve restoranlara toplu bildirim');
    panel('<div class="fld"><label>Kime</label><select id="m-role"><option value="kurye">Kuryeler</option><option value="restoran">Restoranlar</option></select></div>' +
      '<div class="fld" id="m-aud-wrap"><label>Kurye filtresi</label><select id="m-aud">' +
      '<option value="all">Tümü</option><option value="online">Sadece online</option><option value="offline">Sadece offline</option></select></div>' +
      '<div class="fld"><label>Mesaj</label><textarea id="m-text" rows="5" style="width:100%" placeholder="Bildirim metni…"></textarea></div>' +
      '<button class="p" id="m-send">Gönder</button>' +
      '<p class="note">Mesaj hem Telegram sohbetine hem Mini App bildirimlerine (🔔) düşer.</p>' +
      '<button class="d" id="m-clear" style="margin-top:10px">Bildirimleri Temizle</button>' +
      '<h3 style="font-size:15px;margin:18px 0 6px">Gönderilen mesajlar</h3><div id="m-hist">Yükleniyor…</div>');
    $('m-role').onchange = function () {
      $('m-aud-wrap').style.display = $('m-role').value === 'kurye' ? '' : 'none';
    };
    function loadHistory() {
      API.yonetim('mesajlar').then(function (d) {
        var rows = (d.items || []).map(function (n) {
          return '<tr><td>#' + n.id + '</td><td>' + esc(n.text.slice(0, 60)) + (n.text.length > 60 ? '…' : '') + '</td>' +
            '<td>' + esc(n.role || '') + (n.audience && n.audience !== 'all' ? '/' + esc(n.audience) : '') + '</td>' +
            '<td class="num">' + (n.targets || 0) + '</td><td>' + dt(new Date(n.created_at * 1000).toISOString()) + '</td></tr>';
        }).join('');
        $('m-hist').innerHTML = '<table class="tbl"><thead><tr><th>#</th><th>Mesaj</th><th>Kime</th><th class="num">Kişi</th><th>Tarih</th></tr></thead>' +
          '<tbody>' + (rows || '<tr><td colspan="5">Henüz mesaj gönderilmedi</td></tr>') + '</tbody></table>';
      }).catch(function (e) { $('m-hist').textContent = 'Yüklenemedi'; });
    }
    loadHistory();
    $('m-clear').onclick = function () {
      UI.onay('Bildirimler', 'Tüm bildirimler silinsin mi?', 'Sil').then(function (evet) {
        if (!evet) return;
        API.yonetim('bildirimTemizle').then(function () { UI.toast('Bildirimler temizlendi', 'success'); })
          .catch(function (e) { UI.toast(e.message || 'Temizlenemedi', 'error'); });
      });
    };
    $('m-send').onclick = function () {
      var text = $('m-text').value.trim();
      if (text.length < 2) { UI.toast('Mesaj yazın', 'error'); return; }
      $('m-send').disabled = true;
      API.yonetim('mesaj', { role: $('m-role').value, audience: $('m-aud').value, text: text }).then(function (r) {
        UI.toast(r.count + ' kişiye gönderildi (Telegram: ' + (r.delivered || 0) + ')', 'success');
        $('m-text').value = '';
        loadHistory();
      }).catch(function (e) { UI.toast(e.message || 'Gönderilemedi', 'error'); })
        .then(function () { $('m-send').disabled = false; });
    };
  }

  function kullaniciEklePane(host, role) {
    var isRest = role === 'restoran';
    host.innerHTML =
      '<div class="fld"><label>' + (isRest ? 'Restoran adı' : 'Ad Soyad') + '</label>' +
        '<input id="ku-name" placeholder="' + (isRest ? 'Lezzet Döner' : 'Ahmet Yılmaz') + '"></div>' +
      (isRest ? '<div class="fld"><label>Yetkili adı soyadı</label><input id="ku-contact" placeholder="Ali Usta"></div>' : '') +
      '<div class="fld"><label>Telefon</label><input id="ku-phone" inputmode="tel" placeholder="0546 208 99 00"></div>' +
      '<div class="fld"><label>PIN (varsayılan 1234)</label><input id="ku-pin" inputmode="numeric" maxlength="4" value="1234"></div>' +
      (isRest ? '<div class="fld"><label>Çalışma tipi <b>(hesaplamayı belirler)</b></label>' +
        '<select id="ku-mod" style="height:40px;width:100%;background:#121416;border:1px solid var(--line2);border-radius:8px;color:var(--tx)">' +
          '<option value="kredi">Bakiyeli (ön ödemeli) — restoran admin’e, admin kuryeye öder</option>' +
          '<option value="anlik">Anlık ödeme — kurye ücretini restorandan alır</option>' +
        '</select></div>' +
        '<div class="fld" id="ku-lim-fld"><label>Kredi limiti (TL) — eksi bakiye sınırı</label>' +
          '<input id="ku-limit" type="number" value="0" placeholder="0 = eksiye izin yok · -500 = 500 TL eksiye kadar">' +
          '<p class="note" style="margin:2px 0 0">Bakiye bu sınırın altına düşünce yeni sipariş **bloklanır**.</p></div>' +
      '<div class="fld"><label>Restoran konumu (Google Maps linki veya 40.9901,29.0270)</label>' +
        '<input id="ku-loc" placeholder="https://maps.app.goo.gl/… veya 40.9901,29.0270"></div>' +
      '<p class="note" style="margin:-4px 0 8px">Linki Google Maps’te restoranı bulup <b>Paylaş → Bağlantıyı kopyala</b> ile alabilirsiniz. ' +
        'Konum girilirse kurye kartında “Haritada aç” çalışır.</p>' : '') +
      '<button class="p" id="ku-save">' + (isRest ? 'Restoranı Kaydet' : 'Kuryeyi Kaydet') + '</button>' +
      '<div id="ku-out" style="margin-top:14px"></div>' +
      '<p class="note">Hesap yönetici tarafından açılır. Kişiye giriş bağlantısını gönderin; ilk girişte PIN değiştirmesi istenir.</p>';

    var modSec = host.querySelector('#ku-mod');
    if (modSec) modSec.onchange = function () {
      var f = host.querySelector('#ku-lim-fld');
      if (f) f.style.display = modSec.value === 'kredi' ? '' : 'none';
    };
    host.querySelector('#ku-save').onclick = function () {
      var body = {
        role: role,
        name: host.querySelector('#ku-name').value.trim(),
        phone: host.querySelector('#ku-phone').value.trim(),
        pin: host.querySelector('#ku-pin').value.trim() || '1234',
        contact_name: isRest ? host.querySelector('#ku-contact').value.trim() : '',
      };
      if (isRest) {
        body.location = (host.querySelector('#ku-loc').value || '').trim();
        body.odeme_bicimi = (host.querySelector('#ku-mod') || {}).value || 'kredi';
        body.kredi_limiti = Number((host.querySelector('#ku-limit') || {}).value || 0);
      }
      var btn = host.querySelector('#ku-save');
      btn.disabled = true;
      API.yonetim('kullanici', body).then(function (d) {
        var link = d.login_url || '';
        var mesaj = d.mesaj || ((isRest ? 'Restoran' : 'Kurye') + ' giriş bilgileri\n' +
          'Telefon: ' + d.phone + '\nPIN: ' + d.pin + '\n\nUygulama: ' + link);
        host.querySelector('#ku-out').innerHTML =
          '<div class="card" style="padding:12px"><b>' + esc(d.name) + '</b>' +
          '<div style="font-size:12px;color:var(--t2);margin:4px 0 8px">ID: ' + d.id + ' · ' + esc(d.phone) + ' · PIN ' + esc(d.pin) + '</div>' +
          '<div class="fld"><label>Giriş bağlantısı</label><input id="ku-link" readonly value="' + esc(link) + '"></div>' +
          '<div class="fld"><label>Gönderilecek mesaj (önizleme)</label>' +
            '<textarea id="ku-prev" rows="14" readonly style="font-size:12px;line-height:1.45;white-space:pre">' +
              esc(mesaj) + '</textarea></div>' +
          '<div class="acts" style="gap:8px;flex-wrap:nowrap">' +
            '<button class="p" id="ku-msg" style="flex:2">Mesajı Kopyala</button>' +
            '<button class="sm" id="ku-copy" style="flex:1">Bağlantı</button></div>' +
          '<p class="note" style="margin-top:8px">WhatsApp/SMS ile gönderin. Kişi bağlantıya dokunup <b>Başlat</b>’a basmalı, ' +
            'sonra telefon + PIN ile giriş yapmalı.</p></div>';
        host.querySelector('#ku-copy').onclick = function () { kopyala(link); };
        host.querySelector('#ku-msg').onclick = function () { kopyala(mesaj); };
        host.querySelector('#ku-name').value = '';
        host.querySelector('#ku-phone').value = '';
        host.querySelector('#ku-pin').value = '1234';
        UI.toast((isRest ? 'Restoran' : 'Kurye') + ' eklendi', 'success');
      }).catch(function (e) {
        UI.toast(e.message || 'Kaydedilemedi', 'error');
      }).then(function () { btn.disabled = false; });
    };
  }

  function kopyala(text) {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text).then(function () { UI.toast('Kopyalandı', 'success'); })
        .catch(function () { UI.toast('Kopyalanamadı', 'error'); });
    } else {
      UI.toast('Kopyalanamadı', 'error');
    }
  }

  /* ---------- sayfa URL'leri (hash routing) ---------- */
  // URL adı → iç görünüm (S.tab)
  var ROTA_AD = {
    saha: 'saha', kuryeler: 'kuryeler', restoranlar: 'restoranlar', kuryedurum: 'kuryedurum',
    vardiyalar: 'vardiya', raporlar: 'rapor', odemeler: 'odemeler', cari: 'cari', mesaj: 'mesaj',
    profil: 'profil', ayarlar: 'ayarlar', bakim: 'bakim', bilgi: 'bilgi', havuz: 'havuz',
    bolgeler: 'bolgeler', sontalepler: 'sontalepler', iptaller: 'iptaller',
  };
  var ROTA_TERS = {};
  Object.keys(ROTA_AD).forEach(function (k) { ROTA_TERS[ROTA_AD[k]] = k; });
  var ROTA_DEF = { aralik: 'tum', odeme: 'all', taraf: 'all', tip: 'all', durum: 'all', hakedis: 'all', grupla: 'yok' };
  var sonRota = '';

  function aktifRota() {
    var v = (S.tab === 'anasayfa' || S.tab === 'ozet') ? 'saha' : (ROTA_TERS[S.tab] || 'saha');
    var par = [v];
    if (S.tab === 'rapor') par.push(S.raporTab === 'analiz' ? 'analiz' : 'dashboard');
    if (S.tab === 'kuryeler') par.push(S.kuryeTab || 'list');
    if (S.tab === 'restoranlar') par.push(S.restTab || 'list');
    return '#/' + par.join('/');
  }

  function hashYaz() {
    if (!S.session) return;
    var rota = aktifRota();
    var q = '';
    if (S.tab === 'rapor' && S.raporTab === 'analiz' && S.raporF) {
      var F = S.raporF, p2 = [];
      Object.keys(ROTA_DEF).forEach(function (k) {
        if (F[k] && F[k] !== ROTA_DEF[k]) p2.push(k + '=' + encodeURIComponent(F[k]));
      });
      ['from', 'to', 'q'].forEach(function (k) { if (F[k]) p2.push(k + '=' + encodeURIComponent(F[k])); });
      if (p2.length) q = '?' + p2.join('&');
    }
    var yeni = rota + q;
    if (rota !== sonRota) {
      sonRota = rota;
      try { location.hash = yeni; } catch (e) { /* yoksay */ }
    } else if (location.hash !== yeni) {
      try { history.replaceState(null, '', yeni); } catch (e) { /* yoksay */ }
    }
  }

  /** Hash'i duruma uygular; geçersizse false. */
  function hashUygula() {
    var h = String(location.hash || '').replace(/^#\/?/, '');
    if (!h) return false;
    var par = h.split('?');
    var yol = par[0].split('/').filter(Boolean);
    var sorgu = par[1] || '';
    var v = yol[0];
    if (!ROTA_AD[v]) return false;
    S.tab = ROTA_AD[v];
    if (S.tab === 'rapor') S.raporTab = (yol[1] === 'analiz') ? 'analiz' : 'dashboard';
    if (S.tab === 'kuryeler') S.kuryeTab = (yol[1] === 'analiz' || yol[1] === 'davet') ? yol[1] : 'list';
    if (S.tab === 'restoranlar') S.restTab = (yol[1] === 'analiz' || yol[1] === 'davet') ? yol[1] : 'list';
    if (sorgu && S.tab === 'rapor') {
      var F = { aralik: 'tum', from: '', to: '', odeme: 'all', taraf: 'all', tip: 'all', durum: 'all', hakedis: 'all', q: '', grupla: 'yok', acik: false };
      sorgu.split('&').forEach(function (x) {
        var i = x.indexOf('=');
        if (i > 0) F[decodeURIComponent(x.slice(0, i))] = decodeURIComponent(x.slice(i + 1));
      });
      S.raporF = F;
    }
    sonRota = '#/' + yol.join('/');
    return true;
  }

  function render() {
    renderTabs();
    nav();
    var view = (S.tab === 'saha' || S.tab === 'anasayfa') ? 'saha' : S.tab;
    ({
      saha: viewSaha, vardiya: viewVardiya, bakim: viewBakim, bilgi: viewBilgi, ozet: viewOzet, havuz: viewHavuz, kuryeler: viewKuryeler, restoranlar: viewRestoranlar,
      bolgeler: viewBolgeler, rapor: viewRapor, iptaller: viewIptaller, ayarlar: viewAyarlar, profil: viewProfil,
      sontalepler: viewSonTalepler, kuryedurum: viewKuryeDurum, mesaj: viewMesaj, odemeler: viewOdemeler, cari: viewCari
    })[view]();
    hashYaz();
  }

  /** Kabuk: hamburger (masaüstü daralt / mobil çekmece), scrim, Esc. */
  function bindShell() {
    var btn = document.getElementById('adm-burger');
    var scrim = document.getElementById('adm-scrim');
    if (btn) btn.onclick = function () {
      if (window.innerWidth <= 900) document.body.classList.toggle('p-open');
      else document.body.classList.toggle('p-collapsed');
    };
    if (scrim) scrim.onclick = function () { document.body.classList.remove('p-open'); };
    bindKeys();
  }

  /* Klavye: / arama · g+s/k/r/o/m/s/b , g+a/s/p/b/i · Esc kapat */
  var KISAYOL = {
    s: 'saha', k: 'kuryeler', r: 'restoranlar', o: 'odemeler',
    m: 'mesaj', v: 'rapor', y: 'ayarlar', b: 'bakim', i: 'bilgi', p: 'profil'
  };
  function bindKeys() {
    var bekliyor = false, zaman = null;
    document.addEventListener('keydown', function (e) {
      var t = e.target || {};
      var yaziyor = /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || '') || t.isContentEditable;
      if (e.key === 'Escape') {
        document.body.classList.remove('p-open');
        if (window.UI && UI.sheetOpen && UI.sheetOpen()) UI.closeSheet();
        return;
      }
      if (yaziyor || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === '/') {
        e.preventDefault();
        var a = document.getElementById('adm-search');
        if (a) { a.focus(); a.select(); }
        return;
      }
      if (e.key === 'g' || e.key === 'G') {
        bekliyor = true;
        clearTimeout(zaman);
        zaman = setTimeout(function () { bekliyor = false; }, 1200);
        return;
      }
      if (!bekliyor) return;
      var hedef = KISAYOL[e.key.toLowerCase()];
      bekliyor = false;
      clearTimeout(zaman);
      if (hedef) {
        S.tab = hedef;
        document.body.classList.remove('p-open');
        render();
      }
    });
  }

  function yetkiYok() {
    panel('<div class="empty"><b>Yetkiniz yok</b>Bu panel yalnız yönetici hesabıyla açılır.</div>');
  }

  function panelBaslat() {
    nav();
    API.init().then(function (s) {
      S.session = s;
      if (s.role !== 'yonetici') {
        yetkiYok();
        if (window.ADMLogin) ADMLogin.show('Bu panel yönetici hesabıyla açılır.');
        return;
      }
      var b = document.getElementById('mode');
      if (b) b.textContent = (API.mode === 'real' ? 'CANLI' : 'MİMİK VERİ');
      var u = document.getElementById('adm-user');
      if (u && s.user && s.user.name) u.textContent = s.user.name;
      hashUygula();
      render();
    }).catch(function (e) {
      if (e && (e.status === 401 || e.status === 403)) {
        if (window.ADMLogin) { ADMLogin.show('Oturum geçersiz. Tekrar giriş yapın.'); return; }
      }
      if (e && e.maintenance) {
        panel('<div class="empty"><b>Kısa bakım</b>Sistem bakımda. Birkaç dakika sonra tekrar deneyin.</div>');
        return;
      }
      panel('<div class="empty"><b>Bağlantı hatası</b>' + esc(e.message || '') + '</div>');
    });
  }

  // Profil sayfası (admin-profil.js) bu işlemleri yeniden kullanır
  window.ADM_EDIT = accountEdit;
  window.ADM_KREDI = krediYukle;

  window.addEventListener('hashchange', function () {
    var rota = String(location.hash || '').split('?')[0];
    if (rota === sonRota) return;          // filtre değişimi (replaceState) → yeniden çizme
    if (hashUygula()) render();
  });

  document.addEventListener('DOMContentLoaded', function () {
    // Hamburger'ı header'dan çıkar: header'daki backdrop-filter, fixed çocuğu kendi kutusuna hapsediyordu
    try {
      var burger = document.getElementById('adm-burger');
      if (burger && burger.parentElement !== document.body) {
        burger.setAttribute('data-adm-burger-kabuk', '1');
        document.body.appendChild(burger);
      }
    } catch (e) {}
    if (API.setActAs) API.setActAs('');
    bindShell();
    bindSearch();
    if (window.ADMLogin) ADMLogin.ensure(panelBaslat);
    else panelBaslat();
  });
})();
