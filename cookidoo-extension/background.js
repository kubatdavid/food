// Receives a recipe from the pantry page (content.js) and creates it in Cookidoo by running
// pushRecipeToCookidoo (cookidoo.js) inside a cookidoo.cz tab, i.e. with the user's own login.
importScripts("cookidoo.js");

const LIST = "https://cookidoo.cz/created-recipes/cs";

function valid(r) {
  return r && typeof r.name === "string" && r.name.trim() &&
    Array.isArray(r.ingredients) && r.ingredients.every((i) => typeof i === "string") &&
    Array.isArray(r.steps) && r.steps.every(Array.isArray);
}

function waitForLoad(tabId) {
  return new Promise((resolve) => {
    const done = (id, info) => {
      if (id === tabId && info.status === "complete") { chrome.tabs.onUpdated.removeListener(done); resolve(); }
    };
    chrome.tabs.onUpdated.addListener(done);
    chrome.tabs.get(tabId, (t) => { if (t && t.status === "complete") { chrome.tabs.onUpdated.removeListener(done); resolve(); } });
  });
}

async function push(recipe) {
  if (!valid(recipe)) throw new Error("Neplatný recept (chybí název, suroviny nebo kroky).");
  // A fresh background tab on the recipe list; the requests run there as first-party requests.
  const tab = await chrome.tabs.create({ url: LIST, active: false });
  await waitForLoad(tab.id);
  const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: pushRecipeToCookidoo, args: [recipe, {}] });
  const result = res && res.result;
  if (!result || result.error) {
    await chrome.tabs.remove(tab.id);
    throw new Error(result && result.error ? result.error : "Cookidoo stránka nevrátila výsledek (přihlášení?).");
  }
  // Show the finished recipe in that tab.
  await chrome.tabs.update(tab.id, { url: result.url, active: true });
  return result;
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || msg.type !== "cookidoo-push") return;
  push(msg.recipe)
    .then((r) => sendResponse({ ok: true, ...r }))
    .catch((e) => sendResponse({ ok: false, error: e.message || String(e) }));
  return true;   // async response
});
