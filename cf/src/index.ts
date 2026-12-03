import { Bot } from "./core";
import { Db } from "./db";
import type { Env } from "./types";
import { MEDIA_NOTICE_SECONDS } from "./constants";
import { handleApi } from "./api";

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const db = new Db(env.DB);
    try {
      return await handle(request, env, db, url);
    } catch (e: any) {
      await db.log("error", "sistem", null, "fetch " + url.pathname + ": " + (e?.message || e));
      return new Response("Sunucu hatası", { status: 500 });
    }
  },

  async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext) {
    const bot = new Bot(env);
    ctx.waitUntil((async () => {
      await new Db(env.DB).ensureSeeds((env.REGIONS || "Kadıköy,Üsküdar,Ataşehir").split(",").map((s) => s.trim()).filter(Boolean));
      const { tick } = await import("./autooffer");
      await tick(bot);
      const { aktarimSuresiDolan, haftaDevri } = await import("./vardiyaaktarim");
      const { holdSuresiDolan } = await import("./vardiyahold");
      const { vardiyaBildirimleri } = await import("./vardiyabildirim");
      const simdi = Math.floor(Date.now() / 1000);
      await holdSuresiDolan(bot, simdi);
      await aktarimSuresiDolan(bot, simdi);
      await haftaDevri(bot, simdi);
      await vardiyaBildirimleri(bot, simdi);
      const { beklemeDagit } = await import("./vardiyabekleme");
      await beklemeDagit(bot, simdi);
    })());
  },
};

let bakimOnbellek = { deger: false, at: 0 };

/** Bakım modu: `MAINTENANCE` env'i öncelikli; değilse D1 `settings.maintenance` (5 sn önbellek). */
async function bakimModu(env: Env, db: Db): Promise<boolean> {
  if (String((env as any).MAINTENANCE || "") === "1") return true;
  const simdi = Date.now();
  if (simdi - bakimOnbellek.at < 5_000) return bakimOnbellek.deger;   // 5 sn: panelden açınca hemen etkili
  try {
    const satir = await db.first<{ value: string }>("SELECT value FROM settings WHERE key='maintenance'");
    bakimOnbellek = { deger: String(satir?.value || "") === "1", at: simdi };
  } catch {
    bakimOnbellek = { deger: false, at: simdi };
  }
  return bakimOnbellek.deger;
}

