const test = require("node:test");
const assert = require("node:assert/strict");
const { launch, openApp } = require("./helpers");
let b;
test.before(async () => { b = await launch(); });
test.after(async () => { await b.close(); });

test("daily journey reflects today's completed sections and starts the next unfinished one", async () => {
  const { page, errors } = await openApp(b, {
    now: "2026-12-22T10:00:00+03:00",
    seed: { athkar_hist_v1: { "2026-12-22": { morning: 1, afterprayer: 1 } } }
  });
  assert.equal(await page.locator("#journeyCount").textContent(), "٢/٣");
  assert.equal(await page.locator('[data-journey="morning"] .journey-state').textContent(), "مكتمل ✓");
  assert.equal(await page.locator('[data-journey="afterprayer"] .journey-state').textContent(), "مكتمل ✓");
  assert.equal(await page.locator('[data-journey="evening"] .journey-state').textContent(), "ابدأ");
  await page.click("#journeyNext");
  assert.equal(await page.evaluate(() => mode), "evening");
  assert.deepEqual(errors, []);
});

test("journey completion is derived from existing history and does not create another storage key", async () => {
  const { page } = await openApp(b, {
    now: "2026-12-22T10:00:00+03:00",
    seed: { athkar_hist_v1: { "2026-12-22": { morning: 1, afterprayer: 1, evening: 1 } } }
  });
  assert.equal(await page.locator("#journeyCount").textContent(), "٣/٣");
  assert.equal(await page.locator("#journeyNext").isDisabled(), true);
  const keys = await page.evaluate(() => Object.keys(localStorage));
  assert.ok(keys.includes("athkar_hist_v1"));
  assert.ok(!keys.some(k => k.toLowerCase().includes("journey")));
});

test("search index includes current favourites and custom dhikr", async () => {
  const { page } = await openApp(b, {});
  const entries = await page.evaluate(() => {
    FAV.push({ tag: "اختبار مفضل", n: 1, t: "دعاء تجريبي للمفضلة", f: "", r: "" });
    CUSTOM.push({ t: "دعاء خاص لاختبار البحث", n: 2 });
    refreshDyn();
    return searchIndex().filter(x => x.m === "fav" || x.m === "custom").map(x => [x.m, x.k]);
  });
  assert.ok(entries.some(x => x[0] === "fav" && x[1].includes("دعاء تجريبي للمفضلة")));
  assert.ok(entries.some(x => x[0] === "custom" && x[1].includes("دعاء خاص لاختبار البحث")));
});

test("opening a newly added custom dhikr from search opens the matching reader item", async () => {
  const { page } = await openApp(b, {});
  await page.evaluate(() => {
    CUSTOM.push({ t: "دعاء خاص لاختبار فتح نتيجة البحث", n: 2 });
  });
  await page.click("#searchopen");
  await page.fill("#searchin", "دعاء خاص لاختبار فتح نتيجة البحث");
  await page.waitForTimeout(250);
  await page.locator(".sr").first().click();
  assert.equal(await page.evaluate(() => mode), "custom");
  assert.equal(await page.locator("#text").textContent(), "دعاء خاص لاختبار فتح نتيجة البحث");
});
