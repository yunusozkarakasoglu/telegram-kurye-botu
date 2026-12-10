/* ==========================================================================
   admin-profil.js — Panel · Hesap profili (kurye / restoran)
   Durum · kayıt/çıkış · not · durum kayıtları (loglar) · son paketler
   ========================================================================== */
(function () {
  'use strict';
  var UI = window.UI, API = window.API;
  var esc = UI.esc, money = UI.money, $ = UI.$;
  var AY = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];

  function dt(t) {
    if (!t) return '—';
    var d = new Date(Number(t) * 1000), p = function (n) { return String(n).padStart(2, '0'); };
    return d.getDate() + ' ' + AY[d.getMonth()] + ' ' + d.getFullYear() + ' · ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }
  var TUR = {
    olustur: '🆕 Oluşturuldu', aktif: '✅ Açıldı', pasif: '⛔ Kapatıldı', sil: '🗑 Silindi',
    guncelle: '✏️ Güncelleme', not: '📝 Not', kredi: '💳 Kredi', odeme: '💸 Ödeme', pin: '🔑 Şifre',
  };

  function ac(id, geriCiz) {
    API.get('/api/yonetim/hesap-detay?id=' + id).then(function (d) {
      var h = d.hesap, oz = d.ozet || {};
      var restoranMi = h.role === 'restoran';
      var ozetHtml = restoranMi
        ? '<div class="pf-g">' +
            '<div class="an-k"><div class="lbl">Çalışma tipi</div><div class="val">' + (oz.mod === 'kredi' ? 'Kredili' : 'Anlık') + '</div></div>' +
            '<div class="an-k"><div class="lbl">Bakiye</div><div class="val">' + money(oz.bakiye || 0) + '</div>' +
              (oz.limit ? '<div class="alt">limit ' + money(oz.limit) + '</div>' : '') + '</div>' +
            '<div class="an-k"><div class="lbl">Durum</div><div class="val">' + (h.active ? 'Aktif' : 'Pasif') + '</div></div>' +
          '</div>'
        : '<div class="pf-g">' +
            '<div class="an-k"><div class="lbl">Sistem alacağı</div><div class="val">' + money(oz.sistem || 0) + '</div></div>' +
            '<div class="an-k"><div class="lbl">Restorandan</div><div class="val">' + money(oz.restoran || 0) + '</div></div>' +
            '<div class="an-k"><div class="lbl">Durum</div><div class="val">' + (h.active ? 'Aktif' : 'Pasif') + '</div></div>' +
          '</div>';

      var loglar = (d.loglar || []).map(function (l) {
        return '<div class="sat"><b>' + (TUR[l.tur] || l.tur) + '</b> · ' + esc(l.aciklama || '') +
          '<div class="t">' + dt(l.at) + '</div></div>';
      }).join('') || '<div class="p-p">Kayıt yok</div>';

      var paketler = (d.sonPaketler || []).map(function (p) {
        var durum = p.delivered_at ? 'Teslim' : p.cancelled_at ? 'İptal' : 'Açık';
        return '<tr><td>#' + p.number + '</td><td>' + esc(p.region || '') + '</td>' +
          '<td>' + durum + '</td><td class="num">' + (p.delivered_at ? money(p.courier_fee || 0) : '—') + '</td>' +
          '<td>' + esc(restoranMi ? (p.courier_name || '—') : (p.restaurant || '—')) + '</td></tr>';
      }).join('') || '<tr><td colspan="5">Paket yok</td></tr>';

      UI.openSheet(
        '<h2>' + esc(h.name) + '</h2>' +
        '<div class="p-p">' + (restoranMi ? 'Restoran' : 'Kurye') + ' · ' + esc(h.phone || '—') +
          (h.contact_name ? ' · yetkili: ' + esc(h.contact_name) : '') + '</div>' +
        '<div class="pf-g">' +
          '<div class="an-k"><div class="lbl">Kayıt tarihi</div><div class="val">' + dt(h.kayit) + '</div></div>' +
          '<div class="an-k"><div class="lbl">Çıkış / kapanış</div><div class="val">' + dt(h.cikis) + '</div></div>' +
          '<div class="an-k"><div class="lbl">Hesap</div><div class="val">' + (h.active ? '🟢 Aktif' : '🔴 Pasif') + '</div></div>' +
        '</div>' +
        ozetHtml +
        '<div class="acts" style="margin:10px 0">' +
          '<button class="pri" id="pf-durum">' + (h.active ? '⛔ Hesabı kapat' : '✅ Hesabı aç') + '</button>' +
          '<button id="pf-duzenle">✏️ Düzenle</button>' +
          (restoranMi ? '<button id="pf-kredi">💳 Kredi yükle</button>' : '') +
        '</div>' +
        '<div class="fld"><label>Yönetici notu</label>' +
          '<textarea id="pf-not" rows="3" placeholder="Bu hesaba özel not…">' + esc(h.not || '') + '</textarea></div>' +
        '<div class="acts"><button class="pri" id="pf-not-ok">Notu kaydet</button></div>' +
        '<h3 style="margin:14px 0 6px">Durum kayıtları</h3>' +
        '<div class="pf-log">' + loglar + '</div>' +
        '<h3 style="margin:14px 0 6px">Son 10 paket</h3>' +
        '<table class="p-tbl"><thead><tr><th>No</th><th>Bölge</th><th>Durum</th><th class="num">Ücret</th><th>' +
          (restoranMi ? 'Kurye' : 'Restoran') + '</th></tr></thead><tbody>' + paketler + '</tbody></table>');

      $('pf-durum').onclick = function () {
        API.post('/api/yonetim/hesap', { id: id, action: 'toggle' }).then(function () {
          UI.closeSheet(); UI.toast(h.active ? 'Hesap kapatıldı' : 'Hesap açıldı'); ac(id, geriCiz); if (geriCiz) geriCiz();
        }).catch(function (e) { UI.toast(e.message || 'İşlem başarısız', 'error'); });
      };
      $('pf-not-ok').onclick = function () {
        API.post('/api/yonetim/hesap-not', { id: id, not: $('pf-not').value }).then(function () {
          UI.toast('Not kaydedildi'); ac(id, geriCiz);
        }).catch(function (e) { UI.toast(e.message || 'Not kaydedilemedi', 'error'); });
      };
      if ($('pf-duzenle')) $('pf-duzenle').onclick = function () {
        UI.closeSheet();
        if (window.ADM_EDIT) window.ADM_EDIT(id, h.role, h.name, h.phone, h.contact_name);
      };
      if ($('pf-kredi')) $('pf-kredi').onclick = function () {
        UI.closeSheet();
        if (window.ADM_KREDI) window.ADM_KREDI(id);
      };
    }).catch(function (e) { UI.toast(e.message || 'Profil okunamadı', 'error'); });
  }

  window.ADM_PROFIL = { ac: ac };
})();