async function handle(request: Request, env: Env, db: Db, url: URL): Promise<Response> {
  // Bakım modu: env (acil) veya D1 settings (panelden aç/kapa). 5 sn önbellek → ekstra sorgu yükü yok.
  const bakim = await bakimModu(env, db);

  if (url.pathname === "/saglik") {
    const row = await db.first<{ n: number }>("SELECT count(*) AS n FROM accounts");
    // Boş veritabanı koruması: tohumlar yoksa burada (seyrek uç) bir kez yazılır.
    const tohum = await db.first<{ x: number }>("SELECT 1 AS x FROM settings WHERE key='active_limit'");
    if (!tohum) await db.ensureSeeds((env.REGIONS || "Kadıköy,Üsküdar,Ataşehir").split(",").map((s) => s.trim()).filter(Boolean));
    return Response.json({ ok: true, accounts: row?.n ?? 0, maintenance: bakim });
  }

  // Bakım modu: yazma/okuma API'leri kapalı, arayüz açık (istemci kuyruğu korunur).
  // İSTİSNA: yönetici bakım anahtarını kapatabilsin (/api/yonetim/bakim — oturum kontrolü içeride).
  // İstisna: bakım anahtarı + yedek uçları (panel bakım sırasında da çalışabilsin;
  // geri yükleme zaten "bakım açık" şartını kendi içinde denetler).
  // Giriş/oturum da açık kalmalı: aksi hâlde bakım modunu kapatacak yönetici giriş yapamaz.
  const bakimIstisna =
    url.pathname === "/api/giris" ||
    url.pathname === "/api/oturum" ||
    url.pathname === "/api/yonetim/bakim" ||
    url.pathname === "/api/yonetim/yedekler" ||
    url.pathname.startsWith("/api/yonetim/yedek/") ||
    url.pathname.startsWith("/api/yonetim/zaman/");
  if (bakim && url.pathname.startsWith("/api/") && !bakimIstisna) {
    return Response.json(
      { error: "Kısa bakım yapılıyor. İşlemleriniz kaydedildi, bağlantı gelince otomatik gönderilecek.", code: "maintenance" },
      { status: 503, headers: { "cache-control": "no-store", "retry-after": "60" } },
    );
  }
  if (url.pathname.startsWith("/api/")) {
    // Faz E: tek istekte birden çok sorgu → oturum birincil kopyaya sabitlenir (replica beklemesi yok)
    const d1 = (env.DB as any).withSession ? (env.DB as any).withSession("first-primary") : env.DB;
    return handleApi(request, { ...env, DB: d1 });
  }
  // panel.<alan> → yönetici paneli: kök adres /admin'e gider (Mini App kapalı)
  // Not: kurye-proxy Host'u workers.dev'e çevirdiği için orijinal host X-Forwarded-Host'ta gelir.
  const istekHost = request.headers.get("x-forwarded-host") || url.hostname;
  const panelHost = /^panel\./i.test(istekHost);

  // Kanonik alan adı: panel.packonexpress.com — eski kurye.<alan> sayfaları 301 ile taşınır.
  // API / webhook / sağlık / asset istekleri YÖNLENDİRİLMEZ: kurulu APK ve eski PWA çalışmaya devam eder.
  const SAYFA_YOLLARI = new Set([
    "/", "/index.html", "/app", "/app/",
    "/admin", "/admin.html", "/restoran", "/restoran.html",
    "/kurye", "/kurye.html", "/indir", "/indir/", "/gizlilik", "/gizlilik/", "/vardiya", "/vardiya.html",
  ]);
  if (/^kurye\./i.test(istekHost) && SAYFA_YOLLARI.has(url.pathname)) {
    return Response.redirect(`https://panel.packonexpress.com${url.pathname}${url.search}`, 301);
  }
  // panel kökü → yönetici paneli. `/app` (Mini App) KORUNUR: Telegram içinden açılan kurye arayüzü.
  if (panelHost && (url.pathname === "/" || url.pathname === "/index.html")) {
    return Response.redirect(new URL("/admin", url).toString(), 302);
  }
  if (["/app", "/app/"].includes(url.pathname) && env.ASSETS) {
    const asset = await env.ASSETS.fetch(new Request(new URL("/?v=9", url), request));
    const headers = new Headers(asset.headers);
    headers.set("cache-control", "no-store, max-age=0");
    return new Response(asset.body, { status: 200, headers });
  }
  if ((url.pathname === "/gizlilik" || url.pathname === "/gizlilik/") && env.ASSETS) {
    const asset = await env.ASSETS.fetch(new Request(new URL("/gizlilik", url), request));
    const headers = new Headers(asset.headers);
    headers.set("cache-control", "no-store, max-age=0");
    return new Response(asset.body, { status: asset.status, headers });
  }
  if ((url.pathname === "/indir" || url.pathname === "/indir/") && env.ASSETS) {
    const asset = await env.ASSETS.fetch(new Request(new URL("/indir", url), request));
    const headers = new Headers(asset.headers);
    headers.set("cache-control", "no-store, max-age=0");
    return new Response(asset.body, { status: asset.status, headers });
  }
  if (url.pathname === "/kurye" && env.ASSETS) {
    const asset = await env.ASSETS.fetch(new Request(new URL("/kurye", url), request));
    const headers = new Headers(asset.headers);
    headers.set("cache-control", "no-store, max-age=0");
    return new Response(asset.body, { status: asset.status, headers });
  }
  if (url.pathname === "/restoran" && env.ASSETS) {
    const asset = await env.ASSETS.fetch(new Request(new URL("/restoran", url), request));
    const headers = new Headers(asset.headers);
    headers.set("cache-control", "no-store, max-age=0");
    return new Response(asset.body, { status: asset.status, headers });
  }
  if (url.pathname === "/vardiya" && env.ASSETS) {
    const asset = await env.ASSETS.fetch(new Request(new URL("/vardiya", url), request));
    const headers = new Headers(asset.headers);
    headers.set("cache-control", "no-store, max-age=0");
    return new Response(asset.body, { status: asset.status, headers });
  }
  if (["/", "/index.html", "/admin", "/admin.html"].includes(url.pathname) && env.ASSETS) {
    const target = url.pathname === "/admin" || url.pathname === "/admin.html" ? "/admin" : "/";
    const asset = await env.ASSETS.fetch(new Request(new URL(target, url), request));
    const headers = new Headers(asset.headers);
    headers.delete("cache-control");
    headers.delete("etag");
    headers.set("cache-control", "no-store, max-age=0");
    return new Response(asset.body, { status: asset.status, headers });
  }
  // F4: Telegram tamamen kapatılabilir (env TELEGRAM_KAPALI=1) — uygulama çalışmaya devam eder
  if (String(env.TELEGRAM_KAPALI || "") === "1" && url.pathname.startsWith("/webhook")) {
    return new Response("telegram disabled", { status: 410 });
  }
  if (url.pathname !== "/webhook" || request.method !== "POST") return new Response("not found", { status: 404 });
  const secret = request.headers.get("x-telegram-bot-api-secret-token");
  if (env.WEBHOOK_SECRET && secret !== env.WEBHOOK_SECRET) return new Response("forbidden", { status: 403 });
  let update: any;
  try { update = await request.json(); } catch { return new Response("bad request", { status: 400 }); }
  const bot = new Bot(env);
  await db.ensureSeeds((env.REGIONS || "Kadıköy,Üsküdar,Ataşehir").split(",").map((s) => s.trim()).filter(Boolean));
  // medya uyarısı zamanlaması (mevcut davranış korunur)
  void MEDIA_NOTICE_SECONDS;
  try {
    await bot.process(update);
  } catch (e: any) {
    await db.log("error", "sistem", null, "webhook: " + (e?.message || e));
    console.error("update failed", e);
  }
  return new Response("ok");
}