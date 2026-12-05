// kurye-proxy — kurye./panel. host'larını gerçek Worker'a yönlendirir.
// panel.* kökü yönetim paneline gider; orijinal host X-Forwarded-Host ile iletilir.
export default {
  async fetch(request) {
    const gelen = new URL(request.url);
    const hedefHost = "telegram-kurye-botu.packonexpress.workers.dev";

    // panel.<alan> kökü yönetim paneline gider. `/app` (Mini App) KORUNUR:
    // Telegram içinden açılan kurye arayüzü hâlâ çalışsın (redirect Worker'da da yok).
    if (/^panel\./i.test(gelen.hostname)) {
      const yol = gelen.pathname;
      if (yol === "/" || yol === "/index.html") {
        return Response.redirect(`https://${gelen.hostname}/giris`, 302);
      }
    }

    const url = new URL(request.url);
    url.protocol = "https:";
    url.hostname = hedefHost;
    const headers = new Headers(request.headers);
    headers.set("host", hedefHost);
    headers.set("x-forwarded-host", gelen.hostname);
    headers.set("x-forwarded-proto", "https");
    const init = {
      method: request.method,
      headers,
      body: request.method === "GET" || request.method === "HEAD" ? undefined : request.body,
      redirect: "manual",
    };
    return fetch(new Request(url.toString(), init));
  },
};
