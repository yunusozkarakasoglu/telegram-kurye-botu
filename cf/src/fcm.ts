/* ==========================================================================
   fcm.ts — Firebase Cloud Messaging (HTTP v1) gönderimi
   Env: FCM_SERVICE_ACCOUNT (servis hesabı JSON'u, tek satır string)
   Sahipsiz/eksik yapılandırmada sessizce `null` döner (fail-soft).
   ========================================================================== */

type ServisHesabi = { project_id: string; client_email: string; private_key: string };

function b64u(bytes: ArrayBuffer | Uint8Array): string {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = "";
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function b64uCoz(s: string): Uint8Array {
  const t = s.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (s.length % 4)) % 4);
  const raw = atob(t);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export function servisHesabi(env: Record<string, unknown>): ServisHesabi | null {
  const ham = String(env.FCM_SERVICE_ACCOUNT || "");
  if (!ham) return null;
  try {
    const j = JSON.parse(ham);
    if (!j.project_id || !j.client_email || !j.private_key) return null;
    return { project_id: j.project_id, client_email: j.client_email, private_key: j.private_key };
  } catch {
    return null;
  }
}

/** Servis hesabı → OAuth2 erişim anahtarı (RS256 JWT, 55 dk önbellek). */
let onbellek: { token: string; bitis: number } | null = null;

async function erisimAnahtari(sa: ServisHesabi): Promise<string | null> {
  const simdi = Math.floor(Date.now() / 1000);
  if (onbellek && onbellek.bitis > simdi) return onbellek.token;

  const pem = sa.private_key.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const der = b64uCoz(pem);
  let anahtar: CryptoKey;
  try {
    anahtar = await crypto.subtle.importKey(
      "pkcs8", der as unknown as ArrayBuffer,
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  } catch {
    return null;
  }
  const enc = (o: unknown) => b64u(new TextEncoder().encode(JSON.stringify(o)));
  const govde = `${enc({ alg: "RS256", typ: "JWT" })}.${enc({
    iss: sa.client_email,
    scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token",
    iat: simdi,
    exp: simdi + 3600,
  })}`;
  const imza = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", anahtar, new TextEncoder().encode(govde));
  const jwt = `${govde}.${b64u(imza)}`;

  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${encodeURIComponent(jwt)}`,
  });
  if (!r.ok) return null;
  const j = await r.json() as { access_token?: string; expires_in?: number };
  if (!j.access_token) return null;
  onbellek = { token: j.access_token, bitis: simdi + Math.min(3300, j.expires_in ?? 3300) };
  return onbellek.token;
}

export type FcmSonuc = { ok: boolean; status?: number; neden?: string; token_olu?: boolean };

export async function fcmGonder(
  env: Record<string, unknown>, cihazToken: string, baslik: string, govde: string, url = "/kurye",
): Promise<FcmSonuc> {
  const sa = servisHesabi(env);
  if (!sa) return { ok: false, neden: "fcm_yok" };
  const erisim = await erisimAnahtari(sa);
  if (!erisim) return { ok: false, neden: "oauth" };
  try {
    const r = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
      method: "POST",
      headers: { Authorization: `Bearer ${erisim}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        message: {
          token: cihazToken,
          notification: { title: baslik, body: govde },
          data: { url },
          android: { priority: "high", notification: { icon: "ic_stat_icon_config_sample", click_action: "FCM_PLUGIN_ACTIVITY" } },
        },
      }),
    });
    if (r.ok) return { ok: true, status: r.status };
    const metin = await r.text();
    // UNREGISTERED / INVALID_ARGUMENT → token ölü
    const olu = /UNREGISTERED|INVALID_ARGUMENT|registration-token-not-registered/i.test(metin);
    return { ok: false, status: r.status, neden: metin.slice(0, 120), token_olu: olu };
  } catch (e) {
    return { ok: false, neden: String((e as Error)?.message || e).slice(0, 80) };
  }
}
