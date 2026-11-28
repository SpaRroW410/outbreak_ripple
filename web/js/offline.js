// Register the service worker so the app keeps working without internet (SDD 9, Phase 4).
// Skipped where service workers are unavailable (for example file:// pages).

/** Register sw.js; failures only mean the app is not available offline. */
export function registerServiceWorker() {
  if (!("serviceWorker" in navigator) || window.location.protocol === "file:") return;
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}
