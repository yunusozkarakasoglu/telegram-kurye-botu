/* ==========================================================================
   restoran-cagir.js — TEK SAYFA "Kurye Çağır"
   Sol: yeni paket formu (bölge · ödeme · not) + HAVUZA AT / KURYEYE AT (QR)
   Sağ: bekleyen paket kartları — havuza gidince/kurye alınca KAYBOLUR
   ========================================================================== */
(function () {
  'use strict';
  var RP = window.RP;
  var esc = RP.esc;

  var KART_KEY = 'rs_cards';
  var kartlar = [];      // bekleyen kartlar: QR (kurye okutacak) — havuza atılan HEMEN kalkar
  var gonderilen = [];   // son gönderilenler: talep no + durum (havuzda → kuryede → teslim)

  function yukle() {
    try { kartlar = JSON.parse(sessionStorage.getItem(KART_KEY) || '[]'); } catch (e) { kartlar = []; }
    try { gonderilen = JSON.parse(sessionStorage.getItem('rs_sent') || '[]'); } catch (e) { gonderilen = []; }
    if (!Array.isArray(kartlar)) kartlar = [];
    if (!Array.isArray(gonderilen)) gonderilen = [];
    // sayfa yenilenince bekleyenler korunur (havuza gönderilen + QR)
  }
  function kaydet() {
    try { sessionStorage.setItem(KART_KEY, JSON.stringify(kartlar)); } catch (e) {}
    try { sessionStorage.setItem('rs_sent', JSON.stringify(gonderilen.slice(-8))); } catch (e) {}
  }
  function kid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  /* ---------------- kart çizimi ---------------- */
  function kartHTML(k) {
    var bas = '<button class="rs-x" data-sil="' + k.kid + '" title="Kartı kaldır">✕</button>' +
      '<div class="rs-region">' + esc(k.region || 'Bölge yok') + '</div>' +
      '<div class="rs-meta">' + esc(k.payment || 'Ödeme yok') + (k.note ? ' · ' + esc(k.note) : '') + '</div>';

    if (k.tip === 'qr') {
      var kalan = Math.max(0, Number(k.son || 0) - Math.floor(Date.now() / 1000));
      return '<div class="rs-card rs-qr" data-k="' + k.kid + '">' + bas +
        '<span class="rs-badge qr">KURYEYE ATILDI · QR OKUT</span>' +
        '<div class="rs-qrbox" data-buyut="' + k.kid + '"><div class="rs-qr-img" id="qi-' + k.kid + '"></div>' +
          '<div class="rs-pin">' + esc(k.kod || '----') + '</div></div>' +
        '<div class="rs-timer" id="qt-' + k.kid + '">' + sayac(kalan) + '</div>' +
        '<div class="rs-talep">Talep no: kurye okutunca atanır</div>' +
        '<div class="rs-ip"><button class="p-btn dng" data-iptal="' + k.kid + '">İptal</button></div></div>';
    }
    return '<div class="rs-card rs-havuz" data-k="' + k.kid + '">' + bas +
      '<span class="rs-badge havuz">HAVUZA GÖNDERİLİYOR</span>' +
      '<div class="rs-talep">Talep #' + esc(k.batch) + '-' + esc(k.number) + '</div>' +
      '<div class="rs-gidiyor">Havuza gidiyor…</div><div class="rs-prog"><i></i></div>' +
      '<div class="rs-ip"><button class="p-btn dng" data-iptal="' + k.kid + '">İptal</button></div></div>';
  }

  /** expires_at saniye ya da ms gelebilir → saniyeye indir. */
  function sonSaniye(v) {
    var n = Number(v || 0);
    if (!isFinite(n) || n <= 0) return Math.floor(Date.now() / 1000) + 1800;
    if (n > 1e12) n = n / 1000;            // ms
    return Math.floor(n);
  }

  function sayac(sn) {
    var m = Math.floor(sn / 60), s = sn % 60;
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  var DURUM_AD = { havuzda: 'Havuzda', kuryede: 'Kurye aldı', teslim: 'Teslim', iptal: 'İptal' };

  function cizGonderilen() {
    var kap = RP.$('rs-sent');
    if (!kap) return;
    if (!gonderilen.length) { kap.innerHTML = ''; return; }
    kap.innerHTML = '<div class="rs-sent-hd">Son gönderilenler</div>' +
      gonderilen.map(function (g) {
        return '<div class="rs-sent-row">' +
          '<b>#' + esc(g.batch) + '-' + esc(g.number) + '</b>' +
          '<span class="rs-sent-b ' + esc(g.durum) + '">' + esc(DURUM_AD[g.durum] || g.durum) + '</span>' +
          (g.kurye ? '<span class="rs-sent-k">' + esc(g.kurye) + '</span>' : '') +
          '<span class="rs-sent-t">' + esc(saatKisa(g.at)) + '</span></div>';
      }).join('');
  }

  function saatKisa(ts) {
    if (!ts) return '';
    var d = new Date(Number(ts) * 1000);
    return d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  }

  function cizKartlar() {
    var kap = RP.$('rs-grid');
    if (!kap) return;
    RP.$('rs-sayac').textContent = kartlar.length ? '(' + kartlar.length + ')' : '';
    kap.innerHTML = kartlar.length
      ? kartlar.map(kartHTML).join('')
      : '<div class="rs-empty">Henüz paket yok — yukarıdaki formdan bölge ve ödeme seçip <b>Havuza At</b> veya <b>Kuryeye At</b>.</div>';
    kartlar.forEach(function (k) {
      if (k.tip === 'qr') RP.qrBas(RP.$('qi-' + k.kid), k.qr || k.kod);
    });
    cizGonderilen();
    bagla();
  }

  /* ---------------- etkileşim ---------------- */
  function bagla() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-sil]'), function (b) {
      b.onclick = function () { kaldir(b.getAttribute('data-sil')); };
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-iptal]'), function (b) {
      b.onclick = function () { iptal(b.getAttribute('data-iptal')); };
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-buyut]'), function (el) {
      el.onclick = function () {
        var k = bul(el.getAttribute('data-buyut'));
        if (!k) return;
        RP.modal('<h2>Paket QR · ' + esc(k.kod) + '</h2><div class="rs-buyukqr" id="rs-bq"></div>' +
          '<p class="note">Kurye okutur veya 4 haneli kodu girer.</p>' +
          '<div class="acts"><button class="p-btn" id="rs-bq-kapat">Kapat</button></div>');
        RP.qrBas(RP.$('rs-bq'), k.qr || k.kod);
        RP.$('rs-bq-kapat').onclick = RP.modalKapat;
      };
    });
  }

  function bul(id) { return kartlar.filter(function (k) { return k.kid === id; })[0]; }
  function kaldir(id) { kartlar = kartlar.filter(function (k) { return k.kid !== id; }); kaydet(); cizKartlar(); }

  function iptal(id) {
    var k = bul(id);
    if (!k) return;
    RP.onay('Paketi iptal et', 'Bu paket iptal edilsin mi?', 'İptal et').then(function (evet) {
      if (!evet) return;
      var istek = k.tip === 'qr' && k.claim
      ? RP.istek('POST', '/api/restoran/atama-iptal', { claim_id: k.claim })
      : (k.pkg ? RP.istek('POST', '/api/paket/' + k.pkg + '/iptal', { reason: (RP.ayar.reasons || ['Diğer'])[0] })
        : Promise.resolve({}));
      istek.then(function () { kaldir(id); RP.toast('İptal edildi'); })
        .catch(function (e) { RP.toast(e.message || 'İptal edilemedi', 'hata'); });
    });
  }

  /* ---------------- gönderme ---------------- */
  function formDeger() {
    return {
      region: (RP.$('rs-bolge') || {}).value || '',
      payment: (RP.$('rs-odeme') || {}).value || '',
      note: ((RP.$('rs-not') || {}).value || '').trim(),
    };
  }
  function formTemizle() {
    if (RP.$('rs-bolge')) RP.$('rs-bolge').value = '';
    if (RP.$('rs-odeme')) RP.$('rs-odeme').value = '';
    if (RP.$('rs-not')) RP.$('rs-not').value = '';
  }

  function havuzaAt() {
    var f = formDeger();
    if (!f.region && !f.payment) { RP.toast('Bölge veya ödeme seçin', 'hata'); return; }
    RP.$('rs-havuz').disabled = true;
    RP.istek('POST', '/api/restoran/talep', { packages: [f] }).then(function (r) {
      RP.$('rs-havuz').disabled = false;
      var paketler = r.packages || [];
      if (!paketler.length) { RP.toast('Paket oluşmadı', 'hata'); return; }
      paketler.forEach(function (p) {
        kartlar.push({
          kid: kid(), tip: 'havuz', region: f.region, payment: f.payment, note: f.note,
          batch: r.req_no, number: p.number, pkg: p.id, durum: 'gonderiliyor',
        });
      });
      kaydet(); cizKartlar(); formTemizle();
      RP.toast('Talep #' + r.req_no + '-' + paketler[0].number + ' gönderildi');
      izle();
    }).catch(function (e) {
      RP.$('rs-havuz').disabled = false;
      if (e && (e.code === 'bakiye_yetersiz' || String(e.message || '').indexOf('Bakiye yetersiz') >= 0)) {
        bakiyeUyari(e.message);
        return;
      }
      RP.toast(e.message || 'Gönderilemedi', 'hata');
    });
  }

  /** Bakiye yetersiz: kullanıcı "Tamam" demeden kapanmayan bildirim. */
  function bakiyeUyari(mesaj) {
    RP.modal('<h2>⛔ Bakiye yetersiz</h2>' +
      '<p class="note" style="margin:0 0 10px">' + RP.esc(mesaj || 'Kredi yüklemeniz gerekiyor.') + '</p>' +
      '<p class="note" style="margin:0 0 14px">Kredi yüklemek için yöneticinize başvurun. ' +
      'Bakiye yüklendikten sonra paketi tekrar gönderebilirsiniz.</p>' +
      '<div class="acts"><button class="p-btn pri" id="rs-bak-ok">Tamam</button></div>');
    var b = RP.$('rs-bak-ok');
    if (b) b.onclick = RP.modalKapat;
  }

  function kuryeyeAt() {
    var f = formDeger();
    if (!f.region && !f.payment) { RP.toast('Bölge veya ödeme seçin', 'hata'); return; }
    RP.$('rs-kurye').disabled = true;
    RP.istek('POST', '/api/restoran/atama-ac', { region: f.region, payment: f.payment, note: f.note }).then(function (c) {
      RP.$('rs-kurye').disabled = false;
      kartlar.push({
        kid: kid(), tip: 'qr', region: f.region, payment: f.payment, note: f.note,
        claim: c.claim_id, kod: c.code, qr: c.qr_link, son: sonSaniye(c.expires_at), durum: 'bekliyor',
      });
      kaydet(); cizKartlar(); formTemizle();
      RP.toast('QR hazır · kurye okutabilir');
      izle();
    }).catch(function (e) {
      RP.$('rs-kurye').disabled = false;
      if (e && (e.code === 'bakiye_yetersiz' || String(e.message || '').indexOf('Bakiye yetersiz') >= 0)) {
        bakiyeUyari(e.message);
        return;
      }
      RP.toast(e.message || 'QR oluşturulamadı', 'hata');
    });
  }

  /* ---------------- canlı izleme ---------------- */
  var zaman = null;
  function izle() {
    if (zaman) return;
    zaman = setInterval(kontrol, 4000);
  }
  function kontrol() {
    if (!kartlar.length) { clearInterval(zaman); zaman = null; return; }
    if (document.hidden) return;

    // 1) Havuza gönderilen kartlar: paket havuzda göründüğü AN kart kalkar (talep no listeye düşer)
    var havuzaKart = kartlar.filter(function (k) { return k.tip === 'havuz' && k.pkg; });
    if (havuzaKart.length) {
      RP.istek('GET', '/api/restoran/paketlerim?filter=open').then(function (d) {
        var acik = {};
        (d.items || []).forEach(function (p) { acik[Number(p.id)] = p; });
        var degisti = false;
        havuzaKart.forEach(function (k) {
          var p = acik[Number(k.pkg)];
          var havuzda = p && !p.courier_name && !p.delivered_at && !p.cancelled_at;
          var kuryede = p && p.courier_name;
          if (!havuzda && !kuryede && !p) return;      // henüz listede yok → bekle
          kartlar = kartlar.filter(function (x) { return x.kid !== k.kid; });
          gonderilen.push({
            kid: k.kid, tip: 'havuz', batch: k.batch, number: k.number, pkg: k.pkg,
            durum: kuryede ? 'kuryede' : 'havuzda', kurye: kuryede ? p.courier_name : null,
            at: Math.floor(Date.now() / 1000),
          });
          degisti = true;
          RP.toast(kuryede
            ? 'Kurye aldı: ' + p.courier_name + ' · #' + k.batch + '-' + k.number
            : 'Talep #' + k.batch + '-' + k.number + ' havuza düştü');
        });
        if (degisti) { kaydet(); cizKartlar(); }
      }).catch(function () {});
    }

    // 2) QR kartları: kurye okuttuysa kaybolur, süresi dolduysa işaretlenir
    kartlar.filter(function (k) { return k.tip === 'qr' && k.claim; }).forEach(function (k) {
      var kalan = Math.max(0, Number(k.son || 0) - Math.floor(Date.now() / 1000));
      var el = RP.$('qt-' + k.kid);
      if (el) el.textContent = sayac(kalan);
      RP.istek('GET', '/api/restoran/atama-durum?claim_id=' + k.claim).then(function (d) {
        if (d && d.state === 'done') {
          kartlar = kartlar.filter(function (x) { return x.kid !== k.kid; });
          kaydet(); cizKartlar();
          RP.toast('Kurye QR ile aldı' + (d.courier_name ? ': ' + d.courier_name : ''));
        } else if (d && (d.state === 'cancelled' || d.state === 'expired')) {
          kartlar = kartlar.filter(function (x) { return x.kid !== k.kid; });
          kaydet(); cizKartlar();
        }
      }).catch(function () {});
    });
  }

  /* ---------------- ekran ---------------- */
  RP.gorunumler.siparis = function (hedef, alt) {
    RP.baslik('Kurye Çağır', alt || 'Paket gir → Havuza At veya Kuryeye At (QR)');
    yukle();
    var a = RP.ayar || {};
    hedef.innerHTML =
      '<div class="rs-cagir">' +
        '<div class="rs-sol">' +
          '<b class="rs-h2">Yeni Paket</b>' +
          '<label class="rs-lbl">Bölge</label><select class="rs-in" id="rs-bolge">' +
            '<option value="">Bölge seç…</option>' + (a.regions || []).map(function (b) {
              return '<option>' + esc(b) + '</option>';
            }).join('') + '</select>' +
          '<label class="rs-lbl">Ödeme</label><select class="rs-in" id="rs-odeme">' +
            '<option value="">Ödeme seç…</option>' + (a.payments || []).map(function (o) {
              return '<option>' + esc(o) + '</option>';
            }).join('') + '</select>' +
          '<label class="rs-lbl">Not (opsiyonel)</label>' +
          '<input class="rs-in" id="rs-not" maxlength="200" placeholder="Not ekle…">' +
          '<div class="rs-btnrow">' +
            '<button class="rs-big pri" id="rs-havuz">HAVUZA AT</button>' +
            '<button class="rs-big" id="rs-kurye">KURYEYE AT<br><small>QR</small></button>' +
          '</div>' +
          '<p class="rs-ipuc">Bölge veya ödeme seçip Havuza At ya da Kuryeye At. ' +
            'Havuza atılan paket <b>havuzda göründüğü an</b>, QR ise <b>kurye okutunca</b> sağ panelden kaybolur; ' +
            'talep numarası “Son gönderilenler”de kalır.</p>' +
        '</div>' +
        '<div class="rs-sag">' +
          '<div class="rs-sag-hd"><b>Eklenen Paketler <span id="rs-sayac"></span></b>' +
            '<button class="p-btn" id="rs-temizle">Temizle</button></div>' +
          '<div class="rs-grid" id="rs-grid"></div>' +
          '<div id="rs-sent" class="rs-sent"></div>' +
        '</div>' +
      '</div>';
    cizKartlar();
    izle();
    RP.$('rs-havuz').onclick = havuzaAt;
    RP.$('rs-kurye').onclick = kuryeyeAt;
    RP.$('rs-not').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); havuzaAt(); }
    });
    RP.$('rs-temizle').onclick = function () {
      if (!kartlar.length && !gonderilen.length) { RP.toast('Liste boş'); return; }
      RP.onay('Listeyi temizle', 'Liste temizlensin mi? (Havuzdaki/QR’daki paketler iptal EDİLMEZ)', 'Temizle')
        .then(function (evet) {
          if (!evet) return;
          kartlar = []; gonderilen = []; kaydet(); cizKartlar();
        });
    };
  };
})();