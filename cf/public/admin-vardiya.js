/* ==========================================================================
   admin-vardiya.js — Panel · Vardiyalar (yönetici editörü)
   Slot = 1 saatlik hücre · gün × saat ızgarası · çalışma saatleri · yayın
   ========================================================================== */
(function () {
  'use strict';
  var UI, esc, $;
  var S = { week: '', veri: null, ayar: null };
  var GUN = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
  var AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];

  function dk(s) { var p = String(s || '0:0').split(':'); return (Number(p[0]) || 0) * 60 + (Number(p[1]) || 0); }
  function saatYaz(m) {
    var x = ((m % 1440) + 1440) % 1440;
    return String(Math.floor(x / 60)).padStart(2, '0') + ':' + String(x % 60).padStart(2, '0');
  }
  function isoEkle(iso, n) { var d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function haftaEtiket(ws) {
    var a = new Date(ws + 'T00:00:00Z');
    var b = new Date(isoEkle(ws, 6) + 'T00:00:00Z');
    var ay = function (d) { return AYLAR[d.getUTCMonth()]; };
    if (a.getUTCMonth() !== b.getUTCMonth()) {
      return a.getUTCDate() + ' ' + ay(a) + '–' + b.getUTCDate() + ' ' + ay(b);
    }
    return a.getUTCDate() + '–' + b.getUTCDate() + ' ' + ay(a);
  }
  function gear(html) { UI.openSheet(html); }
  /** Panel istekleri için kimlik başlıkları (admin-login token). */
  function tokenBasliklari() {
    var h = { 'Content-Type': 'application/json' };
    try {
      var t = localStorage.getItem('loginToken');
      if (t) h['X-Login-Token'] = t;
      var p = localStorage.getItem('pinToken');
      if (p) h['X-Pin-Token'] = p;
    } catch (e) {}
    return h;
  }

  /* ---------------- gün/saat kolonları ---------------- */
  function pencerede(s, start) {
    var b = dk(start);
    return dk(s.close) <= dk(s.open) ? b >= dk(s.open) || b < dk(s.close) : b >= dk(s.open) && b < dk(s.close);
  }
  function kolonlar() {
    var set = new Set();
    (S.veri.saatler || []).forEach(function (s) {
      var b = dk(s.open), e = dk(s.close);
      var toplam = e > b ? e - b : e + 1440 - b;
      for (var k = 0; k < toplam; k += 60) set.add((b + k) % 1440);
    });
    return Array.from(set).sort(function (a, b) { return a - b; });
  }

  /* ---------------- ızgara ---------------- */
  function gridHtml() {
    var kol = kolonlar();
    if (!kol.length) return '<div class="empty">Çalışma saati tanımlı değil</div>';
    var h = '<div class="tw vgrid-wrap"><table class="p-tbl vgrid"><thead><tr><th class="vday">Gün</th>' +
      kol.map(function (m) { return '<th class="vsaat">' + saatYaz(m) + '</th>'; }).join('') + '</tr></thead><tbody>';
    S.veri.gunler.forEach(function (g) {
      var saat = (S.veri.saatler || []).find(function (s) { return Number(s.day) === Number(g.day); }) || {};
      h += '<tr><td class="vday"><b>' + GUN[g.day] + '</b><small>' + esc(g.tarih) + '</small>' +
        '<button class="vkop" data-gun-kopya="' + g.day + '" title="Günü kopyala">⧉</button></td>';
      kol.forEach(function (m) {
        var start = saatYaz(m);
        var slot = (g.slotlar || []).filter(function (s) { return s.start === start; })[0];
        if (!pencerede(saat, start)) { h += '<td class="vh hoff">·</td>'; return; }
        if (!slot) {
          h += '<td class="vh hempty" data-ekle-gun="' + g.day + '" data-ekle-saat="' + start + '" title="Slot ekle">–</td>';
          return;
        }
        var sinif = slot.dolu >= slot.kapasite ? 'vfull' : slot.dolu > 0 ? 'vpart' : 'vbos';
        var gm = (slot.kuryeler || []).filter(function (k) { return k.gelmedi; });
        var ipucu = (slot.kuryeler || []).map(function (k) {
          return k.name + (k.gelmedi ? ' (gelmedi)' : '');
        }).join(', ') || 'Boş';
        h += '<td class="vh ' + sinif + (gm.length ? ' vno' : '') + '" data-slot="' + slot.id + '" title="' + esc(ipucu) + '">' +
          slot.dolu + '/' + slot.kapasite + (gm.length ? '<i class="vnoi">!</i>' : '') +
          (slot.bekleyen ? '<i class="vbk" title="' + slot.bekleyen + ' bekliyor">🔔</i>' : '') + '</td>';
      });
      h += '</tr>';
    });
    return h + '</tbody></table></div>';
  }

  function bosSlotlar() {
    var liste = [];
    (S.veri.gunler || []).forEach(function (g) {
      (g.slotlar || []).forEach(function (s) {
        if (s.kalan > 0) liste.push({ gun: GUN[g.day], tarih: g.tarih, start: s.start, bitis: s.bitis, kalan: s.kalan, id: s.id });
      });
    });
    if (!liste.length) return '<p class="note">Boş kapasite yok — tüm saatler dolu.</p>';
    return '<div class="vlist">' + liste.slice(0, 40).map(function (x) {
      return '<button class="vrow" data-slot="' + x.id + '"><b>' + x.gun + ' ' + x.tarih + '</b>' +
        '<span>' + x.start + '–' + x.bitis + '</span><em>' + x.kalan + ' boş</em></button>';
    }).join('') + (liste.length > 40 ? '<p class="note">+' + (liste.length - 40) + ' saat daha</p>' : '') + '</div>';
  }

  /* ---------------- ekran ---------------- */
  function ciz(panel, head, mesaj) {
    var v = S.veri;
    var o = v.ozet || {};
    head('Vardiyalar', 'Çalışma saatleri · slotlar · yayın');
    var yayinCip = v.yayin ? '<span class="p-badge g">Yayınlandı</span>' : '<span class="p-badge">Taslak</span>';
    panel(
      '<div class="vtoolbar">' +
        '<button class="p-btn" data-hafta="-1" title="Önceki hafta">‹</button>' +
        '<b class="vkbas">' + esc(v.etiket) + '</b>' +
        '<span class="p-badge">' + (v.no || '') + '. Hafta</span>' +
        '<button class="p-btn" data-hafta="1" title="Sonraki hafta">›</button>' +
        '<button class="p-btn" data-hafta="0">Bu hafta</button>' +
        '<span class="sp"></span>' + yayinCip +
        '<button class="p-btn ' + (v.yayin ? '' : 'pri') + '" id="v-yayin">' + (v.yayin ? 'Taslağa al' : 'Yayınla') + '</button>' +
      '</div>' +
      '<div class="vozet">' + esc(v.etiket) + ' · <b>' + (o.slot || 0) + ' slot</b> · <b>' + (o.bos || 0) +
        ' boş kapasite</b> · <b>' + (o.dolu || 0) + ' kurye</b>' +
        (o.gelmedi ? ' · <b class="vnow">' + o.gelmedi + ' gelmedi</b>' : '') + (mesaj ? ' · <span class="vok">' + esc(mesaj) + '</span>' : '') + '</div>' +
      '<div class="vtoolbar">' +
        '<button class="p-btn pri" id="v-ekle">+ Slot ekle</button>' +
        '<button class="p-btn" id="v-saatler">Çalışma saatleri</button>' +
        '<button class="p-btn" id="v-kopya">Haftayı kopyala</button>' +
        '<button class="p-btn" id="v-yapistir" ' + (pano() ? '' : 'disabled') + '>Yapıştır (' + (pano() ? pano().etiket : 'pano boş') + ')</button>' +
        '<button class="p-btn dng" id="v-temizle">Temizle</button>' +
      '</div>' +
      gridHtml() +
      '<div class="sh-title" style="margin-top:14px"><h3>BOŞ SLOTLAR</h3></div>' + bosSlotlar() +
      '<p class="note">Tablo çalışma saatlerinden beslenir. <b>–</b> boş saat: tıkla → o saate slot ekle. ' +
      '<b>dolu/kapasite</b> yazan hücre: tıkla → düzenle. Slot = 1 saatlik hücre (blok yoktur).</p>'
    );
    bagla(panel, head);
  }

  function bagla(panel, head) {
    Array.prototype.forEach.call(document.querySelectorAll('[data-hafta]'), function (b) {
      b.onclick = function () {
        var f = Number(b.getAttribute('data-hafta'));
        S.week = f === 0 ? S.veri.bu_hafta : isoEkle(S.week, f * 7);
        yukle(panel, head);
      };
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-slot]'), function (c) {
      c.onclick = function () { slotDuzenle(Number(c.getAttribute('data-slot')), panel, head); };
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-ekle-gun]'), function (c) {
      c.onclick = function () { slotEkleSheet(panel, head, Number(c.getAttribute('data-ekle-gun')), c.getAttribute('data-ekle-saat')); };
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-gun-kopya]'), function (b) {
      b.onclick = function (e) { e.stopPropagation(); gunKopyaSheet(panel, head, Number(b.getAttribute('data-gun-kopya'))); };
    });
    var y = document.getElementById('v-yayin');
    if (y) y.onclick = function () {
      API.yonetim('vardiyaYayin', { week: S.week, yayin: !S.veri.yayin }).then(function () {
        UI.closeSheet(); UI.toast(S.veri.yayin ? 'Taslağa alındı' : 'Hafta yayınlandı', 'success'); yukle(panel, head);
      }).catch(hata);
    };
    document.getElementById('v-ekle').onclick = function () { slotEkleSheet(panel, head); };
    document.getElementById('v-saatler').onclick = function () { saatlerSheet(panel, head); };
    document.getElementById('v-kopya').onclick = function () {
      panoYaz(S.week, S.veri.etiket, (S.veri.ozet || {}).slot || 0);
      UI.toast('Hafta panoya alındı', 'success');
      yukle(panel, head);
    };
    var ya = document.getElementById('v-yapistir');
    if (ya) ya.onclick = function () {
      var p = pano();
      if (!p) return;
      UI.onay('Haftayı yapıştır', '“' + p.etiket + '” haftası bu haftaya yapıştırılsın mı?\nMevcut slotlar silinir, kurye atamaları temizlenir.', 'Yapıştır')
        .then(function (evet) {
          if (!evet) return;
          API.yonetim('vardiyaHaftaKopya', { kaynak: p.week, hedef: S.week }).then(function (r) {
            UI.toast((r.kopyalanan || 0) + ' slot yapıştırıldı', 'success'); yukle(panel, head, (r.kopyalanan || 0) + ' slot yapıştırıldı');
          }).catch(hata);
        });
    };
    document.getElementById('v-temizle').onclick = function () {
      UI.onay('Haftayı temizle', 'Bu haftanın tüm slotları, kurye atamaları ve bekleyen aktarımları silinsin mi?', 'Temizle')
        .then(function (evet) {
          if (!evet) return;
          API.yonetim('vardiyaHaftaTemizle', { week: S.week }).then(function (r) {
            UI.toast((r.silinen || 0) + ' slot silindi', 'success'); yukle(panel, head, (r.silinen || 0) + ' slot silindi');
          }).catch(hata);
        });
    };
  }

  /* ---------------- slot ekle ---------------- */
  function slotEkleSheet(panel, head, gun, saat) {
    var secili = gun == null ? [0, 1, 2, 3, 4] : [gun];
    var mod = gun == null ? 'hafta-ici' : 'manuel';
    var bas = saat || '09:00';
    var bit = saat ? saatYaz(dk(saat) + 60) : '12:00';
    var kap = 1;
    var ctx = { panel: panel, head: head };
    function html() {
      return '<h2>Slot ekle</h2>' +
        '<p class="note">Her saat ayrı hücre olur; var olan saatin kapasitesi güncellenir.</p>' +
        '<div class="fld"><label>Günler</label><div class="seg four">' +
          [['hafta-ici', 'Hafta içi'], ['hafta-sonu', 'Hafta sonu'], ['tumu', 'Tümü'], ['manuel', 'Manuel']]
            .map(function (x) {
              return '<button data-set="' + x[0] + '" class="' + (mod === x[0] ? 'on' : '') + '">' + x[1] + '</button>';
            }).join('') + '</div>' +
        '<div class="seg seven" style="margin-top:6px">' + GUN.map(function (g, i) {
          return '<button data-g="' + i + '" class="' + (secili.indexOf(i) >= 0 ? 'on' : '') + '">' + g + '</button>';
        }).join('') + '</div></div>' +
        '<div class="fld"><label>Başlangıç (tam saat)</label>' + saatSecici('bas', bas) + '</div>' +
        '<div class="fld"><label>Bitiş (tam saat)</label>' + saatSecici('bit', bit, true) + '</div>' +
        '<div class="fld"><label>Saat başına slot adedi</label><div class="stepper"><button data-n="-1">−</button>' +
        '<b id="vk">' + kap + '</b><button data-n="1">+</button></div></div>' +
        '<p class="note" id="voz">' + ozetMetin() + '</p>' +
        '<div class="acts"><button class="p" id="v-ekle-ok">Ekle</button><button id="v-ekle-no">Vazgeç</button></div>';
    }
    function ozetMetin() {
      var adet = sayiSaat();
      return secili.length + ' gün × ' + adet + ' saat · her saatte ' + kap + ' slot';
    }
    function sayiSaat() {
      var b = dk(bas), e = dk(bit);
      var t = e === b ? 0 : e > b ? e - b : e + 1440 - b;
      return Math.max(0, Math.floor(t / 60));
    }
    function cizSheet() {
      gear(html());
      Array.prototype.forEach.call(document.querySelectorAll('[data-set]'), function (b) {
        b.onclick = function () {
          var t = b.getAttribute('data-set');
          mod = t;
          secili = t === 'hafta-ici' ? [0, 1, 2, 3, 4]
            : t === 'hafta-sonu' ? [5, 6]
              : t === 'tumu' ? [0, 1, 2, 3, 4, 5, 6] : secili;
          cizSheet();
        };
      });
      Array.prototype.forEach.call(document.querySelectorAll('[data-g]'), function (b) {
        b.onclick = function () {
          var i = Number(b.getAttribute('data-g'));
          var y = secili.indexOf(i);
          if (y >= 0) secili.splice(y, 1); else secili.push(i);
          mod = 'manuel';
          cizSheet();
        };
      });
      Array.prototype.forEach.call(document.querySelectorAll('[data-n]'), function (b) {
        b.onclick = function () {
          kap = Math.min(20, Math.max(1, kap + Number(b.getAttribute('data-n'))));
          cizSheet();
        };
      });
      ['bas', 'bit'].forEach(function (alan) {
        var sel = document.getElementById('vs-' + alan);
        if (sel) sel.onchange = function () {
          var v = sel.value;
          if (alan === 'bas') bas = v; else bit = v;
          cizSheet();
        };
      });
      document.getElementById('v-ekle-no').onclick = function () { UI.closeSheet(); };
      document.getElementById('v-ekle-ok').onclick = function () {
        if (!secili.length) { UI.toast('Gün seçin', 'error'); return; }
        if (sayiSaat() < 1) { UI.toast('Bitiş başlangıçtan farklı olmalı', 'error'); return; }
        API.yonetim('vardiyaSlotEkle', {
          week: S.week, days: secili, bas: bas, bit: bit, kapasite: kap,
        }).then(function (r) {
          UI.closeSheet();
          var m = (r.eklendi || 0) + ' saat eklendi';
          if (r.guncellendi) m += ' · ' + r.guncellendi + ' güncellendi';
          if (r.atlandi) m += ' · ' + r.atlandi + ' atlandı';
          UI.toast(m, 'success');
          yukle(ctx.panel, ctx.head, m);
        }).catch(hata);
      };
    }
    cizSheet();
  }

  /** Saat seçici — YALNIZ tam saat (09:00, 10:00 …). Bitiş için 24:00 seçeneği. */
  function saatSecici(id, deger, bitisMi) {
    var opts = [];
    for (var h = 0; h < 24; h++) {
      var v = String(h).padStart(2, '0') + ':00';
      opts.push('<option value="' + v + '"' + (v === deger ? ' selected' : '') + '>' + v + '</option>');
    }
    if (bitisMi) {
      opts.push('<option value="24:00"' + (deger === '24:00' ? ' selected' : '') + '>24:00 (gece yarısı)</option>');
    }
    return '<select class="p-in" id="vs-' + id + '">' + opts.join('') + '</select>';
  }

  /* ---------------- slot düzenle ---------------- */
  function slotDuzenle(id, panel, head) {
    var slot = null, gun = null;
    (S.veri.gunler || []).forEach(function (g) {
      (g.slotlar || []).forEach(function (s) { if (Number(s.id) === Number(id)) { slot = s; gun = g; } });
    });
    if (!slot) return;
    var kap = slot.kapasite, day = Number(gun.day), start = slot.start;
    function html() {
      var dolu = slot.kuryeler || [];
      return '<h2>' + GUN[day] + ' ' + esc(gun.tarih) + ' · ' + start + '–' + slot.bitis + '</h2>' +
        '<div class="fld"><label>Gün</label><div class="seg seven">' + GUN.map(function (g, i) {
          return '<button data-d="' + i + '" class="' + (day === i ? 'on' : '') + '">' + g + '</button>';
        }).join('') + '</div></div>' +
        '<div class="fld"><label>Saat (1 saatlik hücre · tam saat)</label>' + saatSecici('start', start) + '</div>' +
        '<div class="fld"><label>Bu saatte çalışabilecek kurye sayısı</label><div class="stepper">' +
        '<button data-n="-1">−</button><b id="vk">' + kap + '</b><button data-n="1">+</button></div></div>' +
        '<div class="fld"><label>Kim seçti (' + dolu.length + '/' + slot.kapasite + ')</label>' +
        (dolu.length ? '<div class="vkimler">' + dolu.map(function (k) {
          return '<div class="vkim"><span class="p-badge ' + (k.gelmedi ? 'r' : 'g') + '">' + esc(k.name) +
            (k.gelmedi ? ' · gelmedi' : '') + '</span>' +
            '<button class="p-btn vgel" data-gelmedi="' + k.id + '" data-deger="' + (k.gelmedi ? '0' : '1') + '">' +
            (k.gelmedi ? 'İşareti kaldır' : 'Gelmedi') + '</button></div>';
        }).join('') + '</div>'
          : '<p class="note">Henüz kimse seçmedi.</p>') + '</div>' +
        '<div class="fld" id="vs-bekleme"><label>Bekleme listesi</label><p class="note">yükleniyor…</p></div>' +
        '<div class="acts"><button class="p" id="vs-kaydet">Kaydet</button>' +
        '<button class="d" id="vs-sil">Sil</button><button id="vs-kapat">Kapat</button></div>';
    }
    function cizSheet() {
      gear(html());
      Array.prototype.forEach.call(document.querySelectorAll('[data-d]'), function (b) {
        b.onclick = function () { day = Number(b.getAttribute('data-d')); cizSheet(); };
      });
      Array.prototype.forEach.call(document.querySelectorAll('[data-n]'), function (b) {
        b.onclick = function () { kap = Math.min(20, Math.max(1, kap + Number(b.getAttribute('data-n')))); cizSheet(); };
      });
      var sel = document.getElementById('vs-start');
      if (sel) sel.onchange = function () { start = sel.value; cizSheet(); };
      fetch('/api/yonetim/vardiya/bekleyenler?slot=' + id, {
        headers: tokenBasliklari(),
      }).then(function (r) { return r.json(); }).then(function (d) {
        var el = document.getElementById('vs-bekleme');
        if (!el) return;
        var liste = d.kuryeler || [];
        el.innerHTML = '<label>Bekleme listesi (' + liste.length + ')</label>' +
          (liste.length ? '<div class="vchips">' + liste.map(function (k, i) {
            return '<span class="p-badge ' + (k.state === 'bildirildi' ? 'a' : '') + '">' + (i + 1) + '. ' +
              esc(k.name) + (k.state === 'bildirildi' ? ' · haber verildi' : '') + '</span>';
          }).join('') + '</div>' : '<p class="note">Bekleyen yok.</p>');
      }).catch(function () {});
      Array.prototype.forEach.call(document.querySelectorAll('[data-gelmedi]'), function (b) {
        b.onclick = function () {
          var cid = Number(b.getAttribute('data-gelmedi'));
          var deger = b.getAttribute('data-deger') === '1';
          API.yonetim('vardiyaGelmedi', { slot: id, courier: cid, gelmedi: deger }).then(function () {
            UI.toast(deger ? 'Gelmedi olarak işaretlendi' : 'İşaret kaldırıldı', 'success');
            UI.closeSheet();
            yukle(panel, head, deger ? 'Gelmedi işaretlendi' : 'İşaret kaldırıldı');
          }).catch(hata);
        };
      });
      document.getElementById('vs-kapat').onclick = function () { UI.closeSheet(); };
      document.getElementById('vs-kaydet').onclick = function () {
        API.yonetim('vardiyaSlotGuncelle', { id: id, day: day, start: start, kapasite: kap }).then(function () {
          UI.closeSheet(); UI.toast('Kaydedildi', 'success'); yukle(panel, head, 'Slot güncellendi');
        }).catch(hata);
      };
      document.getElementById('vs-sil').onclick = function () {
        UI.onay('Saati sil', 'Bu saat silinsin mi? Kurye atamaları da silinir.', 'Sil').then(function (evet) {
          if (!evet) return;
          API.yonetim('vardiyaSlotSil', { id: id }).then(function () {
            UI.closeSheet(); UI.toast('Silindi', 'success'); yukle(panel, head, 'Slot silindi');
          }).catch(hata);
        });
      };
    }
    cizSheet();
  }

  /* ---------------- gün kopyala ---------------- */
  function gunKopyaSheet(panel, head, kaynak) {
    var hedefler = [];
    function html() {
      return '<h2>Günü kopyala</h2>' +
        '<p class="note">' + GUN[kaynak] + ' gününün slot yapısı (saat + kapasite) seçilen günlere kopyalanır. ' +
        'Hedef günlerdeki slotlar silinir, kurye atamaları temizlenir.</p>' +
        '<div class="seg seven">' + GUN.map(function (g, i) {
          return '<button data-h="' + i + '" class="' + (hedefler.indexOf(i) >= 0 ? 'on' : '') + '" ' +
            (i === kaynak ? 'disabled' : '') + '>' + g + '</button>';
        }).join('') + '</div>' +
        '<div class="acts"><button class="p" id="vk-ok">Kopyala (' + hedefler.length + ')</button>' +
        '<button id="vk-no">Vazgeç</button></div>';
    }
    function cizSheet() {
      gear(html());
      Array.prototype.forEach.call(document.querySelectorAll('[data-h]'), function (b) {
        b.onclick = function () {
          var i = Number(b.getAttribute('data-h'));
          var y = hedefler.indexOf(i);
          if (y >= 0) hedefler.splice(y, 1); else hedefler.push(i);
          cizSheet();
        };
      });
      document.getElementById('vk-no').onclick = function () { UI.closeSheet(); };
      document.getElementById('vk-ok').onclick = function () {
        if (!hedefler.length) { UI.toast('Hedef gün seçin', 'error'); return; }
        UI.onay('Günü kopyala', hedefler.map(function (i) { return GUN[i]; }).join(', ') + ' günündeki slotlar silinip ' +
          GUN[kaynak] + ' günü kopyalanacak. Onaylıyor musunuz?', 'Kopyala').then(function (evet) {
          if (!evet) return;
          API.yonetim('vardiyaGunKopya', { week: S.week, kaynak: kaynak, hedefler: hedefler }).then(function (r) {
            UI.closeSheet(); UI.toast((r.kopyalanan || 0) + ' slot kopyalandı', 'success');
            yukle(panel, head, (r.kopyalanan || 0) + ' slot kopyalandı');
          }).catch(hata);
        });
      };
    }
    cizSheet();
  }

  /* ---------------- çalışma saatleri ---------------- */
  function saatlerSheet(panel, head) {
    var list = (S.veri.saatler || []).map(function (s) { return { day: Number(s.day), open: s.open, close: s.close }; });
    function html() {
      return '<h2>Çalışma saatleri</h2>' +
        '<p class="note">Kapanış ≤ açılış ise <b>gece penceresi</b> (ertesi güne devam). Slotlar yalnız bu pencereye eklenir.</p>' +
        list.map(function (s) {
          return '<div class="vsaatrow"><b>' + GUN[s.day] + '</b>' +
            '<select class="p-in" data-o="' + s.day + '">' + saatOpsiyon(s.open) + '</select>' +
            '<span>–</span>' +
            '<select class="p-in" data-c="' + s.day + '">' + saatOpsiyon(s.close) + '</select>' +
            (dk(s.close) <= dk(s.open) ? '<span class="p-badge a">gece</span>' : '') + '</div>';
        }).join('') +
        '<div class="acts"><button class="p" id="vsa-kaydet">Kaydet</button><button id="vsa-kapat">Kapat</button></div>';
    }
    function saatOpsiyon(sec) {
      var o = [];
      for (var m = 0; m < 1440; m += 60) {
        o.push('<option value="' + saatYaz(m) + '"' + (saatYaz(m) === sec ? ' selected' : '') + '>' + saatYaz(m) + '</option>');
      }
      return o.join('');
    }
    gear(html());
    Array.prototype.forEach.call(document.querySelectorAll('[data-o]'), function (s) {
      s.onchange = function () {
        var g = list.find(function (x) { return x.day === Number(s.getAttribute('data-o')); });
        if (g) g.open = s.value;
      };
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-c]'), function (s) {
      s.onchange = function () {
        var g = list.find(function (x) { return x.day === Number(s.getAttribute('data-c')); });
        if (g) g.close = s.value;
      };
    });
    document.getElementById('vsa-kapat').onclick = function () { UI.closeSheet(); };
    document.getElementById('vsa-kaydet').onclick = function () {
      API.yonetim('vardiyaSaatlerKaydet', { saatler: list }).then(function () {
        UI.closeSheet(); UI.toast('Çalışma saatleri kaydedildi', 'success'); yukle(panel, head, 'Saatler güncellendi');
      }).catch(hata);
    };
  }

  /* ---------------- pano (hafta kopyala/yapıştır) ---------------- */
  function pano() {
    try { return JSON.parse(localStorage.getItem('vardiya_pano') || 'null'); } catch (e) { return null; }
  }
  function panoYaz(week, etiket, slot) {
    try { localStorage.setItem('vardiya_pano', JSON.stringify({ week: week, etiket: etiket, slot: slot })); } catch (e) {}
  }

  function hata(e) { UI.toast((e && e.message) || 'İşlem başarısız', 'error'); }

  function yukle(panel, head, mesaj) {
    API.yonetim('vardiya', { week: S.week }).then(function (d) {
      S.veri = d;
      S.week = d.week_start;
      ciz(panel, head, mesaj);
    }).catch(function (e) {
      panel('<div class="empty"><b>Yüklenemedi</b>' + esc(e.message || '') + '</div>');
    });
  }

  window.ADMVardiya = {
    esc: function (x) { return x; },
    baslat: function (panel, head) {
      UI = window.UI; esc = UI.esc; $ = UI.$;
      S.week = '';
      yukle(panel, head);
    },
  };
})();