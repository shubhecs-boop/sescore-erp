// Service worker registration with iframe & Lovable-preview guards.
// PWA features only activate on the deployed app — never inside the editor preview.

export function registerPWA() {
  if (typeof window === "undefined") return;
  if (!("serviceWorker" in navigator)) return;

  const isInIframe = (() => {
    try { return window.self !== window.top; } catch { return true; }
  })();
  const host = window.location.hostname;
  const isLocalDev = host === "localhost" || host === "127.0.0.1";
  const isPreviewHost =
    host.includes("id-preview--") ||
    host.includes("preview--") ||
    host.includes("lovableproject.com") ||
    host.includes("lovableproject-dev.com");

  if (isLocalDev || isInIframe || isPreviewHost) {
    // Defensive cleanup if a prior registration leaked into preview
    navigator.serviceWorker.getRegistrations().then((regs) => regs.forEach((r) => r.unregister())).catch(() => {});
    return;
  }

  // Lazy import so workbox-window is not pulled into the preview bundle path
  import("workbox-window").then(({ Workbox }) => {
    const wb = new Workbox("/sw.js", { scope: "/" });
    wb.addEventListener("waiting", () => {
      // Activate new SW immediately on next reload
      wb.messageSkipWaiting();
    });
    wb.addEventListener("controlling", () => {
      // A new version took over — soft refresh to pick it up
      window.location.reload();
    });
    wb.register().catch((e) => console.warn("[pwa] register failed", e));
  });
}
