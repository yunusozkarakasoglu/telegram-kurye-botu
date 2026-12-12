/* ==========================================================================
   restoran.js — Restoran web paneli çekirdeği
   Kimlik: telefon + PIN → /api/giris → /api/pin/dogrula (X-Login-Token + X-Pin-Token)
   ========================================================================== */
(function () {
  'use strict';
  var RP = window.RP = {};
  RP.gorunumler = {};   // ekranlar ayrı dosyalarda buraya kaydolur
  var T = { login: '', pin: '' };

  RP.$ = function (id) { return document.getElementById(id); };
  RP.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  };
  RP.money = function (tl) {
    var n = Number(tl || 0);
    return n.toLocaleString('tr-TR') + ' TL';
  };
  RP.saat = function (ts) {
    if (!ts) return '—';
    var d = new Date(Number(ts) * 1000);
    return d.toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  };

  /** API isteği — kimlik başlıkları otomatik eklenir. */
  var _yenilendi = false;
  var _yenileP = null;
  function yenile() {
    if (_yenileP) return _yenileP;
    var rt = '';
    try { rt = localStorage.getItem('rs_refresh') || ''; } catch (e) {}
    return fetch('/api/refresh', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin',
      body: JSON.stringify(rt ? { refresh: rt } : {}) })
      .then(function (r) { return r.json().catch(function () { return {}; }); })
      .then(function (j) {
        if (!j || !j.token) return false;
        T.login = j.token;
        if (j.refresh) { try { localStorage.setItem('rs_refresh', j.refresh); } catch (e) {} }
        try { localStorage.setItem('rs_login', j.token); } catch (e) {}
        _yenilendi = false;
        return true;
      }).catch(function () { return false; }).then(function (ok) { _yenileP = null; return ok; });
    return _yenileP;
  }

  RP.istek = function (method, path, body) {
    var h = { 'Content-Type': 'application/json' };
    if (T.login) h['X-Login-Token'] = T.login;
    if (T.pin) h['X-Pin-Token'] = T.pin;
    return fetch(path, {
      method: method, headers: h, credentials: 'same-origin',
      body: body ? JSON.stringify(body) : undefined,
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok && r.status === 401 && !_yenilendi && path.indexOf('/api/giris') < 0 && path.indexOf('/api/refresh') < 0) {
          _yenilendi = true;
          return yenile().then(function (ok) {
            if (!ok) { var e2 = new Error('Oturum süresi doldu'); e2.status = 401; throw e2; }
            return RP.istek(method, path, body);
          });
        }
        if (!r.ok) {
          var e = new Error(j.error || ('Hata ' + r.status));
          e.status = r.status; e.code = j.code;
          throw e;
        }
        return j;
      });
    });
  };

  RP.toast = function (msg, tur) {
    var el = RP.$('rs-toast');
    if (!el) return;
    el.textContent = msg;
    el.className = 'on' + (tur === 'hata' ? ' hata' : '');
    clearTimeout(RP._toastZ);
    RP._toastZ = setTimeout(function () { el.className = ''; }, 2600);
  };

  /* ---------------- giriş ---------------- */
  function hataGoster(mesaj) {
    var e = RP.$('rs-err');
    if (e) e.textContent = mesaj || '';
  }

  function girisYap(tel, pin) {
    return RP.istek('POST', '/api/giris', { phone: tel, pin: pin }).then(function (r) {
      if (r.role !== 'restoran') throw new Error('Bu panel yalnız restoran hesabıyla açılır.');
      T.login = r.token;
      if (r.refresh) { try { localStorage.setItem('rs_refresh', r.refresh); } catch (e) {} }
      adYaz(r.name || '');
      // İlk girişte PIN değişimi zorunluysa aynı PIN ile onayla (panelde PIN ekranı yok)
      var adim = Promise.resolve();
      if (r.pin_must_change) {
        adim = RP.istek('POST', '/api/pin/degistir', { old_pin: pin, new_pin: pin }).catch(function () {});
      }
      return adim.then(function () {
        if (r.pin_token) {                       // sunucu PIN'i doğruladı → ek çağrı yok
          T.pin = r.pin_token;
          try {
            localStorage.setItem('rs_login', r.token);
            localStorage.setItem('rs_pin', T.pin);
            localStorage.setItem('rs_ad', r.name || '');
            localStorage.setItem('rs_id', String(r.id));
          } catch (e) {}
          return r;
        }
        return RP.istek('POST', '/api/pin/dogrula', { pin: pin }).then(function (p) {
          T.pin = p.token;
          try {
            localStorage.setItem('rs_login', r.token);
            localStorage.setItem('rs_pin', T.pin);
            localStorage.setItem('rs_ad', r.name || '');
            localStorage.setItem('rs_phone', tel);
          } catch (e) {}
          return r;
        });
      });
    });
  }

  function loginEkrani() {
    RP.$('rs-login').hidden = false;
    RP.$('rs-login-form').onsubmit = function (ev) {
      ev.preventDefault();
      var tel = (RP.$('rs-tel').value || '').trim();
      var pin = (RP.$('rs-pin').value || '').trim();
      hataGoster('');
      if (tel.replace(/\D/g, '').length < 3) { hataGoster('Telefon numarasını tam girin'); return; }
      if (!/^\d{4}$/.test(pin)) { hataGoster('PIN 4 haneli olmalı'); return; }
      RP.$('rs-gir').disabled = true;
      girisYap(tel, pin).then(function () {
        RP.$('rs-gir').disabled = false;
        RP.$('rs-login').hidden = true;
        baslaPanel();
      }).catch(function (e) {
        RP.$('rs-gir').disabled = false;
        hataGoster(e.message || 'Giriş yapılamadı');
      });
    };
  }

  function oturumKurtar() {
    try {
      var l = localStorage.getItem('rs_login') || '';
      var p = localStorage.getItem('rs_pin') || '';
      if (l && p) { T.login = l; T.pin = p; return true; }
    } catch (e) {}
    return false;
  }

  /* ---------------- kabuk / menü ---------------- */
  var MENU = [
    ['siparis', 'Kurye Çağır', '🛵'],
    ['paketler', 'Paketlerim', '📦'],
    ['rapor', 'Rapor', '📊'],
    ['sistem', 'Sistem', '⚙'],
    ['profil', 'Profil', '👤'],
    ['destek', 'Destek', '☎'],
  ];

  function menuCiz(aktif) {
    var ad = '';
    try { ad = localStorage.getItem('rs_ad') || ''; } catch (e) {}
    RP.$('rs-kullanici').textContent = ad || 'Restoran';
    RP.$('rs-nav').innerHTML =
      '<div class="p-nav-sec">RESTORAN</div>' +
      MENU.map(function (m) {
        return '<button class="p-nav-item' + (m[0] === aktif ? ' on' : '') + '" data-r="' + m[0] + '">' +
          '<span class="p-ico">' + m[2] + '</span><span class="p-lbl">' + m[1] + '</span></button>';
      }).join('') +
      '<div class="p-nav-sep"></div>' +
      '<button class="p-nav-item" data-r="yenile"><span class="p-ico">↻</span><span class="p-lbl">Yenile</span></button>' +
      '<div class="p-nav-sep"></div>' +
      '<button class="p-nav-item cikis" data-r="cikis"><span class="p-ico">⏻</span><span class="p-lbl">Çıkış</span></button>';
    Array.prototype.forEach.call(RP.$('rs-nav').querySelectorAll('[data-r]'), function (b) {
      b.onclick = function () {
        var hedef = b.getAttribute('data-r');
        document.body.classList.remove('p-open');
        if (hedef === 'yenile') { gecis(RP.aktif || 'siparis'); return; }
        if (hedef === 'cikis') { cikis(); return; }
        // menü açılırken eklenen history girdisini hedef ekranla değiştir
        if (menuPush) { menuPush = false; try { history.replaceState(null, '', '#/' + hedef); } catch (e) {} }
        sonHash = '#/' + hedef;
        gecis(hedef);
      };
    });
  }

  /** Basit modal (paket kartı, iptal formu). */
  RP.modal = function (html) {
    var ov = RP.$('rs-modal');
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'rs-modal';
      ov.className = 'rs-ov';
      ov.innerHTML = '<div class="rs-modal" id="rs-modal-ic"></div>';
      document.body.appendChild(ov);
      ov.addEventListener('click', function (e) { if (e.target === ov) RP.modalKapat(); });
    }
    ov.hidden = false;
    RP.$('rs-modal-ic').innerHTML = html;
  };
  /** Uygulama içi onay (tarayıcı confirm YOK). Promise<boolean>. */
  RP.onay = function (baslik, metin, etiket) {
    return new Promise(function (resolve) {
      RP.modal('<h2>' + RP.esc(baslik || 'Onay') + '</h2>' +
        '<p class="note" style="white-space:pre-wrap;color:#c9ced3">' + RP.esc(metin || '') + '</p>' +
        '<div class="acts"><button class="p-btn dng" id="rs-on-yes">' + RP.esc(etiket || 'Onayla') + '</button>' +
        '<button class="p-btn" id="rs-on-no">Vazgeç</button></div>');
      var bitti = false;
      function bitir(v) { if (bitti) return; bitti = true; RP.modalKapat(); resolve(v); }
      RP.$('rs-on-yes').onclick = function () { bitir(true); };
      RP.$('rs-on-no').onclick = function () { bitir(false); };
    });
  };

  RP.modalKapat = function () {
    var ov = RP.$('rs-modal');
    if (ov) { ov.hidden = true; RP.$('rs-modal-ic').innerHTML = ''; }
  };
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') RP.modalKapat();
  });

  function adYaz(ad) {
    var el = RP.$('rs-ad');
    if (!el) return;
    var v = ad || '';
    if (!v) { try { v = localStorage.getItem('rs_ad') || ''; } catch (e) {} }
    el.textContent = v || 'Restoran Paneli';
  }
  RP.adYaz = adYaz;

  /** Alt menü: Kurye Çağır · Paketlerim · Hamburger Menü (içinde Çıkış) */
  function altNavBagla() {
    var nav = RP.$('rs-altnav');
    if (!nav) return;
    Array.prototype.forEach.call(nav.querySelectorAll('[data-alt]'), function (b) {
      b.onclick = function () {
        var a = b.getAttribute('data-alt');
        if (a === 'menu') { menuAc(); return; }
        document.body.classList.remove('p-open');
        gecis(a === 'cagir' ? 'siparis' : 'paketler');
      };
    });
  }
  RP.altNavBagla = altNavBagla;

  /* Menü aç/kapat — geri tuşu menüyü kapatır (uygulamadan çıkmaz) */
  var menuPush = false;
  function menuAc() {
    var acik = document.body.classList.contains('p-open');
    document.body.classList.toggle('p-open');
    if (!acik) { try { history.pushState({ katman: 'menu' }, ''); menuPush = true; } catch (e) {} }
    else { document.body.classList.remove('p-open'); if (menuPush) { menuPush = false; try { history.back(); } catch (e) {} } }
  }
  function menuKapat(geriYok) {
    document.body.classList.remove('p-open');
    if (menuPush && !geriYok) { menuPush = false; try { history.back(); } catch (e) {} }
    if (geriYok) menuPush = false;
  }
  RP.menuAc = menuAc;
  RP.menuKapat = menuKapat;

  window.addEventListener('popstate', function () {
    if (document.body.classList.contains('p-open')) { menuKapat(true); return; }
    if (hashUygula()) gecis(RP.aktif);
  });

  /** Header alt satırı: "Kurye Çağır · Ödeme: Ön ödemeli (Sistem) · Bakiye: 810 TL" */
  var CARI = null;   // son okunan cari (header etiketi için)

  /** #rs-alt satırına "Ödeme: ... · Bakiye/Borç: ..." ekler (RP.cariVeri'den okur). */
  function cariEtiketiYaz() {
    var el = RP.$('rs-alt');
    if (!el) return;
    var temel = el.dataset.temel || '';
    var ek = RP.cariVeri ? RP.cariEtiket(RP.cariVeri) : '';
    el.textContent = [temel, ek].filter(Boolean).join(' · ');
  }

  RP.cariEtiket = function (d) {
    if (!d) return '';
    var kredi = String(d.mod) === 'kredi';
    var tip = kredi ? 'Ön ödemeli (Sistem)' : 'Günlük (Kurye)';
    var tutar = kredi ? (d.bakiye || 0) : (d.borc_anlik || 0);
    var etiket = kredi ? 'Bakiye' : 'Kuryeye borç';
    return 'Ödeme: ' + tip + ' · ' + etiket + ': ' + RP.money(tutar);
  };

  RP.baslik = function (baslik, alt) {
    RP.$('rs-baslik').textContent = baslik;
    var altEl = RP.$('rs-alt');
    if (altEl) {
      altEl.dataset.temel = alt || '';
      var ek = (RP.cariVeri || CARI) ? RP.cariEtiket(RP.cariVeri || CARI) : '';
      altEl.textContent = [alt || '', ek].filter(Boolean).join(' · ');
    }
    var nav = RP.$('rs-altnav');
    if (nav) {
      var hangi = /Paketlerim/i.test(baslik) ? 'paketler' : 'cagir';
      Array.prototype.forEach.call(nav.querySelectorAll('[data-alt]'), function (b) {
        b.classList.toggle('on', b.getAttribute('data-alt') === hangi);
      });
    }
    RP.$('rs-alt').textContent = alt || '';
  };

  var GORUNUM_ALT = {
    siparis: 'Paket gir → Havuza At veya Kuryeye At (QR)',
    paketler: 'Bugün ve geçmiş paketler',
    rapor: 'Paket, km ve ödeme özeti',
    sistem: 'Bölgeler, kurallar, fiyatlandırma (salt okunur)',
    profil: 'Hesap bilgisi ve PIN',
    destek: 'Yönetici iletişimi',
  };

  /* ---------- sayfa adresi (hash) + geri tuşu ---------- */
  var ROTA_RS = ['siparis', 'paketler', 'rapor', 'sistem', 'profil', 'destek'];
  var sonHash = '';

  function hashYaz() {
    var yeni = '#/' + (RP.aktif || 'siparis');
    if (yeni === sonHash) {
      if (location.hash !== yeni) { try { history.replaceState(null, '', yeni); } catch (e) {} }
      return;
    }
    sonHash = yeni;
    try { location.hash = yeni; } catch (e) {}
  }

  function hashUygula() {
    var h = String(location.hash || '').replace(/^#\/?/, '').split('?')[0];
    if (!h) return false;
    var v = h.split('/')[0];
    if (ROTA_RS.indexOf(v) < 0) return false;
    RP.aktif = v;
    sonHash = '#/' + v;
    return true;
  }

  function gecis(ad) {
    RP.aktif = ad;
    menuCiz(ad);
    cariEtiketiYaz();
    var fn = (RP.gorunumler || {})[ad];
    var hedef = RP.$('rs-govde');
    if (!fn) { hedef.innerHTML = '<div class="empty">Sayfa bulunamadı</div>'; return; }
    fn(hedef, GORUNUM_ALT[ad] || '');
    hashYaz();
  }
  RP.gecis = gecis;

  /** Kredi tüketim bandı: %80 uyarısı ve "bakiye bitti" bandı.
   *  Her iki bant da × ile kapatılır; kapatma, bant imzası (seviye+bakiye+rezerv+limit)
   *  değişene kadar hatırlanır → aynı durumda tekrar açılmaz, bakiye değişince yeniden görünür. */
  function krediBandiCiz(d) {
    var el = RP.$('rs-uyari');
    if (!el) return;
    var oz = d.kredi_ozet || {};
    var mod = String(d.mod || 'anlik');
    if (mod !== 'kredi' || !oz.seviye || oz.seviye === 'yok') {
      el.hidden = true; el.innerHTML = '';
      try { localStorage.removeItem('rs_bant_kapat'); } catch (e) {}
      return;
    }
    var bakiye = Number(d.bakiye || 0), rezerv = Number(oz.rezerv || 0), limit = Number(d.limit || 0);
    var imza = oz.seviye + ':' + bakiye + ':' + rezerv + ':' + limit;
    var kapali = '';
    try { kapali = localStorage.getItem('rs_bant_kapat') || ''; } catch (e) {}
    if (kapali === imza) { el.hidden = true; el.innerHTML = ''; return; }

    var kapat = '<button class="rs-bant-x" id="rs-bant-x" aria-label="Kapat">×</button>';
    if (oz.seviye === 'bitti') {
      el.className = 'rs-bant bitti';
      el.innerHTML = '<b>⛔ Bakiye yetersiz — yeni paket gönderilemez' +
        (oz.uyari ? ' · bakiyenizin %' + Math.round((oz.oran || 0) * 100) + '’i tükendi' : '') + '</b>' +
        '<span>Bakiye ' + RP.money(bakiye) + ' · açık paket rezervi ' + RP.money(rezerv) +
        ' · limit ' + RP.money(limit) + '. Lütfen kredi yükleyin.</span>' + kapat;
    } else {
      var yuzde = Math.round((oz.oran || 0) * 100);
      el.className = 'rs-bant uyari';
      el.innerHTML = '<b>⚠️ Bakiyenizin %' + Math.min(100, Math.max(80, yuzde)) + '’i tükendi</b>' +
        '<span>Kalan ' + RP.money(bakiye) + ' (rezerv ' + RP.money(rezerv) + '). Kredi yüklemeniz önerilir.</span>' + kapat;
    }
    el.hidden = false;
    var x = RP.$('rs-bant-x');
    if (x) x.onclick = function () {
      el.hidden = true;
      try { localStorage.setItem('rs_bant_kapat', imza); } catch (e) {}
    };
  }

  window.RS_BANT = krediBandiCiz;   // test/QA: bandı doğrudan çizmek için

  /* ---------------- başlat ---------------- */
  /** Cari kartı: kredi modunda bakiye+limit, anlık modda borç. */
  function cariKarti() {
    return RP.istek('GET', '/api/restoran/cari').then(function (d) {
      CARI = d;
      RP.cariVeri = d;
      cariEtiketiYaz();
      krediBandiCiz(d);
      var kk = RP.$('rs-kayit'), bb = RP.$('rs-bakiye');
      if (kk) kk.textContent = 'Kayıt Türü: ' + (String(d.mod) === 'kredi' ? 'Kredili' : 'Anlık');
      if (bb) bb.textContent = (String(d.mod) === 'kredi' ? 'Bakiye: ' : 'Kuryeye borç: ') +
        RP.money(String(d.mod) === 'kredi' ? (d.bakiye || 0) : (d.borc_anlik || 0));
      var kredi = String(d.mod) === 'kredi';
      var ana = kredi ? (d.bakiye || 0) : (d.borc_anlik || 0);
      var etiket = kredi ? 'BAKİYE' : 'BORÇ (kuryeye)';
      var alt = kredi
        ? 'Limit: ' + (d.limit || 0) + ' TL · Kullanılabilir: ' + ((d.bakiye || 0) - (d.limit || 0)) + ' TL'
        : (d.borc_adet || 0) + ' paket ödenmedi';
      return '<div class="card" id="rs-cari-kart" style="margin-bottom:10px;padding:11px">' +
        '<div style="display:flex;align-items:center;gap:8px">' +
          '<div><div style="font-size:10.5px;letter-spacing:.5px;color:var(--t2)">' + etiket + '</div>' +
            '<div style="font-size:20px;font-weight:600">' + RP.money(ana) + '</div></div>' +
          '<button id="rs-ekstre" style="margin-left:auto;height:32px">Ekstre</button>' +
        '</div>' +
        '<div style="font-size:11.5px;color:var(--t2);margin-top:4px">' +
          (kredi ? 'Ön ödemeli' : 'Anlık ödeme') + ' · ' + alt + '</div>' +
      '</div>';
    }).catch(function () { return ''; });
  }

  function ekstreAc() {
    RP.istek('GET', '/api/restoran/cari').then(function (d) {
      var satirlar = (d.hareketler || []).map(function (h) {
        var isaret = h.tutar > 0 ? '+' : '';
        var ad = ({ kredi: 'Kredi yükleme', ucret: 'Teslim ücreti', odeme: 'Kurye tahsilatı', duzeltme: 'Düzeltme', acilis: 'Açılış' })[h.tur] || h.tur;
        return '<div style="display:flex;gap:8px;padding:6px 0;border-bottom:1px solid var(--line)">' +
          '<div style="flex:1"><div>' + RP.esc(ad) + (h.paket ? ' · #' + h.paket : '') + '</div>' +
            '<div style="font-size:11px;color:var(--t2)">' + new Date(Number(h.at) * 1000).toLocaleString('tr-TR') + '</div></div>' +
          '<b style="color:' + (h.tutar > 0 ? '#8fc79a' : '#e08a8a') + '">' + isaret + RP.money(h.tutar) + '</b></div>';
      }).join('');
      RP.modal('<h2>Ekstre</h2><div style="max-height:60vh;overflow:auto">' +
        (satirlar || '<div class="empty">Hareket yok</div>') + '</div>');
    }).catch(function (e) { RP.toast(e.message || 'Ekstre alınamadı', 'hata'); });
  }
  RP.ekstreAc = ekstreAc;

  function baslaPanel() {
    hashUygula();                       // adres varsa o ekranla aç
    RP.baslik('Kurye Çağır', GORUNUM_ALT[RP.aktif || 'siparis']);
    RP.istek('GET', '/api/sistem').then(function (d) {
      RP.ayar = d.settings || {};
      gecis(RP.aktif || 'siparis');
      cariKarti().then(function (h) {
        var govde = RP.$('rs-govde');
        if (h && govde && !RP.$('rs-cari-kart')) govde.insertAdjacentHTML('afterbegin', h);
        var b = RP.$('rs-ekstre');
        if (b) b.onclick = ekstreAc;
      });
    }).catch(function (e) {
      RP.$('rs-govde').innerHTML = '<div class="empty">Ayarlar alınamadı: ' + RP.esc(e.message) + '</div>';
      if (e.status === 401 || e.status === 403) cikis();
    });
  }

  function cikis() {
    ['rs_login', 'rs_pin', 'rs_ad', 'rs_refresh', 'rs_id'].forEach(function (k) { try { localStorage.removeItem(k); } catch (e) {} });
    try { localStorage.removeItem('loginToken'); localStorage.removeItem('loginTokenUser'); } catch (e) {}
    location.replace('/giris');   // tek giriş ekranı (role özel login yok)
  }
  RP.cikis = cikis;

  document.addEventListener('DOMContentLoaded', function () {
    // Mobil: menü alt navigasyondaki "Hamburger Menü" ile açılır (üstteki ☰ kaldırıldı)
    altNavBagla();
    RP.$('rs-scrim').onclick = function () { menuKapat(); };
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') menuKapat();
    });
    if (oturumKurtar()) {
      RP.istek('GET', '/api/oturum').then(function (s) {
        if (!s || s.role !== 'restoran') { cikis(); return; }
        if (s.user && s.user.name) { try { localStorage.setItem('rs_ad', s.user.name); } catch (e) {} }
        RP.$('rs-login').hidden = true;
        baslaPanel();
      }).catch(function () { cikis(); });
    } else {
      // Oturum yok → tek giriş ekranı (role özel login gösterilmez)
      try { location.replace('/giris'); return; } catch (e) {}
      loginEkrani();
    }
  });
})();