const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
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

test("main navigation follows the requested six-section order and keeps secondary tools accessible", async () => {
  const { page, errors } = await openApp(b, {});
  const ids = await page.locator("#tabbar .tab").evaluateAll(nodes => nodes.map(n => n.id));
  assert.deepEqual(ids, ["tab_home","tab_prayer","tab_timedhikr","tab_alladhkar","tab_stats","tab_quran"]);
  await page.click("#tab_alladhkar");
  assert.equal(await page.locator("#alladhkar").isVisible(), true);
  await page.click("#tasbihEntry");
  assert.equal(await page.locator("#tasbih").isVisible(), true);
  await page.click("#tab_home");
  await page.click("#settingsbtn");
  assert.equal(await page.locator("#settings").isVisible(), true);
  assert.deepEqual(errors, []);
});

test("time-appropriate dhikr tab selects the local-time section and opens its reader offline", async () => {
  const { page, errors } = await openApp(b, { now: "2026-12-23T09:00:00" });
  const expected = await page.evaluate(() => DATA[suggestMode()].title);
  await page.click("#tab_timedhikr");
  assert.equal(await page.locator("#timedhikr").isVisible(), true);
  assert.equal((await page.locator("#timeTitle").textContent()).trim(), expected);
  await page.click("#timeStart");
  assert.equal(await page.locator("#reader").isVisible(), true);
  assert.deepEqual(errors, []);
});

test("Quran reader separates basmala from verse one and loads the KFGQPC Mushaf font", async () => {
  const { page, errors } = await openApp(b, {});
  const q = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../../app/src/main/assets/data/quran-uthmani.json"), "utf8")).data;
  await page.click("#tab_quran");
  await page.evaluate(data => { qData = data; renderQuranPage(1); }, q);
  const firstPage = await page.evaluate(() => ({
    basmala: document.querySelectorAll("#quranResults .mushaf-basmala").length,
    first: document.querySelector("#quranResults .mushaf-text")?.textContent
  }));
  assert.equal(firstPage.basmala, 0);
  assert.equal(firstPage.first, "بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ");
  await page.evaluate(() => renderQuranPage(2));
  await page.evaluate(() => document.fonts.load('20px "KFGQPC-Uthmanic-Hafs"', "الٓمٓ"));
  const secondPage = await page.evaluate(() => ({
    basmala: document.querySelectorAll("#quranResults .mushaf-basmala").length,
    first: document.querySelector("#quranResults .mushaf-text")?.textContent,
    family: getComputedStyle(document.querySelector("#quranResults .mushaf-text")).fontFamily,
    loaded: document.fonts.check('20px "KFGQPC-Uthmanic-Hafs"', "الٓمٓ")
  }));
  assert.equal(secondPage.basmala, 1);
  assert.equal(secondPage.first, "الٓمٓ");
  assert.match(secondPage.family, /KFGQPC-Uthmanic-Hafs/);
  assert.equal(secondPage.loaded, true);
  assert.deepEqual(errors, []);
});

test("Quran uses the bundled KFGQPC Mushaf font and Sunnah browsing is Arabic and offline", async () => {
  const { page, errors } = await openApp(b, {});
  await page.click("#tab_quran");
  await page.waitForSelector(".mushaf-text");
  const font = await page.locator(".mushaf-text").first().evaluate(el => getComputedStyle(el).fontFamily);
  assert.match(font, /KFGQPC-Uthmanic-Hafs/);

  await page.click('[data-source="hadith"]');
  await page.waitForSelector("#hadithBrowser:not([hidden])");
  await page.waitForSelector("#quranResults .hadith-hit");
  const firstBookOptions = await page.locator("#hadithSection option").allTextContents();
  assert.ok(firstBookOptions.some(x => x.includes("بدء الوحي")));
  assert.ok(!firstBookOptions.some(x => /Revelation|Belief|Knowledge/.test(x)));

  await page.selectOption("#hadithBook", "muslim");
  await page.waitForFunction(() => [...document.querySelectorAll("#hadithSection option")].some(x => x.textContent.includes("الإيمان")));
  await page.waitForSelector("#quranResults .hadith-hit");
  assert.deepEqual(errors, []);
});

test("light and dark themes keep visible contrast and focus indicators", async () => {
  const { page } = await openApp(b, {});
  const states = await page.evaluate(() => {
    const button = document.querySelector("#tab_prayer");
    const panel = document.querySelector("#quran .panel");
    const input = document.querySelector("#quranSearch");
    const root = document.documentElement;
    root.dataset.theme = "light";
    const light = { fg: getComputedStyle(button).color, bg: getComputedStyle(panel).backgroundColor };
    root.dataset.theme = "dark";
    const dark = { fg: getComputedStyle(button).color, bg: getComputedStyle(panel).backgroundColor };
    input.focus();
    const outline = getComputedStyle(input).outlineStyle;
    return { light, dark, outline };
  });
  assert.notEqual(states.light.bg, states.dark.bg);
  assert.notEqual(states.light.fg, states.dark.fg);
  assert.notEqual(states.outline, "none");
});

test("Sunnah browser shows offline hadiths for both books without requiring a search term", async () => {
  const { page, errors } = await openApp(b, {});
  const dataDir = path.resolve(__dirname, "../../app/src/main/assets/data");
  const assets = {};
  for (const book of ["bukhari","muslim"]) {
    assets["data/"+book+"-meta.json"] = fs.readFileSync(path.join(dataDir,book+"-meta.json"),"utf8");
    assets["data/"+book+"-01.json"] = fs.readFileSync(path.join(dataDir,book+"-01.json"),"utf8");
    for (let i=2;i<=7;i++) assets["data/"+book+"-"+String(i).padStart(2,"0")+".json"] = "[]";
  }
  await page.evaluate(map => { window.AthkarApp = { readBundledAsset: name => map[name] || null }; }, assets);
  await page.click("#tab_quran");
  await page.click('[data-source="hadith"]');
  await page.waitForFunction(() => document.querySelectorAll("#quranResults .hadith-hit p").length > 0);
  const bukhari = await page.locator("#quranResults .hadith-hit").count();
  assert.ok(bukhari > 0);
  assert.equal(await page.locator("#hadithBrowser").isVisible(), true);
  await page.selectOption("#hadithBook","muslim");
  await page.waitForFunction(() => document.querySelector("#quranResults .hadith-hit b")?.textContent.includes("صحيح مسلم"));
  assert.ok(await page.locator("#quranResults .hadith-hit p").count() > 0);
  assert.deepEqual(errors, []);
});
