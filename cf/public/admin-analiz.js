/* ==========================================================================
   admin-analiz.js — Panel · Analiz (kurye / restoran raporları)
   Filtre (dönem · kişi) → KPI kartları → tablo → CSV
   ========================================================================== */
(function () {
  'use strict';
  var UI = window.UI, API = window.API;
  var esc = UI.esc, money = UI.money, $ = UI.$;
  var AY = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];

  function tarih(t) {
    if (!t) return '—';
    var d = new Date(Number(t) * 1000);
    return d.getDate() + ' ' + AY[d.getMonth()] + ' ' + d.getFullYear();
  }
  function gunISO(t) {
    var d = new Date(t * 1000);
    return d.toISOString().slice(0, 10);
  }
  function bugun() { return Math.floor(Date.now() / 1000); }
  function csv(satirlar, ad) {
    var govde = satirlar.map(function (r) { return r.map(function (x) { return '"' + String(x == null ? '' : x).replace(/"/g, '""') + '"'; }).join(';'); }).join('\n');
    var blob = new Blob(['\ufeff' + govde], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = ad; a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }
  function kpi(etiket, deger, alt) {
    return '<div class="an-k"><div class="lbl">' + etiket + '</div><div class="val">' + deger + '</div>' +
      (alt ? '<div class="alt">' + alt + '</div>' : '') + '</div>';
  }
  function sure(dk) {
    if (dk == null) return '—';
    return dk >= 120 ? Math.round(dk / 60) + ' sa' : dk + ' dk';
  }
  function donemSec(host, s, ciz) {
    var hazir = [['bugun', 'Bugün'], ['7', '7 gün'], ['30', '30 gün'], ['tum', 'Tümü']];
    var h = '<div class="filters"><select id="an-hazir">' + hazir.map(function (x) {
      return '<option value="' + x[0] + '"' + (s.hazir === x[0] ? ' selected' : '') + '>' + x[1] + '</option>';
    }).join('') + '</select>' +
      '<input type="date" id="an-from" value="' + (s.from || '') + '" title="Başlangıç">' +
      '<input type="date" id="an-to" value="' + (s.to || '') + '" title="Bitiş">' +
      '<button class="p-btn" id="an-uygula">Uygula</button>' +
      '<span class="p-sp"></span><button class="p-btn" id="an-csv">CSV indir</button></div>';
    host.querySelector('.an-filtre').innerHTML = h;
    $('an-uygula').onclick = function () {
      var f = $('an-from').value, t = $('an-to').value;
      if (f || t) { s.from = f; s.to = t; s.hazir = ''; } else { s.hazir = $('an-hazir').value; }
      ciz();
    };
    $('an-hazir').onchange = function () {
      s.hazir = $('an-hazir').value; s.from = ''; s.to = ''; ciz();
    };
    $('an-csv').onclick = function () { s.csv(); };
  }

  /* ---------------- KURYE ANALİZİ ---------------- */
  function kurye(host) {
    var s = { hazir: '30', from: '', to: '', veri: null };
    host.innerHTML = '<div class="p-panel"><div class="an-filtre"></div><div class="an-kpi"></div><div class="an-tbl"></div></div>';
    s.csv = function () {
      if (!s.veri) return;
      csv([['Kurye', 'Teslim', 'İptal', 'Km', 'Hakediş', 'Ödenen', 'Bakiye', 'Ort. teslim (dk)', 'Kayıt']]
        .concat(s.veri.satirlar.map(function (r) {
          return [r.name, r.teslim, r.iptal, r.km, r.hakedis, r.odenen, r.bakiye, r.ort_dk || '', tarih(r.kayit)];
        })), 'kurye-analiz.csv');
    };
    function ciz() {
      var q = '?taraf=kurye' + (s.hazir ? '&hazir=' + s.hazir : '') +
        (s.from ? '&from=' + s.from : '') + (s.to ? '&to=' + s.to : '');
      API.get('/api/yonetim/analiz' + q).then(function (d) {
        s.veri = d;
        var t = d.toplam;
        host.querySelector('.an-kpi').innerHTML =
          kpi('Teslim', t.teslim, 'iptal: ' + t.iptal) +
          kpi('Toplam km', t.km, 'ort. ' + (t.teslim ? Math.round(t.km / t.teslim * 10) / 10 : 0) + ' km/paket') +
          kpi('Hakediş', money(t.hakedis), 'ödenen: ' + money(t.odenen)) +
          kpi('Bekleyen bakiye', money(t.bakiye), 'sistem + restoran');
        var satir = d.satirlar.map(function (r) {
          return '<tr><td><b>' + esc(r.name) + '</b>' + (r.active ? '' : ' <span class="p-badge r">Pasif</span>') + '</td>' +
            '<td class="num">' + r.teslim + '</td><td class="num">' + r.iptal + '</td>' +
            '<td class="num">' + r.km + '</td>' +
            '<td class="num">' + money(r.hakedis) + '</td><td class="num">' + money(r.odenen) + '</td>' +
            '<td class="num">' + money(r.bakiye) + '</td>' +
            '<td class="num">' + sure(r.ort_dk) + '</td>' +
            '<td>' + tarih(r.kayit) + '</td></tr>';
        }).join('');
        host.querySelector('.an-tbl').innerHTML =
          '<table class="p-tbl"><thead><tr><th>Kurye</th><th class="num">Teslim</th><th class="num">İptal</th>' +
          '<th class="num">Km</th><th class="num">Hakediş</th><th class="num">Ödenen</th><th class="num">Bakiye</th>' +
          '<th class="num">Ort. süre</th><th>Kayıt</th></tr></thead><tbody>' +
          (satir || '<tr><td colspan="9">Bu dönemde kayıt yok</td></tr>') + '</tbody></table>';
      }).catch(function (e) { UI.toast(e.message || 'Analiz alınamadı', 'error'); });
    }
    donemSec(host, s, ciz);
    ciz();
  }

  /* ---------------- RESTORAN ANALİZİ ---------------- */
  function restoran(host) {
    var s = { hazir: '30', from: '', to: '', mod: 'all', veri: null };
    host.innerHTML = '<div class="p-panel"><div class="an-filtre"></div>' +
      '<div class="filters"><select id="an-mod"><option value="all">Tüm restoranlar</option>' +
      '<option value="kredi">Kredili (bakiyeli)</option><option value="anlik">Anlık ödemeli</option></select></div>' +
      '<div class="an-kpi"></div><div class="an-tbl"></div></div>';
    s.csv = function () {
      if (!s.veri) return;
      csv([['Restoran', 'Tip', 'Paket', 'Teslim', 'İptal', 'Hakediş', 'Kuryeye ödenen', 'Kredi yükleme', 'Tahsilat', 'Bakiye', 'Kurye borcu', 'Kayıt']]
        .concat(s.veri.satirlar.map(function (r) {
          return [r.name, r.mod === 'kredi' ? 'Kredili' : 'Anlık', r.paket, r.teslim, r.iptal, r.hakedis, r.odenen,
            r.kredi, r.tahsilat, r.bakiye, r.kurye_borc, tarih(r.kayit)];
        })), 'restoran-analiz.csv');
    };
    function ciz() {
      var q = '?taraf=restoran' + (s.hazir ? '&hazir=' + s.hazir : '') +
        (s.from ? '&from=' + s.from : '') + (s.to ? '&to=' + s.to : '');
      API.get('/api/yonetim/analiz' + q).then(function (d) {
        s.veri = { satirlar: d.satirlar.filter(function (r) { return s.mod === 'all' || r.mod === s.mod; }) };
        var t = s.veri.satirlar.reduce(function (a, r) {
          return { paket: a.paket + r.paket, teslim: a.teslim + r.teslim, iptal: a.iptal + r.iptal, hakedis: a.hakedis + r.hakedis,
            odenen: a.odenen + r.odenen, kredi: a.kredi + r.kredi, tahsilat: a.tahsilat + r.tahsilat, bakiye: a.bakiye + r.bakiye, borc: a.borc + r.kurye_borc };
        }, { paket: 0, teslim: 0, iptal: 0, hakedis: 0, odenen: 0, kredi: 0, tahsilat: 0, bakiye: 0, borc: 0 });
        host.querySelector('.an-kpi').innerHTML =
          kpi('Paket', t.paket, 'teslim: ' + t.teslim + ' · iptal: ' + t.iptal) +
          kpi('Kurye hakedişi', money(t.hakedis), 'kuryeye ödenen: ' + money(t.odenen)) +
          kpi('Kredi yükleme', money(t.kredi), 'tahsilat: ' + money(t.tahsilat)) +
          kpi('Bakiye', money(t.bakiye), 'kuryeye borç: ' + money(t.borc));
        var satir = s.veri.satirlar.map(function (r) {
          return '<tr><td><b>' + esc(r.name) + '</b></td>' +
            '<td>' + (r.mod === 'kredi' ? '<span class="p-badge g">Kredili</span>' : '<span class="p-badge b">Anlık</span>') + '</td>' +
            '<td class="num">' + r.paket + '</td><td class="num">' + r.teslim + '</td><td class="num">' + r.iptal + '</td>' +
            '<td class="num">' + money(r.hakedis) + '</td><td class="num">' + money(r.odenen) + '</td>' +
            '<td class="num">' + money(r.kredi) + '</td><td class="num">' + money(r.tahsilat) + '</td>' +
            '<td class="num">' + money(r.bakiye) + '</td><td class="num">' + money(r.kurye_borc) + '</td>' +
            '<td>' + tarih(r.kayit) + '</td></tr>';
        }).join('');
        host.querySelector('.an-tbl').innerHTML =
          '<table class="p-tbl"><thead><tr><th>Restoran</th><th>Tip</th><th class="num">Paket</th><th class="num">Teslim</th>' +
          '<th class="num">İptal</th><th class="num">Hakediş</th><th class="num">Kuryeye ödenen</th><th class="num">Kredi</th>' +
          '<th class="num">Tahsilat</th><th class="num">Bakiye</th><th class="num">Kurye borcu</th><th>Kayıt</th></tr></thead><tbody>' +
          (satir || '<tr><td colspan="12">Bu dönemde kayıt yok</td></tr>') + '</tbody></table>';
      }).catch(function (e) { UI.toast(e.message || 'Analiz alınamadı', 'error'); });
    }
    donemSec(host, s, ciz);
    $('an-mod').value = s.mod;
    $('an-mod').onchange = function () { s.mod = $('an-mod').value; ciz(); };
    ciz();
  }

  window.ADM_ANALIZ = { kurye: kurye, restoran: restoran };
})();
