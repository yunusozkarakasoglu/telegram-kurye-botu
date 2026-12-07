/* ==========================================================================
   vardiya.js — Kurye vardiya sayfası (/vardiya): seçim, slotlarım, aktarımlar
   Token: localStorage.loginToken (telefon+PIN girişi) · X-Login-Token
   ========================================================================== */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var GUN = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
  var TAB = [['bos', 'Boş Slotlar'], ['benim', 'Slotlarım'], ['aktarim', 'Aktarımlar']];
  var S = { sekme: 'bos', hafta: '', durum: null, haftaVeri: null, benim: null, secili: {}, sayac: null };

  // Kurye oturumu ky_login'de tutulur (tek giriş ekranı); loginToken yalnız eski/yönetici uyumu için.
  function tok() {
    try { return localStorage.getItem('ky_login') || localStorage.getItem('loginToken') || ''; } catch (e) { return ''; }
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function toast(m, t) { if (window.UI && UI.toast) UI.toast(m, t || 'success'); }

  function istek(method, path, body) {
    var h = { 'Content-Type': 'application/json' };
    if (tok()) h['X-Login-Token'] = tok();
    return fetch(path, { method: method, headers: h, credentials: 'same-origin', body: body ? JSON.stringify(body) : undefined })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (j) {
          if (!r.ok) {
            var e = new Error(j.error || ('Hata ' + r.status)); e.status = r.status; e.code = j.code;
            throw e;
          }
          return j;
        });
      });
  }

  /* ---------------- giriş kapısı ---------------- */
  function girisKapisi(next) {
    if (tok()) { next(); return; }
    // Tek giriş ekranı kuralı: role özel login gösterilmez → /giris?next=/vardiya
    try { location.replace('/giris?next=' + encodeURIComponent('/vardiya')); return; } catch (e) {}
    $('vd-login').hidden = false;
    $('vd-login-form').onsubmit = function (ev) {
      ev.preventDefault();
      var tel = ($('vd-tel').value || '').trim();
      var pin = ($('vd-pin').value || '').trim();
      var err = $('vd-err');
      err.textContent = '';
      if (tel.replace(/\D/g, '').length < 3) { err.textContent = 'Telefon numarasını tam girin'; return; }
      if (!/^\d{4}$/.test(pin)) { err.textContent = 'PIN 4 haneli olmalı'; return; }
      $('vd-gir').disabled = true;
      istek('POST', '/api/giris', { phone: tel, pin: pin }).then(function (r) {
        $('vd-gir').disabled = false;
        if (r.role !== 'kurye') { err.textContent = 'Bu sayfa yalnız kurye hesabıyla açılır.'; return; }
        try {
          localStorage.setItem('loginToken', r.token);
          localStorage.setItem('loginTokenUser', String(r.id));
        } catch (e) {}
        $('vd-login').hidden = true;
        next();
      }).catch(function (e) {
        $('vd-gir').disabled = false;
        err.textContent = e.message || 'Giriş yapılamadı';
      });
    };
  }

  /* ---------------- yükleme ---------------- */
  function yukle() {
    return Promise.all([istek('GET', '/api/vardiya/durum'), istek('GET', '/api/vardiya/benim')]).then(function (r) {
      S.durum = r[0];
      S.benim = r[1];
      if (!S.hafta) S.hafta = S.durum.bu_hafta;
      return haftaYukle();
    }).catch(function (e) {
      if (e.status === 401 || e.status === 403) {
        try { localStorage.removeItem('loginToken'); localStorage.removeItem('loginTokenUser'); } catch (x) {}
        girisKapisi(yukle);
        return;
      }
      $('vd-govde').innerHTML = '<div class="empty">Yüklenemedi: ' + esc(e.message) + '</div>';
    });
  }
  function haftaYukle() {
    return istek('GET', '/api/vardiya/hafta?week=' + encodeURIComponent(S.hafta)).then(function (h) {
      S.haftaVeri = h;
      ciz();
    });
  }

  /* ---------------- çizim ---------------- */
  function ciz() {
    var d = S.durum;
    var cip = $('vd-durum');
    if (d.durum.vardiyada) { cip.className = 'pill g'; cip.textContent = '● vardiyada'; }
    else if (d.durum.toparlanma) { cip.className = 'pill a'; cip.textContent = '● toparlanma'; }
    else { cip.className = 'pill r'; cip.textContent = '● vardiya yok'; }
    $('vd-hafta').textContent = (S.haftaVeri && S.haftaVeri.etiket) || '—';
    $('vd-yil').textContent = S.hafta === d.bu_hafta ? 'Bu hafta' : S.hafta === d.gelecek_hafta ? 'Gelecek hafta' : '';
    $('vd-sekme').innerHTML = TAB.map(function (t) {
      var badge = t[0] === 'aktarim' ? gelenBekleyen() : 0;
      return '<button data-tab="' + t[0] + '" class="' + (S.sekme === t[0] ? 'on' : '') + '">' + t[1] +
        (badge ? ' (' + badge + ')' : '') + '</button>';
    }).join('');
    Array.prototype.forEach.call($('vd-sekme').querySelectorAll('[data-tab]'), function (b) {
      b.onclick = function () { S.sekme = b.getAttribute('data-tab'); S.secili = {}; ciz(); };
    });
    if (S.sekme === 'bos') cizBos();
    else if (S.sekme === 'benim') cizBenim();
    else cizAktarim();
    cizBar();
  }

  function seciliIdler() { return Object.keys(S.secili).filter(function (k) { return S.secili[k]; }).map(Number); }

  function saatler(gun) {
    var s = (S.durum.saatler || []).filter(function (x) { return Number(x.day) === Number(gun); })[0];
    return s ? s.open + '–' + s.close : '';
  }

  function cizBos() {
    var h = S.haftaVeri;
    if (!h || h.gizli) {
      $('vd-govde').innerHTML = '<div class="empty">Bu hafta henüz yayınlanmadı.<br>Yönetici yayınlayınca slotlar görünür.</div>';
      return;
    }
    var acik = (S.durum.secim_acik || {})[S.hafta === S.durum.bu_hafta ? 'bu' : 'gelecek'];
    if (!acik) {
      $('vd-govde').innerHTML = '<div class="empty">Bu hafta için seçim kapalı.<br>' +
        'Gelecek hafta yalnız Cumartesi–Pazar seçilebilir.</div>';
      return;
    }
    var html = '';
    h.gunler.forEach(function (g) {
      var uygun = (g.slotlar || []).filter(function (s) { return !s.benim && (s.kalan > 0 || s.bekliyorum); });
      if (!uygun.length) return;
      html += '<div class="card"><div class="gun"><div class="ad"><b>' + GUN[g.day] + '</b><small>' + esc(g.tarih) + '</small></div>' +
        '<div class="hours">' + uygun.map(function (s) {
          if (s.kalan > 0) {
            return '<button class="slot' + (S.secili[s.id] ? ' sel' : '') + '" data-bos="' + s.id + '">' +
              s.start + '<span class="k">·' + s.kalan + ' yer</span></button>';
          }
          // dolu saat: bekleme listesi
          return '<button class="slot dolu' + (s.bekliyorum ? ' bek' : '') + '" data-bekle="' + s.id + '"' +
            ' data-bekliyorum="' + (s.bekliyorum ? '1' : '0') + '"' + (s.bekliyorum ? ' disabled' : '') + '>' +
            s.start + '<span class="k">· ' + (s.bekliyorum ? 'haber verilecek' : 'dolu 🔔') + '</span></button>';
        }).join('') + '</div></div></div>';
    });
    $('vd-govde').innerHTML = html || '<div class="empty">Bu hafta açık slot yok.</div>';
    $('vd-not').textContent = 'Seçtiğin saatler onaydan sonra vardiyana eklenir. ' +
      'Dolu saatte 🔔 simgesine dokunursan yer açılınca haber verilir.';
    Array.prototype.forEach.call(document.querySelectorAll('[data-bos]'), function (b) {
      b.onclick = function () {
        var id = Number(b.getAttribute('data-bos'));
        if (S.secili[id]) delete S.secili[id]; else S.secili[id] = true;
        ciz();
      };
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-bekle]'), function (b) {
      b.onclick = function () {
        var id = Number(b.getAttribute('data-bekle'));
        if (b.getAttribute('data-bekliyorum') === '1') return;
        istek('POST', '/api/vardiya/bekle', { slot: [id] }).then(function (r) {
          if ((r.eklenen || []).length) toast('Yer açılınca haber vereceğiz');
          else toast(((r.hatalar || [{}])[0] || {}).mesaj || 'Eklenemedi', 'error');
          yukle();
        }).catch(function (e) { toast(e.message, 'error'); });
      };
    });
  }

  function cizBenim() {
    var liste = (S.benim.slotlar || []).filter(function (s) { return s.week_start === S.hafta; });
    if (!liste.length) {
      $('vd-govde').innerHTML = '<div class="empty">Bu hafta vardiyan yok.<br>“Boş Slotlar” sekmesinden saat seçebilirsin.</div>';
      return;
    }
    $('vd-govde').innerHTML = liste.map(function (s) {
      var gm = s.gelmedi;
      return '<div class="satir' + (S.secili[s.id] ? ' sel' : '') + '" data-mine="' + s.id + '">' +
        '<div class="m"><b>' + GUN[s.day] + ' ' + esc(s.tarih) + '</b><small>' + s.start + '–' + s.bitis + '</small></div>' +
        (gm ? '<span class="pill r">gelmedi</span>' : '<span class="pill g">onaylı</span>') + '</div>';
    }).join('');
    $('vd-not').textContent = S.durum.aktarim_dk
      ? 'Aktarım yalnız vardiya başlangıcından ' + Math.round(S.durum.aktarim_dk / 60) + ' saat öncesine kadar yapılabilir.'
      : '';
    Array.prototype.forEach.call(document.querySelectorAll('[data-mine]'), function (r) {
      r.onclick = function () {
        var id = Number(r.getAttribute('data-mine'));
        if (S.secili[id]) delete S.secili[id]; else S.secili[id] = true;
        ciz();
      };
    });
  }

  function gelenBekleyen() {
    return (S.benim && S.benim.aktarimlar ? S.benim.aktarimlar : []).filter(function (t) {
      return t.durum === 'bekliyor' && Number(t.to) === Number(localStorage.getItem('loginTokenUser'));
    }).length;
  }

  function cizAktarim() {
    var ben = Number(localStorage.getItem('loginTokenUser') || 0);
    var a = (S.benim.aktarimlar || []);
    var gelen = a.filter(function (t) { return Number(t.to) === ben; });
    var giden = a.filter(function (t) { return Number(t.from) === ben; });
    var h = '';
    h += '<div class="card"><b>Gelen talepler</b>' + (gelen.length ? gelen.map(function (t) {
      return '<div class="satir"><div class="m"><b>' + esc(t.from_name) + ' → sen</b><small>' +
        esc(t.tarih) + ' · ' + t.start + '</small></div>' +
        (t.durum === 'bekliyor'
          ? '<button class="pri" data-onay="' + t.id + '">Onayla</button>'
          : '<span class="pill">' + esc(t.durum) + '</span>') + '</div>';
    }).join('') : '<p class="note">Bekleyen talep yok.</p>') + '</div>';
    h += '<div class="card"><b>Gönderdiklerim</b>' + (giden.length ? giden.map(function (t) {
      return '<div class="satir"><div class="m"><b>sen → ' + esc(t.to_name) + '</b><small>' +
        esc(t.tarih) + ' · ' + t.start + '</small></div>' +
        (t.durum === 'bekliyor'
          ? '<button data-geri="' + t.id + '">Geri çek</button>'
          : '<span class="pill">' + esc(t.durum) + '</span>') + '</div>';
    }).join('') : '<p class="note">Gönderilmiş teklif yok.</p>') + '</div>';
    h += '<div class="card"><b>Havuza bırakılanlar</b>' + ((S.benim.havuz || []).length ? S.benim.havuz.map(function (x) {
      return '<div class="satir"><div class="m"><b>' + esc(x.tarih) + ' · ' + x.start + '</b>' +
        '<small>' + esc(x.from_name) + ' bıraktı</small></div><span class="pill">havuz</span></div>';
    }).join('') : '<p class="note">Havuzda saat yok.</p>') + '</div>';
    $('vd-govde').innerHTML = h;
    $('vd-not').textContent = '';
    Array.prototype.forEach.call(document.querySelectorAll('[data-onay]'), function (b) {
      b.onclick = function () { onayEkrani(Number(b.getAttribute('data-onay'))); };
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-geri]'), function (b) {
      b.onclick = function () {
        istek('POST', '/api/vardiya/aktarim/geri-cek', { id: Number(b.getAttribute('data-geri')) })
          .then(function () { toast('Teklif geri çekildi'); yukle(); })
          .catch(function (e) { toast(e.message, 'error'); });
      };
    });
  }

  /* ---------------- alt çubuk + işlem ---------------- */
  function cizBar() {
    var n = seciliIdler().length;
    var bar = $('vd-bar');
    bar.hidden = !n || S.sekme === 'aktarim';
    $('vd-sayi').textContent = n + ' saat seçildi';
    $('vd-temizle').onclick = function () { S.secili = {}; ciz(); };
    $('vd-islem').onclick = function () { if (S.sekme === 'bos') secimiEkle(); else islemSheet(); };
  }

  function secimiEkle() {
    var ids = seciliIdler();
    istek('POST', '/api/vardiya/tut', { slot: ids }).then(function (r) {
      var tutulan = r.tutulan || [];
      var dolan = r.dolan || [];
      var atlanan = r.atlanan || [];
      if (!tutulan.length) {
        toast('Seçilen saatler doldu · başka saat seç', 'error');
        S.secili = {}; yukle(); return;
      }
      rezervasyon(tutulan, dolan, atlanan, Number(r.son || 0), Number(r.hold_dk || 3));
    }).catch(function (e) { toast(e.message, 'error'); });
  }

  /** Onay ekranı: saatler TTL boyunca kurye için ayrılır (diğerleri dolu görür). */
  function rezervasyon(ids, dolan, atlanan, son, dk) {
    var kalan = Math.max(0, Math.round(son - Date.now() / 1000));
    function mmss(sn) {
      return String(Math.floor(sn / 60)).padStart(2, '0') + ':' + String(sn % 60).padStart(2, '0');
    }
    function satirlar() {
      return ids.map(function (id) { return '<div class="satir"><div class="m"><b>' + esc(saatAdi(id)) + '</b>' +
        '<small>senin için ayrıldı</small></div><span class="pill g">kilitli</span></div>'; }).join('');
    }
    var uyari = '';
    if (dolan.length) uyari += '<p class="note" style="color:var(--amber)">' + dolan.length + ' saat doldu, alınamadı: ' +
      dolan.map(function (id) { return esc(saatAdi(id)); }).join(', ') + '</p>';
    if (atlanan.length) uyari += '<p class="note">' + atlanan.length + ' saat atlandı (yayın/kota).</p>';
    sheet('<h2>' + ids.length + ' saat ayrıldı</h2>' +
      '<p>Süre biterse kilit kendiliğinden kalkar ve saatler başkalarına açılır.</p>' +
      '<div class="cnt" id="rz-cnt">' + mmss(kalan) + '</div>' +
      satirlar() + uyari +
      '<div class="acts"><button class="pri" id="rz-ok">Onayla</button><button id="rz-no">Vazgeç</button></div>');
    var zaman = setInterval(function () {
      kalan -= 1;
      var el = $('rz-cnt');
      if (el) el.textContent = mmss(Math.max(0, kalan));
      if (kalan <= 0) {
        clearInterval(zaman); kapat(); toast('Süre doldu · saatler bırakıldı', 'error'); yukle();
      }
    }, 1000);
    $('rz-no').onclick = function () {
      clearInterval(zaman);
      istek('POST', '/api/vardiya/hold-birak', { slot: ids }).then(function () {
        kapat(); S.secili = {}; toast('Seçim bırakıldı'); yukle();
      }).catch(function () { kapat(); yukle(); });
    };
    $('rz-ok').onclick = function () {
      clearInterval(zaman);
      istek('POST', '/api/vardiya/onayla', { slot: ids }).then(function (r) {
        kapat(); S.secili = {};
        var n = (r.eklenen || []).length;
        var a = (r.atlanan || []).length;
        toast(n + ' saat eklendi' + (a ? ' · ' + a + ' atlandı (doldu)' : ''));
        yukle();
      }).catch(function (e) { toast(e.message, 'error'); yukle(); });
    };
  }

  function islemSheet() {
    var ids = seciliIdler();
    sheet('<h2>' + ids.length + ' saat için işlem</h2><p>İptal etmek veya başka kuryeye aktarmak için seç.</p>' +
      '<div class="acts" style="flex-direction:column">' +
      '<button id="is-iptal">İptal et</button><button id="is-havuz">Havuza bırak</button>' +
      '<button class="pri" id="is-aktar">Kuryeye aktar</button><button id="is-no">Vazgeç</button></div>');
    $('is-no').onclick = kapat;
    $('is-iptal').onclick = function () { birak(ids, false); };
    $('is-havuz').onclick = function () { birak(ids, true); };
    $('is-aktar').onclick = function () { kuryeSec(ids); };
  }

  function birak(ids, havuz) {
    onay('Onay', ids.length + ' saat ' + (havuz ? 'havuza bırakılsın' : 'iptal edilsin') + ' mi?', 'Onayla')
      .then(function (evet) {
        if (!evet) return;
        istek('POST', '/api/vardiya/birak', { slot: ids, havuz: havuz }).then(function (r) {
          kapat(); S.secili = {};
          toast((r.birakilan || []).length + ' saat ' + (havuz ? 'havuza bırakıldı' : 'iptal edildi'));
          yukle();
        }).catch(function (e) { toast(e.message, 'error'); });
      });
  }

  /** Uygulama içi onay (tarayıcı confirm YOK). */
  function onay(baslik, metin, etiket) {
    return new Promise(function (resolve) {
      sheet('<h2>' + esc(baslik) + '</h2><p style="white-space:pre-wrap">' + esc(metin) + '</p>' +
        '<div class="acts"><button class="pri" id="on-yes">' + esc(etiket || 'Onayla') + '</button>' +
        '<button id="on-no">Vazgeç</button></div>');
      var bitti = false;
      function bitir(v) { if (bitti) return; bitti = true; kapat(); resolve(v); }
      $('on-yes').onclick = function () { bitir(true); };
      $('on-no').onclick = function () { bitir(false); };
    });
  }

  function kuryeSec(ids) {
    istek('GET', '/api/vardiya/aktarim/kuryeler?slot=' + ids[0]).then(function (r) {
      var liste = r.kuryeler || [];
      if (!liste.length) { toast('Aktarılabilecek kurye yok', 'error'); return; }
      sheet('<h2>Kuryeye aktar</h2><p>Teklif 15 dakika geçerli. Alıcı kabul ederse saatler ona geçer.</p>' +
        '<div class="chips">' + liste.map(function (k) {
          return '<button data-k="' + k.id + '">' + esc(k.name) + '</button>';
        }).join('') + '</div><div class="acts"><button id="ak-no">Vazgeç</button></div>');
      $('ak-no').onclick = kapat;
      Array.prototype.forEach.call(document.querySelectorAll('[data-k]'), function (b) {
        b.onclick = function () {
          istek('POST', '/api/vardiya/aktarim', { slot: ids, to: Number(b.getAttribute('data-k')) }).then(function (x) {
            kapat(); S.secili = {};
            var t = (x.teklifler || []).length;
            var h = (x.hatalar || []);
            toast(t + ' teklif gönderildi' + (h.length ? ' · ' + h.length + ' aktarılamadı' : ''));
            yukle();
          }).catch(function (e) { toast(e.message, 'error'); });
        };
      });
    }).catch(function (e) { toast(e.message, 'error'); });
  }

  /* ---------------- alıcı onay ekranı ---------------- */
  function onayEkrani(id) {
    var t = (S.benim.aktarimlar || []).filter(function (x) { return Number(x.id) === Number(id); })[0];
    if (!t) return;
    var kalan = Number(t.kalan_sn || 0);
    function minsec(sn) {
      return String(Math.floor(sn / 60)).padStart(2, '0') + ':' + String(sn % 60).padStart(2, '0');
    }
    function html() {
      return '<h2>Aktarım talebi</h2><p>' + esc(t.from_name) + ' sana vardiya önerdi</p>' +
        '<p style="color:var(--tx);font-size:13px">' + esc(t.tarih) + ' · ' + t.start + '</p>' +
        '<div class="cnt" id="sh-cnt">' + minsec(kalan) + '</div>' +
        '<div class="acts"><button class="pri" id="sh-kabul">Kabul et</button>' +
        '<button class="dng" id="sh-red">Reddet</button></div>';
    }
    sheet(html());
    var zaman = setInterval(function () {
      kalan -= 1;
      var el = $('sh-cnt');
      if (el) el.textContent = minsec(Math.max(0, kalan));
      if (kalan <= 0) { clearInterval(zaman); kapat(); toast('Süre doldu · talep kapandı', 'error'); yukle(); }
    }, 1000);
    $('sh-kabul').onclick = function () {
      clearInterval(zaman);
      istek('POST', '/api/vardiya/aktarim/karar', { id: id, kabul: true })
        .then(function () { kapat(); toast('Aktarım kabul edildi'); yukle(); })
        .catch(function (e) { toast(e.message, 'error'); });
    };
    $('sh-red').onclick = function () {
      clearInterval(zaman);
      istek('POST', '/api/vardiya/aktarim/karar', { id: id, kabul: false })
        .then(function () { kapat(); toast('Teklif reddedildi'); yukle(); })
        .catch(function (e) { toast(e.message, 'error'); });
    };
  }

  /* ---------------- yardımcılar ---------------- */
  function saatAdi(id) {
    var ad = '';
    ((S.haftaVeri && S.haftaVeri.gunler) || []).forEach(function (g) {
      (g.slotlar || []).forEach(function (s) { if (Number(s.id) === Number(id)) ad = GUN[g.day] + ' ' + s.start; });
    });
    if (!ad) {
      (S.benim.slotlar || []).forEach(function (s) {
        if (Number(s.id) === Number(id)) ad = s.tarih + ' ' + s.start;
      });
    }
    return ad || ('#' + id);
  }
  function sheet(html) { $('vd-sh').innerHTML = html; $('vd-ov').hidden = false; }
  function kapat() { $('vd-ov').hidden = true; $('vd-sh').innerHTML = ''; }

  /* ---------------- başlat ---------------- */
  /** Uygulamaya dön: Mini App ana sayfası (history'de aynı sayfa kalmasın diye replace). */
  function geriDon() {
    location.replace('/');
  }

  function basla() {
    var geri = $('vd-geri');
    if (geri) geri.onclick = geriDon;
    // Telegram geri tuşu (Android) → aynı davranış
    var tg = window.Telegram && window.Telegram.WebApp;
    if (tg && tg.BackButton) {
      try { tg.BackButton.show(); tg.BackButton.onClick(geriDon); } catch (e) {}
    }
    $('vd-ov').onclick = function (e) { if (e.target.id === 'vd-ov') kapat(); };
    $('vd-onceki').onclick = function () {
      if (S.hafta === S.durum.gelecek_hafta) { S.hafta = S.durum.bu_hafta; S.secili = {}; yukle(); }
    };
    $('vd-sonraki').onclick = function () {
      if (S.hafta === S.durum.bu_hafta) { S.hafta = S.durum.gelecek_hafta; S.secili = {}; yukle(); }
    };
    yukle();
    setInterval(function () { if (tok() && !document.hidden) yukle(); }, 45000);
  }

  girisKapisi(basla);
})();