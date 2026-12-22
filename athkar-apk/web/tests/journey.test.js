const test = require("node:test");
const assert = require("node:assert/strict");
const { launch, openApp } = require("./helpers");
let b;
test.before(async () => { b = await launch(); });
test.after(async () => { await b.close(); });

test("home is compact and orders prayer before the time-appropriate dhikr", async () => {
  const { page, errors } = await openApp(b, {});
  const order = await page.evaluate(() => {
    const ids = ["nextp", "nowcard", "searchopen", "openAllDhikr"];
    return ids.map(id => [...document.querySelector("#home .hbody").children].findIndex(x => x.id === id));
  });
  assert.ok(order.every(x => x >= 0));
  assert.deepEqual(order, [...order].sort((a,b) => a-b));
  assert.equal(await page.locator("#journey").count(), 0);
  assert.equal(await page.locator("#daily").count(), 0);
  assert.deepEqual(errors, []);
});

test("all adhkar screen contains main and secondary categories with icons", async () => {
  const { page, errors } = await openApp(b, {});
  await page.click("#openAllDhikr");
  assert.equal(await page.locator("#alladhkar").isVisible(), true);
  assert.ok(await page.locator("#rings .ringbtn").count() >= 5);
  assert.ok(await page.locator("#cats .cat").count() >= 10);
  assert.equal(await page.locator("#cats .cat:not(:has(.cat-icon))").count(), 0);
  assert.deepEqual(errors, []);
});

test("calendar displays Hijri and Gregorian dates", async () => {
  const { page, errors } = await openApp(b, {});
  await page.click("#tab_stats");
  assert.notEqual((await page.locator("#hijriToday").textContent()).trim(), "—");
  assert.notEqual((await page.locator("#gregToday").textContent()).trim(), "—");
  assert.equal(await page.locator("#stats .pgt").textContent(), "التقويم");
  assert.deepEqual(errors, []);
});

test("Quran and Sunnah screen exposes page, surah and hadith search modes", async () => {
  const { page, errors } = await openApp(b, {});
  await page.click("#tab_quran");
  assert.equal(await page.locator("#quran").isVisible(), true);
  assert.equal(await page.locator('[data-view="page"]').count(), 1);
  assert.equal(await page.locator('[data-view="surah"]').count(), 1);
  assert.equal(await page.locator('[data-source="hadith"]').count(), 1);
  assert.deepEqual(errors, []);
});

test("search index includes current favourites and custom dhikr", async () => {
  const { page } = await openApp(b, {});
  const entries = await page.evaluate(() => {
    FAV.push({ tag: "اختبار مفضل", n: 1, t: "دعاء تجريبي للمفضلة", f: "", r: "" });
    CUSTOM.push({ t: "دعاء خاص لاختبار البحث", n: 2 });
    refreshDyn();
    return searchIndex().filter(x => x.m === "fav" || x.m === "custom").map(x => [x.m, x.k]);
  });
  assert.ok(entries.some(x => x[0] === "fav" && x[1].includes("دعاء تجريبي للمفضله")));
  assert.ok(entries.some(x => x[0] === "custom" && x[1].includes("دعاء خاص لاختبار البحث")));
});

test("opening a newly added custom dhikr from search opens the matching reader item", async () => {
  const { page } = await openApp(b, {});
  await page.evaluate(() => { CUSTOM.push({ t: "دعاء خاص لاختبار فتح نتيجة البحث", n: 2 }); });
  await page.click("#searchopen");
  await page.fill("#searchin", "دعاء خاص لاختبار فتح نتيجة البحث");
  await page.waitForTimeout(250);
  await page.locator(".sr").first().click();
  assert.equal(await page.evaluate(() => mode), "custom");
  assert.equal(await page.locator("#text").textContent(), "دعاء خاص لاختبار فتح نتيجة البحث");
});
