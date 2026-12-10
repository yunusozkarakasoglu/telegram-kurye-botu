/* ==========================================================================
   kurye.js — Kurye PWA çekirdeği (Telegram'sız)
   Giriş: telefon + PIN → loginToken + pinToken · sekmeler: Havuz | Paketlerim
   ========================================================================== */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  };
  var money = function (tl) {
    var n = Number(tl || 0);
    return n.toLocaleString('tr-TR') + ' TL';
  };
  var saat = function (ts) {
    if (!ts) return '—';
    return new Date(Number(ts) * 1000).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  };

  var KY = window.KY = {
    $: $, esc: esc, money: money, saat: saat,
    S: { sekme: 'havuz', secili: {}, durum: null, veri: null, session: null },
  };
  KY.gorunumler = {};
  KY.pushAbone = pushAbone;          // NOT: KY tanımından SONRA atanmalı (erken atama tüm script'i durdurur)

  /* ---------------- QR / kod ile paket alma (Telegram'sız) ---------------- */
  function atamaToken() {
    try { return new URLSearchParams(location.search).get('atama') || ''; } catch (e) { return ''; }
  }

  function atamaTeklif(token) {
    return KY.istek('GET', '/api/kurye/atama-teklif?token=' + encodeURIComponent(token)).then(function (r) {
      acSheet('<h2>Paket teklifi</h2>' +
        '<div class="meta" style="margin-bottom:8px">' + esc(r.restaurant || '') + ' · ' + esc(r.region || '') + '</div>' +
        '<div class="kv">' +
          '<div class="ky-kv"><span>ÖDEME</span><b>' + esc(r.payment || '—') + '</b></div>' +
          '<div class="ky-kv"><span>MESAFE</span><b>' + (r.distance_km == null ? '—' : esc(r.distance_km) + ' km') + '</b></div>' +
        '</div>' +
        '<div class="acts"><button class="pri" id="ky-atama-al">Paketi al</button><button id="ky-atama-no">Kapat</button></div>');
      $('ky-atama-no').onclick = kapat;
      $('ky-atama-al').onclick = function () {
        KY.istek('POST', '/api/kurye/atama-al', { token: token }).then(function () {
          kapat(); KY.toast('Paket sende ✓'); KY.yukle();
        }).catch(function (e) { KY.toast(e.message || 'Alınamadı', 'hata'); });
      };
    }).catch(function (e) { KY.toast(e.message || 'Teklif bulunamadı', 'hata'); });
  }

  /** Header (+) → “QR ile al” / “Kod gir”. */
  function ekleSor() {
    acSheet('<h2>Paket al</h2>' +
      '<div class="ky-menu">' +
        '<button data-ekle="qr">📷 QR ile al</button>' +
        '<button data-ekle="kod">🔢 Kod ile al</button>' +
      '</div>');
    Array.prototype.forEach.call($('ky-sh').querySelectorAll('[data-ekle]'), function (b) {
      b.onclick = function () {
        if (b.getAttribute('data-ekle') === 'qr') qrAl(); else kodSor();
      };
    });
  }

  /** QR okut: kamera + BarcodeDetector; yoksa bağlantı/kodu yapıştır. */
  function qrAl() {
    var destek = !!(window.BarcodeDetector && navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
    if (!destek) {
      acSheet('<h2>QR ile al</h2>' +
        '<p class="note" style="margin:0 0 8px">Bu cihazda kamera tarayıcı yok. QR’ın açtığı bağlantıyı yapıştır ya da 4 haneli kodu gir.</p>' +
        '<div class="ky-km"><input id="ky-qr-link" placeholder="https://…?atama=…" style="font-size:13px"></div>' +
        '<div class="acts"><button class="pri" id="ky-qr-ok">Devam</button><button onclick="KY.kapat()">Kapat</button></div>');
      $('ky-qr-ok').onclick = function () {
        var v = ($('ky-qr-link').value || '').trim();
        var m = v.match(/[?&]atama=([A-Za-z0-9._-]+)/) || v.match(/^([A-Za-z0-9._-]{16,})$/);
        if (!m) { KY.toast('Bağlantı/kod okunamadı', true); return; }
        atamaTeklif(m[1]);
      };
      return;
    }
    acSheet('<h2>QR okut</h2><p class="note" id="ky-kam-durum" style="margin:0 0 8px">Kamera açılıyor…</p>' +
      '<video id="ky-kamera" playsinline autoplay muted style="width:100%;border-radius:10px;background:#000"></video>' +
      '<div class="acts"><button id="ky-kam-yapistir">Bağlantıyı yapıştır</button>' +
      '<button onclick="KY.kapat()">Kapat</button></div>');
    $('ky-kam-yapistir').onclick = function () {
      acSheet('<h2>QR bağlantısı</h2>' +
        '<div class="ky-km"><input id="ky-qr-link" placeholder="https://…?atama=…" style="font-size:13px"></div>' +
        '<div class="acts"><button class="pri" id="ky-qr-ok">Devam</button><button onclick="KY.kapat()">Kapat</button></div>');
      $('ky-qr-ok').onclick = function () {
        var v = ($('ky-qr-link').value || '').trim();
        var m = v.match(/[?&]atama=([A-Za-z0-9._-]+)/) || v.match(/^([A-Za-z0-9._-]{16,})$/);
        if (!m) { KY.toast('Bağlantı/kod okunamadı', true); return; }
        atamaTeklif(m[1]);
      };
    };
    var video = $('ky-kamera');
    var algilayici = new window.BarcodeDetector({ formats: ['qr_code'] });
    var akis = null, dur = false;
    function bitir() {
      dur = true;
      if (akis) akis.getTracks().forEach(function (t) { t.stop(); });
      KY.kapat();
    }
    function durumYaz(t) { var el = $('ky-kam-durum'); if (el) el.textContent = t; }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }).then(function (s) {
      akis = s; video.srcObject = s;
      return video.play().catch(function () { return null; });
    }).then(function () {
      durumYaz('QR aranıyor… QR’ı çerçeveye tut.');
    }).then(function bekle() {
      if (dur) return;
      return algilayici.detect(video).then(function (kodlar) {
        if (kodlar && kodlar.length) {
          var metin = kodlar[0].rawValue || '';
          var m = metin.match(/[?&]atama=([A-Za-z0-9._-]+)/);
          bitir();
          if (m) atamaTeklif(m[1]); else KY.toast('QR bu uygulamaya ait değil', true);
          return;
        }
        setTimeout(bekle, 350);
      });
    }).catch(function (e) {
      durumYaz('Kamera açılamadı — “Bağlantıyı yapıştır” ile devam edebilirsin.');
      KY.toast('Kamera açılamadı: ' + ((e && e.name) || 'hata'), true);
    });
    var kapatEski = KY.kapat;
    KY.kapat = function () { dur = true; if (akis) akis.getTracks().forEach(function (t) { t.stop(); }); kapatEski(); };
  }

  function kodSor() {
    acSheet('<h2>Kod ile paket al</h2>' +
      '<div class="ky-km"><input id="ky-kod" inputmode="numeric" maxlength="4" placeholder="4 haneli kod"></div>' +
      '<div class="acts"><button class="pri" id="ky-kod-ok">Al</button><button id="ky-kod-no">Vazgeç</button></div>');
    $('ky-kod-no').onclick = kapat;
    $('ky-kod-ok').onclick = function () {
      var kod = ($('ky-kod').value || '').trim();
      if (!/^\d{4}$/.test(kod)) { KY.toast('4 haneli kod girin', true); return; }
      KY.istek('POST', '/api/kurye/atama-al', { code: kod }).then(function () {
        kapat(); KY.toast('Paket sende ✓'); KY.yukle();
      }).catch(function (e) { KY.toast(e.message || 'Kod geçersiz', 'hata'); });
    };
  }

  /* ---------------- oturum ---------------- */
  function tok(ad) { try { return localStorage.getItem(ad) || ''; } catch (e) { return ''; } }
  function sakla(ad, v) { try { localStorage.setItem(ad, v); } catch (e) {} }

  var _yenilendi = false;
  var _yenileP = null;   // tek uçuş: paralel 401'lerde rotation çakışması olmasın
  function yenile() {
    if (_yenileP) return _yenileP;
    var rt = tok('ky_refresh');
    return fetch('/api/refresh', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin',
      body: JSON.stringify(rt ? { refresh: rt } : {}) })
      .then(function (r) { return r.json().catch(function () { return {}; }); })
      .then(function (j) {
        if (!j || !j.token) return false;
        sakla('ky_login', j.token);
        if (j.refresh) sakla('ky_refresh', j.refresh);
        _yenilendi = false;
        return true;
      }).catch(function () { return false; }).then(function (ok) { _yenileP = null; return ok; });
    return _yenileP;
  }

  // 409 havuz_bos/kapasite_dolu → istemci boşuna tekrar denemesin (sunucu retry-after verir)
  var _bekle = 0;
  function bekleGerek(e) {
    if (!e || e.status !== 409) return false;
    if (e.code !== 'havuz_bos' && e.code !== 'kapasite_dolu') return false;
    _bekle = Date.now() + (e.code === 'kapasite_dolu' ? 5000 : 3000);
    return true;
  }
  KY.bekliyor = function () { return Date.now() < _bekle; };

  KY.istek = function (method, path, body) {
    var h = { 'Content-Type': 'application/json' };
    var l = tok('ky_login'), p = tok('ky_pin');
    if (l) h['X-Login-Token'] = l;
    if (p) h['X-Pin-Token'] = p;
    return fetch(path, {
      method: method, headers: h, credentials: 'same-origin',
      body: body ? JSON.stringify(body) : undefined,
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok && r.status === 401 && !_yenilendi && path.indexOf('/api/giris') < 0 && path.indexOf('/api/refresh') < 0) {
          _yenilendi = true;
          return yenile().then(function (ok) {
            if (!ok) { var e2 = new Error('Oturum süresi doldu'); e2.status = 401; throw e2; }
            return KY.istek(method, path, body);
          });
        }
        if (!r.ok) {
          var e = new Error(j.error || ('Hata ' + r.status));
          e.status = r.status; e.code = j.code;
          bekleGerek(e);
          throw e;
        }
        return j;
      });
    });
  };

  KY.toast = function (msg, tur) {
    var el = $('toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'toast';
      document.body.appendChild(el);
    }
    el.className = 'ky-toast on' + (tur === 'hata' ? ' hata' : '');
    el.textContent = msg;
    clearTimeout(KY._toastZ);
    KY._toastZ = setTimeout(function () { el.className = 'ky-toast'; }, 2600);
  };

  function girisYap(tel, pin) {
    return KY.istek('POST', '/api/giris', { phone: tel, pin: pin }).then(function (r) {
      if (r.role !== 'kurye') throw new Error('Bu sayfa yalnız kurye hesabıyla açılır.');
      sakla('ky_login', r.token);
      if (r.refresh) sakla('ky_refresh', r.refresh);   // APK/WebView: çerez yerine kalıcı yenileme
      var adim = Promise.resolve();
      if (r.pin_must_change) {
        adim = KY.istek('POST', '/api/pin/degistir', { old_pin: pin, new_pin: pin }).catch(function () {});
      }
      return adim.then(function () {
        // Sunucu PIN'i zaten doğruladı → ikinci PBKDF2 çağrısı yapılmaz
        if (r.pin_token) { sakla('ky_pin', r.pin_token); sakla('ky_ad', r.name || ''); return r; }
        return KY.istek('POST', '/api/pin/dogrula', { pin: pin }).then(function (p) {
          sakla('ky_pin', p.token);
          sakla('ky_ad', r.name || '');
          return r;
        });
      });
    });
  }

  function loginEkrani() {
    $('ky-login').hidden = false;
    $('ky-login-form').onsubmit = function (ev) {
      ev.preventDefault();
      var tel = ($('ky-tel').value || '').trim();
      var pin = ($('ky-pin').value || '').trim();
      var err = $('ky-err');
      err.textContent = '';
      if (tel.replace(/\D/g, '').length < 3) { err.textContent = 'Telefon numarasını tam girin'; return; }
      if (!/^\d{4}$/.test(pin)) { err.textContent = 'PIN 4 haneli olmalı'; return; }
      $('ky-gir').disabled = true;
      girisYap(tel, pin).then(function () {
        $('ky-gir').disabled = false;
        $('ky-login').hidden = true;
        basla();
      }).catch(function (e) {
        $('ky-gir').disabled = false;
        err.textContent = e.message || 'Giriş yapılamadı';
      });
    };
  }

  function cikis() {
    ['ky_login', 'ky_pin', 'ky_ad', 'ky_refresh', 'ky_fcm', 'ky_snap'].forEach(function (k) { try { localStorage.removeItem(k); } catch (e) {} });
    try { localStorage.removeItem('loginToken'); localStorage.removeItem('loginTokenUser'); } catch (e) {}
    location.replace('/giris');   // tek giriş ekranı (role özel login yok)
  }

  /* ---------------- kabuk ---------------- */
  var SEKME = [['havuz', 'Havuz'], ['paketlerim', 'Paketlerim']];

  function durumCip() {
    var d = (KY.S.durum || {});
    var u = (KY.S.session || {}).user || {};
    var el = $('ky-durum');
    if (u.busy) { el.className = 'pill a'; el.textContent = '● Meşgul' + (u.busy_reason ? ' · ' + u.busy_reason : ''); return; }
    if (u.online) { el.className = 'pill g'; el.textContent = '● Online'; return; }
    el.className = 'pill r'; el.textContent = '● Offline';
  }

  function sekmeleriCiz() {
    var IKON = { havuz: '🏊', paketlerim: '📦' };
    $('ky-sekme').innerHTML = SEKME.map(function (t) {
      return '<button data-tab="' + t[0] + '" class="' + (KY.S.sekme === t[0] ? 'on' : '') + '">' +
        '<i>' + (IKON[t[0]] || '•') + '</i>' + t[1] + '</button>';
    }).join('') + '<button data-menu="1"><i>☰</i>Menü</button>';
    Array.prototype.forEach.call($('ky-sekme').querySelectorAll('[data-tab]'), function (b) {
      b.onclick = function () { KY.S.sekme = b.getAttribute('data-tab'); KY.S.secili = {}; ciz(); };
    });
    $('ky-sekme').querySelector('[data-menu]').onclick = menuAc;
  }

  function cizBar() {
    var n = Object.keys(KY.S.secili).filter(function (k) { return KY.S.secili[k]; }).length;
    $('ky-bar').hidden = !n || KY.S.sekme !== 'havuz';
    $('ky-sayi').textContent = n + ' paket seçildi';
    $('ky-temizle').onclick = function () { KY.S.secili = {}; ciz(); };
    $('ky-islem').onclick = function () { KY.gorunumler.kabul(); };
  }

  /** Header'da kurye adı (yoksa “Kurye”). */
  function adYaz() {
    var el = $('ky-ad');
    if (!el) return;
    var ad = '';
    try { ad = localStorage.getItem('ky_ad') || ''; } catch (e) {}
    if (!ad && KY.S && KY.S.session && KY.S.session.user) ad = KY.S.session.user.name || '';
    el.textContent = ad || 'Kurye';
  }

  /* ---------- sayfa adresi (hash) + geri tuşu ---------- */
  var ROTA_KY = ['havuz', 'paketlerim', 'gecmis', 'vardiya', 'destek', 'profil'];
  var sonHash = '';

  function hashYaz() {
    var yeni = '#/' + (KY.S.sekme || 'havuz');
    if (yeni === sonHash) {
      if (location.hash !== yeni) { try { history.replaceState(null, '', yeni); } catch (e) {} }
      return;
    }
    sonHash = yeni;
    try { location.hash = yeni; } catch (e) {}
  }

  /** Adresi okur; geçersizse false. */
  function hashUygula() {
    var h = String(location.hash || '').replace(/^#\/?/, '').split('?')[0];
    if (!h) return false;
    var v = h.split('/')[0];
    if (ROTA_KY.indexOf(v) < 0) return false;
    KY.S.sekme = v;
    sonHash = '#/' + v;
    return true;
  }

  function ciz() {
    adYaz();
    durumCip();
    sekmeleriCiz();
    var fn = KY.gorunumler[KY.S.sekme];
    if (fn) fn(); else $('ky-govde').innerHTML = '<div class="empty">Sayfa yok</div>';
    cizBar();
    hashYaz();
  }
  KY.ciz = ciz;

  /* ---------------- veri ---------------- */
  KY.yukle = function () {
    return Promise.all([
      KY.istek('GET', '/api/durum?mine=1'),
      KY.istek('GET', '/api/oturum').catch(function () { return null; }),
    ]).then(function (r) {
      KY.S.veri = r[0] || {};
      KY.S.durum = r[0] || {};
      if (r[1]) KY.S.session = r[1];
      ciz();
      try { bildirimTara(KY.S.veri); } catch (e) {}     // APK: yeni paket/atama → yerel bildirim
    }).catch(function (e) {
      if (e.status === 401 || e.status === 403) { cikis(); return; }
      $('ky-govde').innerHTML = '<div class="empty">Yüklenemedi: ' + esc(e.message) + '</div>';
    });
  };

  /* ---------------- menü ---------------- */
  function menuAc() {
    var u = (KY.S.session || {}).user || {};
    var h = '<h2>Menü</h2>' +
      '<div class="ky-menu">' +
        '<button data-m="online" class="' + (!u.busy && u.online ? 'on' : '') + '">● Online</button>' +
        '<button data-m="busy" class="' + (u.busy ? 'on' : '') + '">● Meşgul</button>' +
        '<button data-m="offline" class="' + (!u.online ? 'on' : '') + '">● Offline</button>' +
        '<div class="sep"></div>' +
        '<button data-m="profil">📇 Profil</button>' +
        '<button data-m="gecmis">📜 Geçmiş ve kazanç</button>' +
        '<button data-m="vardiya">📅 Vardiyalarım</button>' +
        '<button data-m="destek">☎ Destek</button>' +
        '<button data-m="hesapsil" style="color:#e08a8a">🗑 Hesabımı sil</button>' +
        ((native && ANLIK) || (window.Notification && Notification.permission !== 'granted')
          ? '<button data-m="bildirim">🔔 Bildirimleri aç</button>' : '') +
        '<div class="sep"></div>' +
        '<button data-m="cikis">⏻ Çıkış</button>' +
        '<div class="ky-tani" id="ky-tani">bildirim durumu …</div>' +
      '</div>';
    acSheet(h);
    bildirimTani();
    Array.prototype.forEach.call($('ky-sh').querySelectorAll('[data-m]'), function (b) {
      b.onclick = function () {
        var m = b.getAttribute('data-m');
        if (m === 'cikis') { cikis(); return; }
        if (m === 'bildirim') { kapat(); pushAbone(); return; }
        if (m === 'hesapsil') { kapat(); hesapSil(); return; }
        if (m === 'gecmis' || m === 'vardiya' || m === 'destek' || m === 'profil') {
          kapat();
          if (m === 'profil' && KY.profilSifirla) KY.profilSifirla();
          KY.S.sekme = m; ciz(); return;
        }
        KY.istek('POST', '/api/durum', { status: m }).then(function () {
          kapat(); KY.toast(m === 'online' ? 'Çevrimiçi oldunuz' : m === 'busy' ? 'Meşgul' : 'Çevrimdışı');
          KY.yukle();
        }).catch(function (e) {
          kapat();
          KY.toast(e.message || 'Durum değişmedi', 'hata');
        });
      };
    });
  }

  /* ---------------- sheet ---------------- */
  var katmanPush = false;
  function acSheet(html, tam) {
    var ilk = $('ky-ov').hidden;
    $('ky-sh').innerHTML = html;
    $('ky-sh').classList.toggle('tam', !!tam);
    $('ky-ov').hidden = false;
    if (ilk) { try { history.pushState({ katman: 'sheet' }, ''); katmanPush = true; } catch (e) {} }
  }
  function kapat(geriYok) {
    $('ky-ov').hidden = true;
    $('ky-sh').classList.remove('tam');
    $('ky-sh').innerHTML = '';
    if (katmanPush && !geriYok) { katmanPush = false; try { history.back(); } catch (e) {} }
    if (geriYok) katmanPush = false;
  }
  KY.sheet = acSheet;
  KY.kapat = kapat;

  KY.onay = function (baslik, metin, etiket) {
    return new Promise(function (resolve) {
      acSheet('<h2>' + esc(baslik) + '</h2><p style="white-space:pre-wrap">' + esc(metin) + '</p>' +
        '<div class="acts"><button class="pri" id="ky-on-yes">' + esc(etiket || 'Onayla') + '</button>' +
        '<button id="ky-on-no">Vazgeç</button></div>');
      var bitti = false;
      function bitir(v) { if (bitti) return; bitti = true; kapat(); resolve(v); }
      $('ky-on-yes').onclick = function () { bitir(true); };
      $('ky-on-no').onclick = function () { bitir(false); };
    });
  };

  window.addEventListener('popstate', function () {
    if (!$('ky-ov').hidden) { kapat(true); return; }   // geri → sheet kapanır
    if (hashUygula()) ciz();
  });

  /* ---------------- başlat ---------------- */
  /* ---------------- APK (Capacitor) yerel bildirim motoru ----------------
     WebView Web Push desteklemez → uygulama açıkken 30 sn'de bir /api/durum
     yoklanır; yeni havuz paketi / yeni atama / vardiya hatırlatması
     cihazda yerel bildirim olarak gösterilir (Firebase gerekmez). */
  var native = !!(window.Capacitor && typeof Capacitor.isNativePlatform === 'function' && Capacitor.isNativePlatform());
  var YEREL = (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.LocalNotifications) || null;
  var ANLIK = (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.PushNotifications) || null;

  /** Capacitor APK: FCM token'ını al → /api/cihaz'a 'android' olarak kaydet. */
  function fcmAbone() {
    if (!native || !ANLIK) return Promise.resolve(false);
    return ANLIK.requestPermissions()
      .then(function (r) { return r.receive === 'granted'; })
      .then(function (ok) {
        if (!ok) { KY.toast('Bildirim izni verilmedi', true); return false; }
        try { localStorage.setItem('ky_fcm', '1'); } catch (e) {}
        var kayit = new Promise(function (resolve) {
          ANLIK.addListener('registration', function (t) {
            KY.istek('POST', '/api/cihaz', { platform: 'android', token: t.value })
              .then(function () { KY.toast('Bildirimler açıldı ✓'); resolve(true); })
              .catch(function () { resolve(false); });
          });
          ANLIK.addListener('registrationError', function () { resolve(false); });
        });
        ANLIK.register();
        // Bildirime dokununca ilgili sayfaya git
        ANLIK.addListener('pushNotificationActionPerformed', function (e) {
          var u = (e && e.notification && e.notification.data && e.notification.data.url) || '/kurye';
          try { location.href = u; } catch (x) {}
        });
        return kayit;
      })
      .catch(function () { return false; });
  }
  var yokSayac = 0;

  function yerelBildirim(baslik, govde) {
    if (!native || !YEREL) return;
    try {
      YEREL.schedule({ notifications: [{
        id: (Date.now() % 2147483647),
        title: baslik, body: govde,
        smallIcon: 'ic_stat_icon_config_sample',
        schedule: { at: new Date(Date.now() + 400) },
      }] }).catch(function () {});
    } catch (e) {}
  }

  function yerelIzin() {
    if (!native || !YEREL) return Promise.resolve(false);
    return YEREL.requestPermissions()
      .then(function (r) { return r.display === 'granted'; })
      .catch(function () { return false; });
  }

  function snapOku() {
    try { return JSON.parse(localStorage.getItem('ky_snap') || '{}') || {}; } catch (e) { return {}; }
  }
  function snapYaz(s) { try { localStorage.setItem('ky_snap', JSON.stringify(s)); } catch (e) {} }

  /** Sunucu verisinden yeni olay çıkar → yerel bildirim + anlık güncelleme. */
  function bildirimTara(veri) {
    if (!veri) return;
    var pool = ((veri.pool || {}).packages) || [];
    var mine = ((veri.mine || {}).packages) || [];
    var s = snapOku();
    var poolIds = pool.map(function (p) { return p.id; });
    var mineIds = mine.map(function (p) { return p.id; });
    var yeniHavuz = poolIds.filter(function (id) { return (s.pool || []).indexOf(id) < 0; });
    var yeniBana = mineIds.filter(function (id) { return (s.mine || []).indexOf(id) < 0; });
    if (s.hazir && yeniBana.length) {
      var p0 = mine.filter(function (p) { return p.id === yeniBana[0]; })[0] || {};
      yerelBildirim('Yeni paket sende', (p0.restaurant || 'Restoran') + ' · ' + (p0.region || '') + ' · #' + (p0.id || ''));
    } else if (s.hazir && yeniHavuz.length) {
      yerelBildirim('Havuzda ' + yeniHavuz.length + ' yeni paket', 'Dokunup paketlerine ekleyebilirsin.');
    }
    snapYaz({ hazir: true, pool: poolIds, mine: mineIds });
  }

  /** Uygulama açıkken 30 sn yoklama (yalnız native APK'da). */
  function yerelYoklama() {
    if (!native) return;
    setInterval(function () {
      if (document.hidden) return;
      KY.istek('GET', '/api/durum?mine=1').then(bildirimTara).catch(function () {});
    }, 30000);
  }

  function b64uBytes(b) {
    var p = (b + '='.repeat((4 - (b.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
    var raw = atob(p), out = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }

  /** KVKK: kullanıcı kendi hesabını siler (PIN onayı ile). */
  function hesapSil() {
    acSheet('<h2>Hesabımı sil</h2><p style="white-space:pre-wrap">Hesabınız silinecek, ad/telefon/PIN gibi kişisel veriler anonimleştirilecek. ' +
      'Paket ve ödeme kayıtları yasal saklama süresi boyunca tutulur. Bu işlem geri alınamaz.</p>' +
      '<div class="ky-km"><input id="ky-delpin" type="password" inputmode="numeric" maxlength="4" placeholder="PIN"></div>' +
      '<div class="acts"><button class="pri" id="ky-del-ok" style="background:#3a2222;border-color:#5a3b3b">Kalıcı sil</button>' +
      '<button id="ky-del-no">Vazgeç</button></div>');
    $('ky-del-no').onclick = kapat;
    $('ky-del-ok').onclick = function () {
      var pin = ($('ky-delpin').value || '').trim();
      if (!/^\d{4}$/.test(pin)) { KY.toast('PIN 4 haneli olmalı', 'hata'); return; }
      KY.istek('POST', '/api/hesap/sil', { pin: pin }).then(function (r) {
        kapat(); KY.toast((r && r.mesaj) || 'Hesabınız silindi');
        setTimeout(function () { cikis(); }, 1400);
      }).catch(function (e) { KY.toast(e.message || 'Silinemedi', 'hata'); });
    };
  }

  function izinVerildi() { try { return localStorage.getItem('ky_fcm') === '1'; } catch (e) { return false; } }

  /** Menüde gösterilen kısa tanı: izin / SW / PushManager / mevcut abonelik. */
  function bildirimTani() {
    var el = $('ky-tani');
    if (!el) return;
    if (native) {
      el.textContent = 'Bildirim: ' + (ANLIK ? 'FCM hazır' : 'FCM eklentisi yok') +
        (izinVerildi() ? ' · izin verildi' : ' · izin bekliyor');
      return;
    }
    var izin = (window.Notification && Notification.permission) || 'yok';
    var sw = ('serviceWorker' in navigator) ? 'var' : 'yok';
    var pm = ('PushManager' in window) ? 'var' : 'yok';
    var satir = 'Bildirim: izin=' + izin + ' · SW=' + sw + ' · Push=' + pm;
    if (sw === 'var') {
      navigator.serviceWorker.ready.then(function (reg) {
        return reg.pushManager.getSubscription();
      }).then(function (sub) {
        el.textContent = satir + ' · abone=' + (sub ? 'var' : 'yok');
      }).catch(function () { el.textContent = satir + ' · abone=?'; });
    } else {
      el.textContent = satir;
    }
  }

  /** Web Push aboneliği kur → sunucuya cihaz olarak kaydet. */
  function pushAbone() {
    if (native && ANLIK) return fcmAbone();
    if (native) {
      return yerelIzin().then(function (ok) {
        KY.toast(ok ? 'Bildirimler açıldı ✓' : 'Bildirim izni verilmedi', !ok);
        return ok;
      });
    }
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      KY.toast('Bu tarayıcı bildirimi desteklemiyor', true); return Promise.resolve(false);
    }
    return Notification.requestPermission().then(function (izin) {
      if (izin !== 'granted') { KY.toast('Bildirim izni verilmedi', true); return false; }
      return navigator.serviceWorker.ready.then(function (reg) {
        return KY.istek('GET', '/api/cihaz').then(function (j) {
          var anahtar = j && j.vapid;
          if (!anahtar) { KY.toast('Sunucuda bildirim anahtarı yok', true); return false; }
          return reg.pushManager.getSubscription().then(function (eski) {
            if (eski) return eski;
            return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uBytes(anahtar) });
          });
        });
      }).then(function (sub) {
        if (!sub) return false;
        return KY.istek('POST', '/api/cihaz', { platform: 'web', token: JSON.stringify(sub.toJSON()) })
          .then(function () { KY.toast('Bildirimler açıldı ✓'); return true; });
      });
    }).catch(function (e) { KY.toast('Bildirim kurulamadı: ' + e.message, true); return false; });
  }

  /** Cihazı bildirim için kaydet (push yoksa sessiz kimlik kaydı). */
  function cihazKaydet() {
    var t = tok('ky_cihaz');
    if (!t) {
      t = 'web-' + (window.crypto && crypto.randomUUID
        ? crypto.randomUUID()
        : Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10));
      sakla('ky_cihaz', t);
    }
    return KY.istek('POST', '/api/cihaz', { platform: 'web', token: t }).catch(function () {});
  }

  function basla() {
    hashUygula();            // adres varsa o sekme ile aç
    cihazKaydet();
    if (atamaToken()) atamaTeklif(atamaToken());
    if (native && ANLIK) fcmAbone();     // APK: izin varsa FCM token'ı otomatik kaydolur
    yerelYoklama();
    KY.yukle();
    setInterval(function () { if (!document.hidden && !KY.S.seciliSeçim) KY.yukle(); }, 15000);
  }

  // PWA: service worker (offline kabuk + push altyapısı)
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/kurye-sw.js').catch(function () {});
  }

  document.addEventListener('DOMContentLoaded', function () {
    var ekle = $('ky-ekle');
    if (ekle) ekle.onclick = ekleSor;
    $('ky-ov').onclick = function (e) { if (e.target.id === 'ky-ov') kapat(); };
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') kapat(); });
    if (tok('ky_login') && tok('ky_pin')) {
      KY.istek('GET', '/api/oturum').then(function (s) {
        if (!s || s.role !== 'kurye') { cikis(); return; }
        KY.S.session = s;
        $('ky-login').hidden = true;
        basla();
      }).catch(function () { cikis(); });
    } else {
      // Oturum yok → tek giriş ekranı
      try { location.replace('/giris'); return; } catch (e) {}
      loginEkrani();
    }
  });
})();
