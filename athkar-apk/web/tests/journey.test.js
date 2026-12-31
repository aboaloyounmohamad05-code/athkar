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
  const homeText = await page.locator("#home").innerText();
  assert.doesNotMatch(homeText, /ذكر اليوم|ابدأ سلسلتك اليوم/);
  assert.deepEqual(errors, []);
});

test("home quick shortcuts open their intended existing destinations", async () => {
  const { page, errors } = await openApp(b, {});
  const shortcuts = page.locator("#homeShortcuts .hs");
  assert.equal(await shortcuts.count(), 4);
  await page.locator('#homeShortcuts [data-go="tasbih"]').click();
  assert.equal(await page.locator("#tasbih").isVisible(), true);
  await page.click("#tab_home");
  await page.locator('#homeShortcuts [data-go="quran"]').click();
  assert.equal(await page.locator("#quranSurahView").isVisible(), true);
  await page.waitForFunction(() => document.querySelectorAll("#surahGrid .surah-card").length === 114);
  await page.click("#tab_home");
  await page.locator('#homeShortcuts [data-go="sunnah"]').click();
  assert.equal(await page.locator("#sunnahHome").isVisible(), true);
  await page.click("#tab_home");
  await page.locator('#homeShortcuts [data-go="timedhikr"]').click();
  assert.equal(await page.locator("#timedhikr").isVisible(), true);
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

test("time-appropriate dhikr remains a main navigation destination and works offline", async () => {
  const { page, errors } = await openApp(b, { now: "2026-12-23T09:00:00" });
  assert.equal(await page.locator("#tab_timedhikr").count(), 1);
  await page.click("#tab_timedhikr");
  assert.equal(await page.locator("#timedhikr").isVisible(), true);
  assert.notEqual((await page.locator("#timeTitle").textContent()).trim(), "");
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


test("calendar, navigation and analog clock remain inside their intended bounds", async () => {
  const { page, errors } = await openApp(b, {});
  await page.click("#tab_stats");
  const calendar = await page.evaluate(() => {
    const grid = document.querySelector("#stats .cgrid");
    const panel = grid.parentElement;
    const gr = grid.getBoundingClientRect(), pr = panel.getBoundingClientRect();
    const days = [...grid.querySelectorAll(".d")].map(el => {
      const r = el.getBoundingClientRect();
      return r.left >= pr.left - 1 && r.right <= pr.right + 1 && r.width > 0;
    });
    return { columns: getComputedStyle(grid).gridTemplateColumns.split(" ").length,
      fits: gr.left >= pr.left - 1 && gr.right <= pr.right + 1, daysFit: days.every(Boolean),
      patternOpacity: Number(getComputedStyle(document.body, "::before").opacity) };
  });
  assert.equal(calendar.columns, 7);
  assert.equal(calendar.fits, true);
  assert.equal(calendar.daysFit, true);
  assert.ok(calendar.patternOpacity <= 0.05);
  const nav = await page.locator(".tabbar").boundingBox();
  const viewport = page.viewportSize();
  assert.ok(nav.x >= 0 && nav.x + nav.width <= viewport.width);
  await page.click("#tab_prayer");
  const pivot = await page.locator("#clockHour").evaluate(el => {
    const m = el.getScreenCTM();
    const x = m.a * 100 + m.c * 100 + m.e;
    const y = m.b * 100 + m.d * 100 + m.f;
    const r = document.querySelector(".prayer-clock svg").getBoundingClientRect();
    return { dx: Math.abs(x - (r.left + r.width / 2)), dy: Math.abs(y - (r.top + r.height / 2)) };
  });
  assert.ok(pivot.dx < 2 && pivot.dy < 2, "clock hand rotation pivot must stay at the dial center");
  assert.deepEqual(errors, []);
});
