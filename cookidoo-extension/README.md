# Spíž → Cookidoo (Chrome extension)

Adds a **Do Cookidoo** button to recipes in the pantry app (food.force.local). One click creates
the whole recipe in Cookidoo → Mé recepty → Vytvořené recepty: ingredients, steps with TM7
setting chips, linked ingredients, portions, times, tips, device TM7.

It uses the same requests as the Cookidoo web editor, from a cookidoo.cz tab, so it works with
your normal Cookidoo login. No password is stored anywhere.

## Install (once)
1. Chrome → `chrome://extensions` → turn on **Developer mode** (top right).
2. **Load unpacked** → choose this folder (`cookidoo-extension`).
3. Be logged in on cookidoo.cz in the same Chrome profile.
4. Reload the pantry page. Recipes that have a Cookidoo version now show **Do Cookidoo**.

After changing files here: `chrome://extensions` → the extension's reload icon, then reload the pantry page.

## How it works
- `content.js` runs on the pantry page. It marks the page (`data-cookidoo-ext`) and relays the
  page's `postMessage({source: "food-app", type: "cookidoo-push", recipe})` to the extension.
- `background.js` opens a cookidoo.cz tab and runs `pushRecipeToCookidoo` (`cookidoo.js`) in it:
  1. `POST /created-recipes/cs` with JSON `{"recipeName": "…"}` creates an empty recipe and returns `{recipeId, …}`.
     (The editor uses a native form post; the same thing sent by `fetch()` as a form gets HTTP 415.)
  2. `PATCH /created-recipes/cs/<id>` with JSON fills it in.
  Then the tab shows the finished recipe.

## Recipe JSON
Served by `api.php?r=cookidoo&slug=<slug>` from `/var/www/food/recipes/<slug>.cookidoo.json`:

```json
{
  "name": "Ovesná kaše s jablkem a skořicí",
  "portions": 1, "prepMin": 2, "totalMin": 10,
  "ingredients": ["150 g jablka (1 jablko), bez jádřince, na čtvrtky", "50 g ovesných vloček"],
  "steps": [
    ["Do mixovací nádoby vložte ", {"ing": 1}, " a nastrouhejte ", {"sec": 3, "speed": 5}, "."],
    ["Přidejte ", {"ing": 2}, " a vařte ", {"min": 8, "temp": 90, "rev": true, "speed": 1}, "."]
  ],
  "hints": "…"
}
```

- `{"ing": n}`: chip for ingredient n (1-based); it shows the ingredient's text.
- `{"min", "sec", "temp", "rev", "speed"}`: Thermomix setting chip. Cookidoo's PATCH format for it
  is `{"type": "TTS", "data": {"speed": "1", "time": 480, "direction": "CCW", "temperature": {"value": "90", "unit": "C"}}}`,
  and the chip text is e.g. `8 min./90°C//rychlost 1` (U+E003 is the reverse glyph).
- Varoma: `{"min": 25, "temp": "Varoma", "speed": 4}`, chip text `25 min./Varoma/rychlost 4`, data `temperature: {"value": "varoma"}`.
- Not mapped yet: TM7 programs (Restování, Vaření v páře…). Write those steps as plain text.

The API is undocumented. If Vorwerk changes it, the button reports the HTTP error; fill the recipe
in the Cookidoo editor by hand in the meantime.
