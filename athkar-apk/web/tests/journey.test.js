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
    const ids = ["nextp", "nowcard", "openAllDhikr"];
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

test("Quran and Sunnah open as separate libraries with 114 surah tiles and two hadith sources", async () => {
  const { page, errors } = await openApp(b, {});
  await page.click("#tab_quran");
  assert.equal(await page.locator("#quranHome").isVisible(), true);
  await page.click("#openQuranLibrary");
  await page.waitForFunction(() => document.querySelectorAll("#surahGrid .surah-card").length === 114);
  assert.equal(await page.locator("#quranSurahView").isVisible(), true);
  assert.equal(await page.locator("#surahGrid .surah-card").count(), 114);
  await page.click("#quranHomeBack");
  await page.click("#openSunnahLibrary");
  assert.equal(await page.locator('[data-hadith-source="bukhari"]').count(), 1);
  assert.equal(await page.locator('[data-hadith-source="muslim"]').count(), 1);
  await page.click('[data-hadith-source="bukhari"]');
  await page.waitForFunction(() => document.querySelectorAll("#hadithBooksGrid .hadith-book-card").length > 0);
  assert.ok(await page.locator("#hadithBooksGrid .hadith-book-card").count() > 0);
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
  await page.click("#openAllDhikr");
  await page.click("#openAllDhikr");
  await page.click("#searchopen");
  await page.fill("#searchin", "دعاء خاص لاختبار فتح نتيجة البحث");
  await page.waitForTimeout(250);
  await page.locator(".sr").first().click();
  assert.equal(await page.evaluate(() => mode), "custom");
  assert.equal(await page.locator("#text").textContent(), "دعاء خاص لاختبار فتح نتيجة البحث");
});

test("main navigation places settings last and keeps all adhkar reachable from home", async () => {
  const { page, errors } = await openApp(b, {});
  const ids = await page.locator("#tabbar .tab").evaluateAll(nodes => nodes.map(n => n.id));
  assert.deepEqual(ids, ["tab_home","tab_prayer","tab_stats","tab_quran","tab_settings"]);
  assert.equal(await page.locator("#tab_alladhkar").count(), 0);
  assert.equal(await page.locator("#tab_timedhikr").count(), 0);
  await page.click("#openAllDhikr");
  assert.equal(await page.locator("#alladhkar").isVisible(), true);
  await page.click("#tasbihEntry");
  assert.equal(await page.locator("#tasbih").isVisible(), true);
  await page.click("#tab_settings");
  assert.equal(await page.locator("#settings").isVisible(), true);
  assert.deepEqual(errors, []);
});

test("home search is isolated to dhikr and never mixes Quran results", async () => {
  const { page, errors } = await openApp(b, {});
  await page.click("#openAllDhikr");
  await page.click("#searchopen");
  await page.fill("#searchin", "الله");
  await page.click("#searchgo");
  await page.waitForFunction(() => document.querySelectorAll("#searchres .sr").length > 0);
  assert.equal(await page.locator("#searchres .quran-frequency-summary").count(), 0);
  assert.equal(await page.locator("#searchres .search-hit").count(), 0);
  assert.deepEqual(errors, []);
});

test("dhikr search suggests close Arabic spellings from dhikr only", async () => {
  const { page } = await openApp(b, {});
  await page.click("#openAllDhikr");
  await page.click("#searchopen");
  await page.fill("#searchin", "اللهمم");
  await page.click("#searchgo");
  await page.waitForFunction(() => document.querySelectorAll("#searchres .search-suggestion").length > 0);
  const suggestions = await page.locator("#searchres .search-suggestion").allTextContents();
  assert.ok(suggestions.includes("اللهم"));
});

test("Quran search is independent and highlights the selected ayah in the Mushaf", async () => {
  const { page, errors } = await openApp(b, {});
  await page.click("#tab_quran");
  await page.click("#openQuranLibrary");
  await page.click("#quranSearchToggle");
  await page.fill("#quranSearch", "الحمد لله");
  await page.waitForFunction(() => document.querySelectorAll("#quranSearchResults .search-hit").length > 0);
  await page.locator("#quranSearchResults .search-hit").first().click();
  await page.waitForFunction(() => document.querySelectorAll("#quranResults .qcf4-search-highlight").length > 0);
  assert.equal(await page.locator("#quranReaderView").isVisible(), true);
  assert.ok(await page.locator("#quranResults .qcf4-search-highlight").count() > 0);
  assert.deepEqual(errors, []);
});

test("timed-dhikr navigation tab is removed while the offline suggestion view remains in the app", async () => {
  const { page, errors } = await openApp(b, { now: "2026-12-23T09:00:00" });
  assert.equal(await page.locator("#tab_timedhikr").count(), 0);
  assert.equal(await page.locator("#timedhikr").count(), 1);
  assert.equal(await page.locator("#timedhikr").isVisible(), false);
  assert.deepEqual(errors, []);
});

