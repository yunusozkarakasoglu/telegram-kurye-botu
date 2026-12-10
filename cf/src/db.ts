import type { D1Database } from "@cloudflare/workers-types";
import { DEFAULT_TARIFF, RULE_DEFAULTS } from "./constants";

let columnsReady = false;

/** Yeni kolonlar: idempotent, isolate başına bir kez denenir. */
const NEW_COLUMNS: Record<string, [string, string][]> = {
  accounts: [
    ["pin_hash", "TEXT"],
    ["pin_enc", "TEXT"],
    ["pin_kurtarma_at", "REAL"],
    ["pin_fail", "INTEGER NOT NULL DEFAULT 0"],
    ["pin_lock", "REAL NOT NULL DEFAULT 0"],
    ["pin_ok_until", "REAL NOT NULL DEFAULT 0"],
    ["tenant_id", "INTEGER NOT NULL DEFAULT 1"],
    ["tg_chat_id", "INTEGER"],
    ["pin_must_change", "INTEGER NOT NULL DEFAULT 0"],
    ["busy", "INTEGER NOT NULL DEFAULT 0"],
    ["busy_reason", "TEXT"],
    ["assign_lock_until", "REAL NOT NULL DEFAULT 0"],
    ["assign_fail", "INTEGER NOT NULL DEFAULT 0"],
    ["map_url", "TEXT"],
    ["odeme_bicimi", "TEXT NOT NULL DEFAULT 'anlik'"],
    ["kredi_limiti", "INTEGER NOT NULL DEFAULT 0"],
    ["admin_not", "TEXT"],
    ["created_at", "REAL"],
    ["pasif_at", "REAL"],
  ],
  packages: [
    ["tenant_id", "INTEGER NOT NULL DEFAULT 1"],
    ["odeme_bicimi", "TEXT"],
    ["admin_note", "TEXT"],
    ["note", "TEXT"],
    ["courier_note", "TEXT"],
  ],
  batches: [["tenant_id", "INTEGER NOT NULL DEFAULT 1"]],
  cancel_notices: [
    ["target", "INTEGER"],
    ["target_role", "TEXT"],
  ],
  invites: [["tenant_id", "INTEGER NOT NULL DEFAULT 1"]],
  devices: [
    ["last_ok_at", "REAL"],
    ["push_ok", "INTEGER NOT NULL DEFAULT 0"],
    ["push_fail", "INTEGER NOT NULL DEFAULT 0"],
    ["last_error", "TEXT"],
  ],
  shift_picks: [
    ["gelmedi", "INTEGER NOT NULL DEFAULT 0"],
    ["gelmedi_at", "REAL"],
    ["gelmedi_by", "INTEGER"],
  ],
};

/** Yeni tablolar: kolon göçüyle oluşturulamaz, ilk istekte CREATE IF NOT EXISTS ile kurulur. */
const NEW_TABLES: string[] = [
  `CREATE TABLE IF NOT EXISTS cari_hareket (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     taraf TEXT NOT NULL, hesap INTEGER NOT NULL, tur TEXT NOT NULL, tutar INTEGER NOT NULL,
     paket INTEGER, kaynak TEXT, aciklama TEXT, kim INTEGER, at REAL NOT NULL, tekil TEXT UNIQUE
   )`,
  "CREATE INDEX IF NOT EXISTS cari_hareket_h ON cari_hareket(taraf, hesap, at)",
  "CREATE INDEX IF NOT EXISTS cari_hareket_paket ON cari_hareket(paket)",
  `CREATE TABLE IF NOT EXISTS kurye_odeme (
     id INTEGER PRIMARY KEY AUTOINCREMENT, kurye INTEGER NOT NULL, tutar INTEGER NOT NULL,
     aciklama TEXT, kim INTEGER, at REAL NOT NULL
   )`,
  "CREATE INDEX IF NOT EXISTS kurye_odeme_k ON kurye_odeme(kurye, at)",
  `CREATE TABLE IF NOT EXISTS hesap_log (
     id INTEGER PRIMARY KEY AUTOINCREMENT, hesap INTEGER NOT NULL, tur TEXT NOT NULL,
     aciklama TEXT, kim INTEGER, at REAL NOT NULL
   )`,
  "CREATE INDEX IF NOT EXISTS hesap_log_h ON hesap_log(hesap, at)",
];

/** Kolon tanımlarının kısa imzası (djb2) — şema önbellek anahtarı. */
function semaImzasi(): string {
  const metin = JSON.stringify(NEW_COLUMNS) + JSON.stringify(NEW_TABLES);
  let h = 5381;
  for (let i = 0; i < metin.length; i++) h = ((h * 33) ^ metin.charCodeAt(i)) >>> 0;
  return "s" + h.toString(36);
}

