// Creates one recipe in Cookidoo ("Vytvořené recepty") from our recipe JSON.
// Runs INSIDE a cookidoo.cz tab (chrome.scripting.executeScript), so the requests are
// first-party and use the user's own login, exactly like the Cookidoo web editor.
// Must stay self-contained: executeScript serialises this one function.
//
// Recipe JSON (recipes/<slug>.cookidoo.json on the pantry site):
//   { name, portions, prepMin, totalMin, hints,
//     ingredients: ["150 g jablka …", …],
//     steps: [ ["Do mixovací nádoby vložte ", {ing: 1}, " a nastrouhejte ", {sec: 3, speed: 5}, "."], … ] }
//   {ing: n}  = chip for ingredient n (1-based); the chip shows the ingredient text.
//   {min, sec, temp, speed, rev} = Thermomix setting chip (TTS), e.g. {min: 8, temp: 90, rev: true, speed: 1}.
async function pushRecipeToCookidoo(recipe, opts) {
  // Never throw across executeScript: errors come back as {error}.
  try { return await run(); } catch (e) { return { error: e.message || String(e) }; }

  async function run() {
  const base = '/created-recipes/cs';

  function settingText(s) {
    const parts = [];
    const time = [];
    if (s.min) time.push(`${s.min} min.`);
    if (s.sec) time.push(`${s.sec} sek.`);
    if (time.length) parts.push(time.join(' '));
    if (s.temp != null) parts.push(isVaroma(s) ? 'Varoma' : `${s.temp}°C`);
    if (s.rev) parts.push('');              // Cookidoo's "reverse" glyph
    parts.push(`rychlost ${s.speed}`);
    return parts.join('/');
  }
  function settingData(s) {
    const d = { speed: String(s.speed), time: (s.min || 0) * 60 + (s.sec || 0) };
    if (s.rev) d.direction = 'CCW';
    // Varoma is stored as {value: "varoma"} (Cookidoo drops the unit).
    if (s.temp != null) d.temperature = isVaroma(s) ? { value: 'varoma' } : { value: String(s.temp), unit: 'C' };
    return d;
  }
  function isVaroma(s) { return typeof s.temp === 'string' && /^varoma$/i.test(s.temp); }
  function build(r) {
    const instructions = r.steps.map((segs, si) => {
      let text = '';
      const annotations = [];
      for (const seg of segs) {
        if (typeof seg === 'string') { text += seg; continue; }
        if (seg.ing != null) {
          const t = r.ingredients[seg.ing - 1];
          if (t == null) throw new Error(`Krok ${si + 1}: ingredience ${seg.ing} neexistuje.`);
          annotations.push({ type: 'INGREDIENT', position: { offset: text.length, length: t.length },
            data: { description: { text: t, annotations: [] } } });
          text += t;
        } else if (seg.speed != null) {
          const t = settingText(seg);
          annotations.push({ type: 'TTS', position: { offset: text.length, length: t.length }, data: settingData(seg) });
          text += t;
        } else throw new Error(`Krok ${si + 1}: neznámý úsek ${JSON.stringify(seg)}`);
      }
      return { type: 'STEP', text, annotations };
    });
    const body = {
      name: r.name,
      ingredients: r.ingredients.map((text) => ({ type: 'INGREDIENT', text })),
      instructions,
      tools: ['TM7'],
      yield: { value: r.portions || 1, unitText: 'portion' },
    };
    if (r.prepMin) body.prepTime = r.prepMin * 60;
    if (r.totalMin) body.totalTime = r.totalMin * 60;
    if (r.hints) body.hints = r.hints;
    return body;
  }

  const body = build(recipe);
  if (opts && opts.dryRun) return { body };

  // 1) Create the empty recipe. A fetch() form post gets HTTP 415; JSON {recipeName} returns {recipeId, …}.
  const created = await fetch(base, {
    method: 'POST', credentials: 'same-origin',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ recipeName: recipe.name }),
  });
  if (/login|ciam|auth/i.test(created.url)) throw new Error('Nejsi přihlášený v Cookidoo. Přihlas se na cookidoo.cz a zkus to znovu.');
  let id = null;
  try { id = (await created.json()).recipeId; } catch (e) { /* not JSON */ }
  if (!created.ok || !/^[0-9A-Z]{26}$/.test(id || '')) throw new Error(`Cookidoo recept nezaložilo (HTTP ${created.status}).`);

  // 2) Fill everything in one PATCH (what the editor sends piece by piece).
  const res = await fetch(`${base}/${id}`, {
    method: 'PATCH', credentials: 'same-origin',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Cookidoo odmítlo obsah receptu (HTTP ${res.status}). Prázdný recept „${recipe.name}“ zůstal v Mých receptech.`);
  const saved = (await res.json()).recipeContent || {};
  const chips = (saved.instructions || []).reduce((n, s) => n + (s.annotations || []).length, 0);
  return { id, url: `${location.origin}${base}/${id}`, steps: (saved.instructions || []).length, chips };
}
}