test("Quran reader renders authentic QCF4 page glyphs with page-specific offline fonts", async () => {
  const { page, errors } = await openApp(b, {});
  await page.click("#tab_quran");
  await page.click("#openQuranLibrary");
  await page.waitForFunction(() => document.querySelectorAll("#surahGrid .surah-card").length === 114);
  await page.click('#surahGrid [data-surah="1"]');
  await page.waitForFunction(() => document.querySelectorAll("#quranResults .qcf4-page .qcf4-line").length >= 7);
  const first = await page.evaluate(() => ({
    page: document.querySelector(".qcf4-page")?.getAttribute("aria-label"),
    lines: document.querySelectorAll(".qcf4-page .qcf4-line").length,
    title: document.querySelector("#mushafTitle")?.textContent,
    surahLabel: document.querySelector("#quranSurahLabel")?.textContent,
    font: document.querySelector(".qcf4-word.type-word")?.style.fontFamily,
    loaded: document.fonts.check('20px "QCF4_Hafs_01"', String.fromCodePoint(0xF100)) &&
      document.fonts.check('20px "QCF4_QBSML"', String.fromCodePoint(0xF100))
  }));
  assert.match(first.page, /١/);
  assert.ok(first.lines >= 7);
  assert.ok(first.title.includes("ٱلْفَاتِحَةِ"), "reader title should match the fully vocalized surah name in the bundled Quran metadata");
  assert.ok(first.surahLabel.includes("ٱلْفَاتِحَةِ"), "QCF4 page metadata should keep the fully vocalized current surah label");
  assert.match(first.font, /QCF4_Hafs_01/);
  assert.equal(first.loaded, true);
  await page.evaluate(() => renderMushafPage(16));
  await page.waitForFunction(() => document.querySelector(".qcf4-page")?.getAttribute("aria-label")?.includes("١٦"));
  const next = await page.evaluate(() => ({
    font: document.querySelector(".qcf4-word.type-word")?.style.fontFamily,
    loaded: document.fonts.check('20px "QCF4_Hafs_02"', String.fromCodePoint(0xF100)),
    label: document.querySelector("#quranPageLabel")?.textContent
  }));
  assert.match(next.font, /QCF4_Hafs_02/);
  assert.equal(next.loaded, true);
  assert.ok(next.label.includes("١٦"));
  assert.deepEqual(errors, []);
});

test("light and dark themes keep visible contrast and focus indicators", async () => {
  const { page } = await openApp(b, {});
  // The navigation tabs animate color changes for 250ms. Disable motion in this
  // contrast assertion so it measures the settled theme colors, not a transition frame.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.click("#tab_quran");
  await page.click("#openQuranLibrary");
  const states = await page.evaluate(() => {
    const button = document.querySelector("#tab_prayer");
    const input = document.querySelector("#quranSearch");
    const root = document.documentElement;
    root.dataset.theme = "light";
    const light = { fg: getComputedStyle(button).color, bg: getComputedStyle(input).backgroundColor };
    root.dataset.theme = "dark";
    const dark = { fg: getComputedStyle(button).color, bg: getComputedStyle(input).backgroundColor };
    return { light, dark };
  });
  await page.click("#quranSearchToggle");
  const focus = await page.locator("#quranSearch").evaluate(input => ({
    active: document.activeElement === input,
    outline: getComputedStyle(input).outlineStyle,
    width: getComputedStyle(input).outlineWidth
  }));
  assert.notEqual(states.light.bg, states.dark.bg);
  assert.notEqual(states.light.fg, states.dark.fg);
  assert.equal(focus.active, true);
  assert.notEqual(focus.outline, "none");
  assert.notEqual(focus.width, "0px");
});

test("Sunnah book navigation shows offline hadiths from both sources without requiring a search term", async () => {
  const { page, errors } = await openApp(b, {});
  await page.click("#tab_quran");
  await page.click("#openSunnahLibrary");
  await page.click('[data-hadith-source="bukhari"]');
  await page.waitForFunction(() => document.querySelectorAll("#hadithBooksGrid .hadith-book-card").length > 0);
  const bukhariBooks = await page.locator("#hadithBooksGrid .hadith-book-card").allTextContents();
  assert.ok(bukhariBooks.some(x => x.includes("بدء الوحي")));
  await page.locator("#hadithBooksGrid .hadith-book-card").first().click();
  await page.waitForFunction(() => document.querySelectorAll("#hadithResults .hadith-hit p").length > 0);
  assert.ok(await page.locator("#hadithResults .hadith-hit p").count() > 0);
  await page.click("#hadithReaderBack");
  await page.click("#hadithBooksBack");
  await page.click('[data-hadith-source="muslim"]');
  await page.waitForFunction(() => document.querySelectorAll("#hadithBooksGrid .hadith-book-card").length > 0);
  await page.locator("#hadithBooksGrid .hadith-book-card").first().click();
  await page.waitForFunction(() => document.querySelector("#hadithResults .hadith-card-source")?.textContent.includes("صحيح مسلم"));
  assert.ok(await page.locator("#hadithResults .hadith-hit p").count() > 0);
  assert.deepEqual(errors, []);
});