export class Db {
  constructor(public d1: D1Database) {}
  async ensureColumns(): Promise<void> {
    if (columnsReady) return;
    columnsReady = true;
    // Faz E: stateless modda her istek yeni isolate → şema kontrolü Cache API ile önbelleklenir.
    // Anahtar, kolon tanımlarından OTOMATİK türetilir: yeni kolon eklenince işaret kendiliğinden değişir.
    const anahtar = `https://sema.local/${semaImzasi()}`;
    try {
      const vur = await caches.default.match(anahtar);
      if (vur) return;
    } catch {
      /* Cache API yoksa normal akışa devam */
    }
    for (const [tablo, kolonlar] of Object.entries(NEW_COLUMNS)) {
      let mevcut: Set<string>;
      try {
        const info = await this.d1.prepare(`PRAGMA table_info(${tablo})`).all<{ name: string }>();
        mevcut = new Set((info.results || []).map((c) => c.name));
      } catch {
        continue; // tablo yok
      }
      for (const [ad, tip] of kolonlar) {
        if (mevcut.has(ad)) continue;
        try { await this.d1.prepare(`ALTER TABLE ${tablo} ADD COLUMN ${ad} ${tip}`).run(); } catch {}
      }
    }
    for (const sql of NEW_TABLES) {
      try { await this.d1.prepare(sql).run(); } catch {}
    }
    try { await this.d1.prepare("UPDATE accounts SET tg_chat_id=id WHERE tg_chat_id IS NULL AND id > 1000").run(); } catch {}
    try {
      await caches.default.put(anahtar, new Response("ok", { headers: { "cache-control": "max-age=300" } }));
    } catch {
      /* önbelleğe yazamıyorsak sorun değil */
    }
  }
  async all<T = Record<string, unknown>>(sql: string, ...params: unknown[]): Promise<T[]> {
    const res = await this.dene(() => this.d1.prepare(sql).bind(...params).all<T>());
    return (res.results || []) as T[];
  }
  async first<T = Record<string, unknown>>(sql: string, ...params: unknown[]): Promise<T | null> {
    return (await this.dene(() => this.d1.prepare(sql).bind(...params).first<T>())) ?? null;
  }
  /**
   * Geçici D1 hatalarında (kilit/timeout/bağlantı) kısa geri çekilmeyle tekrar dener.
   * Yoğun anlarda (10 restoran aynı saniyede sipariş) 500 yerine başarı döner.
   */
  private async dene<T>(fn: () => Promise<T>, deneme = 3): Promise<T> {
    let sonHata: unknown;
    for (let i = 0; i < deneme; i++) {
      try {
        return await fn();
      } catch (e) {
        sonHata = e;
        const m = String((e as Error)?.message || e).toLowerCase();
        const gecici = m.includes("locked") || m.includes("busy") || m.includes("timeout")
          || m.includes("network connection lost") || m.includes("internal error")
          || m.includes("d1_error") || m.includes("too many");
        if (!gecici || i === deneme - 1) throw e;
        await new Promise((r) => setTimeout(r, 25 + Math.random() * 60 * (i + 1)));
      }
    }
    throw sonHata;
  }

  async run(sql: string, ...params: unknown[]): Promise<number> {
    const res = await this.dene(() => this.d1.prepare(sql).bind(...params).run());
    return res.meta?.changes ?? 0;
  }
  /** Uygulama günlüğü (hata/olay). Sessiz: log yazımı isteği bozmaz. */
  async log(level: string, source: string, account: number | null, message: string): Promise<void> {
    try {
      await this.d1.prepare("INSERT INTO app_logs(at,level,source,account,message) VALUES (?,?,?,?,?)")
        .bind(Date.now() / 1000, level, source, account, String(message).slice(0, 1000)).run();
    } catch {}
  }

  async batch(statements: D1PreparedStatement[]): Promise<void> {
    if (statements.length) await this.dene(() => this.d1.batch(statements));
  }
  async ensureSeeds(regions: string[]) {
    await this.ensureColumns();
    await this.run("INSERT OR IGNORE INTO settings VALUES ('active_limit',3)");
    for (const [key, metin] of Object.entries(RULE_DEFAULTS)) {
      await this.run("INSERT OR IGNORE INTO settings(key,value) VALUES (?,?)", key, metin);
    }
    await this.run("INSERT OR IGNORE INTO settings(key,value) VALUES ('open_time','07:00')");
    await this.run("INSERT OR IGNORE INTO settings(key,value) VALUES ('close_time','22:00')");
    await this.run("INSERT OR IGNORE INTO settings(key,value) VALUES ('extra_per_km',100)");
    for (let i = 0; i < DEFAULT_TARIFF.length; i++) {
      await this.run("INSERT OR IGNORE INTO tariff VALUES (?,?)", i, DEFAULT_TARIFF[i]);
    }
    // Vardiya: ayarlar (kural varsayılan KAPALI — plan yayınlanınca açılır)
    for (const [k, v] of [
      ["vardiya_aktif", "0"], ["vardiya_tolerans_dk", "30"],
      ["vardiya_secim_gunleri", "5,6"], ["vardiya_aktarim_dk", "60"], ["vardiya_onay_dk", "15"], ["vardiya_hold_dk", "3"], ["vardiya_hold_max", "6"],
    ] as [string, string][]) {
      await this.run("INSERT OR IGNORE INTO settings(key,value) VALUES (?,?)", k, v);
    }
    // Çalışma saatleri tohumu (tablo yoksa sessizce geç — şema uygulanınca dolar)
    try {
      const saatVar = await this.first("SELECT 1 AS x FROM shift_hours LIMIT 1");
      if (!saatVar) {
        for (let d = 0; d < 7; d++) {
          await this.run("INSERT OR IGNORE INTO shift_hours(day,open,close) VALUES (?,?,?)",
            d, d >= 5 ? "10:00" : "07:00", "23:00");
        }
      }
    } catch { /* shift_hours henüz yok */ }
    const exists = await this.first("SELECT 1 FROM regions LIMIT 1");
    if (!exists) {
      for (let i = 0; i < regions.length && i < 50; i++) {
        await this.run("INSERT OR IGNORE INTO regions VALUES (?,?)", i, regions[i]);
      }
    }
  }
}
