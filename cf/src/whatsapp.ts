import type { Env } from "./types";
import { dialNumber } from "./util";

/**
 * WhatsApp Cloud API (Meta) ile doğrulama kodu gönderimi.
 * Gerekli sırlar: WA_TOKEN (kalıcı erişim jetonu) + WA_PHONE_ID (gönderen numara kimliği).
 * Şablon: WA_SABLON (ör. "packon_dogrulama") · dil: WA_DIL (varsayılan "tr").
 * Şablon tanımlıysa Meta şablonu kullanılır (24 saat penceresi dışında da gider);
 * tanımlı değilse düz metin denenir (yalnız kullanıcı son 24 saatte yazdıysa gider).
 */

const SURUM = "v21.0";

export function waAktif(env: Env): boolean {
  return !!(env.WA_TOKEN && env.WA_PHONE_ID);
}

/** "+90 5xx…" → "905xxxxxxxxx" (Meta E.164, artı yok). */
export function waNumara(phone: string | null | undefined): string {
  const e164 = dialNumber(phone || "");
  return (e164 || "").replace(/\D/g, "");
}

export function maskele(phone: string | null | undefined): string {
  const rakam = (phone || "").replace(/\D/g, "");
  if (rakam.length < 4) return "•••";
  return "••• ••• " + rakam.slice(-2) + " " + rakam.slice(-2);
}

export interface GonderimSonuc {
  ok: boolean;
  hata?: string;
  /** Yalnız WA_KURU=1 (test/kuru çalışma) modunda dolu: gerçek gönderim yapılmaz. */
  kod?: string;
}

export async function kodGonder(env: Env, phone: string | null | undefined, kod: string): Promise<GonderimSonuc> {
  const to = waNumara(phone);
  if (!to) return { ok: false, hata: "telefon_yok" };
  if (!waAktif(env)) return { ok: false, hata: "yapilandirilmadi" };

  // Kuru çalışma: ağa çıkmadan kodu döndürür (WA_KURU sırrı yalnız test ortamında tanımlanır).
  if (String(env.WA_KURU || "") === "1") return { ok: true, kod };

  const sablon = String(env.WA_SABLON || "").trim();
  const dil = String(env.WA_DIL || "tr").trim();
  const mesaj = sablon
    ? {
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to,
        type: "template",
        template: {
          name: sablon,
          language: { code: dil },
          components: [{ type: "body", parameters: [{ type: "text", text: kod }] }],
        },
      }
    : {
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to,
        type: "text",
        text: { preview_url: false, body: `PackOn Express doğrulama kodunuz: ${kod}\nKodu kimseyle paylaşmayın.` },
      };

  try {
    const r = await fetch(`https://graph.facebook.com/${SURUM}/${env.WA_PHONE_ID}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${env.WA_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify(mesaj),
    });
    if (r.ok) return { ok: true };
    const govde = await r.text().catch(() => "");
    return { ok: false, hata: `http_${r.status}:${govde.slice(0, 200)}` };
  } catch (e) {
    return { ok: false, hata: String((e as Error).message || e).slice(0, 200) };
  }
}