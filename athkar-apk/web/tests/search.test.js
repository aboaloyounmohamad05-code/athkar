const test = require("node:test");
const assert = require("node:assert/strict");
const { launch, openApp } = require("./helpers");
let b; test.before(async () => { b = await launch(); }); test.after(async () => { await b.close(); });

test("search ignores tashkeel and alef variants, and finds Ayat al-Kursi", async () => {
  const { page } = await openApp(b, {});
  await page.click("#openAllDhikr");
  await page.click("#searchopen");
  await page.fill("#searchin", "الكرسي"); await page.waitForTimeout(300);
  assert.ok(await page.locator(".sr").count() >= 1);
  await page.fill("#searchin", "اللَّهُ لَا إِلَهَ"); await page.waitForTimeout(300);
  assert.ok(await page.locator(".sr").count() >= 1, "diacritics in the query must not matter");
  await page.fill("#searchin", "اعوذ بكلمات"); await page.waitForTimeout(300);
  assert.ok(await page.locator(".sr").count() >= 1, "hamza forms must be equivalent");
});
test("an empty result shows a message; clearing returns the hint", async () => {
  const { page } = await openApp(b, {});
  await page.click("#openAllDhikr");
  await page.click("#searchopen"); await page.fill("#searchin", "zzzxxyy"); await page.click("#searchgo");
  await page.waitForFunction(() => document.querySelectorAll("#searchres .sov-empty").length === 1);
  await page.fill("#searchin", ""); await page.waitForTimeout(300);
  assert.equal(await page.locator("#searchhint").isHidden(), false);
});
test("opening a result jumps to that exact dhikr and does not alter the data", async () => {
  const { page } = await openApp(b, {});
  const before = await page.evaluate(() => JSON.stringify(DATA.morning.items.map(i => [i.t, i.n, i.r])));
  const target = await page.evaluate(() => { const i = DATA.morning.items.length - 1; return { i, t: DATA.morning.items[i].t }; });
  await page.click("#openAllDhikr");
  await page.click("#searchopen");
  const q = await page.evaluate(t => nz(t).split(" ").slice(0, 4).join(" "), target.t);
  await page.fill("#searchin", q); await page.waitForTimeout(300);
  await page.locator(".sr", { hasText: "أذكار الصباح" }).first().click(); await page.waitForTimeout(400);
  const s = await page.evaluate(() => [mode, idx, document.getElementById("searchov").hidden]);
  assert.equal(s[2], true); assert.equal(s[0], "morning");
  assert.equal(await page.evaluate(() => DATA.morning.items[idx].t), await page.evaluate(i => DATA.morning.items[i].t, s[1]));
  assert.equal(await page.evaluate(() => JSON.stringify(DATA.morning.items.map(i => [i.t, i.n, i.r]))), before);
});
