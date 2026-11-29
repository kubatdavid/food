// Bridge between the pantry page and the extension. The page asks with
// window.postMessage({source: "food-app", type: "cookidoo-push", slug, recipe}) and gets
// {source: "food-ext", type: "cookidoo-result", slug, ok, url, steps, chips | error} back.
document.documentElement.dataset.cookidooExt = "1";   // lets the page show the "Do Cookidoo" button

window.addEventListener("message", (ev) => {
  const d = ev.data;
  if (ev.source !== window || ev.origin !== location.origin || !d || d.source !== "food-app" || d.type !== "cookidoo-push") return;
  const reply = (r) => window.postMessage({ source: "food-ext", type: "cookidoo-result", slug: d.slug, ...r }, location.origin);
  try {
    chrome.runtime.sendMessage({ type: "cookidoo-push", recipe: d.recipe }, (r) => {
      if (chrome.runtime.lastError) reply({ ok: false, error: chrome.runtime.lastError.message });
      else reply(r || { ok: false, error: "Rozšíření neodpovědělo." });
    });
  } catch (e) {
    reply({ ok: false, error: "Rozšíření bylo aktualizováno, obnov stránku (F5)." });
  }
});
