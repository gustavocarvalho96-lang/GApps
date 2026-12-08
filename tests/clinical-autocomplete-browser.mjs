import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ? pathToFileURL(process.env.PLAYWRIGHT_MODULE).href : 'playwright');
const browser = await chromium.launch({ headless: true, executablePath: process.env.BROWSER_EXECUTABLE });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', error => errors.push(error.message));
try {
  await page.setContent('<style>.hidden{display:none}textarea{width:600px;height:200px}</style><div><textarea id="area"></textarea></div>');
  await page.evaluate(() => {
    window.state = { allergies: [] }; window.saves = 0;
    window.saveAllergies = () => { window.savedAllergies = [...state.allergies]; };
    window.saveAnamneseDraft = () => { window.saves++; };
    window.div = className => { const el = document.createElement('div'); el.className = className; return el; };
    window.textButton = (text, className, callback) => { const el = document.createElement('button'); el.textContent = text; el.className = className; el.onclick = callback; return el; };
  });
  const appSource = await readFile(new URL('../Apps/GPlantao/app.js', import.meta.url), 'utf8');
  await page.addScriptTag({ content: appSource.slice(0, appSource.indexOf('var ANAMNESE_PRE_MED_TRAMAL_TEXT')) });
  for (const file of ['plantao-alergias-inline.js', 'plantao-ap-inline.js', 'plantao-muc-inline.js']) await page.addScriptTag({ content: await readFile(new URL('../Apps/GPlantao/' + file, import.meta.url), 'utf8') });
  await page.evaluate(() => {
    const area = document.querySelector('textarea');
    // Exercise matching independently; schedule UI is covered in muc-schedule-browser.mjs.
    mountMucSchedule = () => () => {};
    area.oninput = () => { state.editableText = area.value; syncInlineAllergies(area); };
    mountInlineAllergies(area, area.parentNode); mountInlineAp(area); mountInlineMuc(area);
  });
  const area = page.locator('textarea');
  const reset = async (value = '# AP : \n# MUC : ') => { await area.evaluate((el, text) => { el.value = text; el.focus(); el.setSelectionRange(text.length, text.length); }, value); };
  for (const [section, fragment] of [['AP', 'lipid'], ['MUC', 'art'], ['Alergia', 'pirona']]) {
    const prefix = '# ' + section + ' : ';
    await reset(prefix);
    await area.pressSequentially(fragment);
    assert.equal(await area.inputValue(), prefix + fragment);
    assert.equal(await page.locator('[class*="inline-"][class$="-panel"]:not(.hidden) .allergy-chip').count(), 0);
  }
  await reset('# AP : '); await area.pressSequentially('di');
  assert.equal(await area.inputValue(), '# AP : di');
  assert.ok(await page.locator('.inline-ap-panel:not(.hidden) .allergy-chip').count() > 1);
  await area.pressSequentially('s'); assert.equal(await area.inputValue(), '# AP : Dislipidemia | ');
  await reset('# AP : '); await area.pressSequentially('av'); assert.equal(await area.inputValue(), '# AP : AVC prévio | ');
  await reset(); await area.pressSequentially('met'); assert.match(await area.inputValue(), /MUC : met$/);
  await area.pressSequentially('f'); assert.match(await area.inputValue(), /MUC : Metformina \| $/);
  await reset(); await area.pressSequentially('lo'); assert.match(await area.inputValue(), /MUC : Losartana \| $/);
  assert.equal(await page.evaluate(() => state.editableText === document.querySelector('textarea').value && saves > 0), true);
  await reset('# AP : HAS | \n# MUC : Losartana | '); await area.pressSequentially('lo'); assert.equal(await area.inputValue(), '# AP : HAS | \n# MUC : Losartana | ');
  await reset('# MUC : metfo'); await area.press('Backspace'); assert.equal(await area.inputValue(), '# MUC : metf');
  await reset('# MUC : Losartana'); await area.press('ArrowLeft'); await area.press('ArrowLeft'); await area.press('x'); assert.equal(await area.inputValue(), '# MUC : Losartaxna');
  await reset('# MUC : '); await area.pressSequentially('zzzz'); assert.equal(await area.inputValue(), '# MUC : zzzz');
  await reset('# MUC : '); await area.pressSequentially('val'); assert.equal(await area.inputValue(), '# MUC : Ácido valproico | ');
  await reset('# MUC : met'); await area.dispatchEvent('input', { inputType: 'insertCompositionText', isComposing: true }); assert.equal(await area.inputValue(), '# MUC : met');
  await reset('# MUC : met'); await area.dispatchEvent('click'); await page.getByRole('button', { name: 'Metformina', exact: true }).click(); assert.equal(await area.inputValue(), '# MUC : Metformina | ');
  await reset('# Alergia : '); await area.pressSequentially('di'); assert.equal(await area.inputValue(), '# Alergia : di');
  assert.ok(await page.locator('.inline-allergy-panel:not(.hidden) .allergy-chip').count() > 1);
  await area.pressSequentially('p'); assert.equal(await area.inputValue(), '# Alergia : Dipirona | ');
  assert.deepEqual(await page.evaluate(() => savedAllergies), ['Dipirona']);
  await reset('# AP : HAS\n# Alergia : Dipirona | \n# MUC : Losartana');
  await area.evaluate(el => { const pos = el.value.indexOf(' | ') + 3; el.setSelectionRange(pos, pos); });
  await area.pressSequentially('am'); assert.equal(await area.inputValue(), '# AP : HAS\n# Alergia : Dipirona | Amoxicilina | \n# MUC : Losartana');
  await reset('# Alergia : Dipirona | '); await area.pressSequentially('dip'); assert.equal(await area.inputValue(), '# Alergia : Dipirona | ');
  await reset('# Alergia : Nega alergias medicamentosas | '); await area.pressSequentially('dip'); assert.equal(await area.inputValue(), '# Alergia : Dipirona | ');
  await reset('# Alergia : dipir'); await area.press('Backspace'); assert.equal(await area.inputValue(), '# Alergia : dipi');
  await reset('# Alergia : Dipirona'); await area.press('ArrowLeft'); await area.press('x'); assert.equal(await area.inputValue(), '# Alergia : Dipironxa');
  await reset('# Alergia : '); await area.pressSequentially('zzzz'); assert.equal(await area.inputValue(), '# Alergia : zzzz');
  await reset('# Alergia : di'); await area.dispatchEvent('click'); await page.getByRole('button', { name: 'Dipirona', exact: true }).click(); assert.equal(await area.inputValue(), '# Alergia : Dipirona | ');
  await reset('# Alergia : dip'); await area.dispatchEvent('input', { inputType: 'insertCompositionText', isComposing: true }); assert.equal(await area.inputValue(), '# Alergia : dip');
  assert.deepEqual(errors, []);
  console.log('PASS: AP, MUC e Alergia completam só resultado único; ambiguidade, acentos, aliases, duplicatas, exclusão, edição, persistência e seleção manual.');
} finally { await browser.close(); }
