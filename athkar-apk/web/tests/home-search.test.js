const test = require("node:test");
const assert = require("node:assert/strict");
const { launch, openApp, loadDataFromSources } = require("./helpers");

let browser, data;
test.before(async () => { browser = await launch(); data = loadDataFromSources(); });
test.after(async () => { await browser.close(); });

test("home search finds an adhkar text and opens the exact matching item", async () => {
  const { page, errors } = await openApp(browser, { now: "2026-12-21T09:00:00+03:00" });
  const item = data.morning.items[0];
  const query = item.t.trim().split(/\s+/).slice(0, 3).join(" ");
  await page.locator("#homeSearch").fill(query);
  await page.waitForFunction(() => document.querySelectorAll("#homeSearchResults [data-search-mode]").length > 0);
  assert.equal(await page.locator("#homeSearchResults").isVisible(), true);
  await page.locator('#homeSearchResults [data-search-mode="morning"][data-search-index="0"]').click();
  assert.equal(await page.locator("#reader").evaluate(el => el.classList.contains("on")), true);
  assert.equal(await page.locator("#text").textContent(), item.t);
  assert.deepEqual(errors, []);
});

test("clearing home search restores the normal home sections", async () => {
  const { page } = await openApp(browser, { now: "2026-12-21T09:00:00+03:00" });
  await page.locator("#homeSearch").fill("كلمةغيرموجودة");
  assert.equal(await page.locator("#home").evaluate(el => el.classList.contains("searching")), true);
  await page.locator("#homeSearchClear").click();
  assert.equal(await page.locator("#home").evaluate(el => el.classList.contains("searching")), false);
  assert.equal(await page.locator("#homeSearchResults").isHidden(), true);
  assert.equal(await page.locator("#rings").isVisible(), true);
  assert.equal(await page.locator("#cats").isVisible(), true);
});

test("Arabic hamza and diacritics are normalized in search", async () => {
  const { page } = await openApp(browser, { now: "2026-12-21T09:00:00+03:00" });
  const item = data.morning.items.find(x => /[أإآٱ]/.test(x.t));
  assert.ok(item, "fixture should contain an Arabic hamza form");
  const plain = item.t.replace(/[أإآٱ]/g, "ا").replace(/[\u064B-\u065F\u0670]/g, "");
  const query = plain.split(/\s+/).slice(0, 4).join(" ");
  await page.locator("#homeSearch").fill(query);
  await page.waitForFunction(() => document.querySelectorAll("#homeSearchResults [data-search-mode]").length > 0);
  assert.ok(await page.locator("#homeSearchResults").textContent().then(t => t.includes(item.t.slice(0, 8))));
});

test("daily journey shows three milestones and starts the first unfinished one", async () => {
  const { page, errors } = await openApp(browser, { now: "2026-12-21T09:00:00+03:00" });
  assert.equal(await page.locator("#journey_count").textContent(), "٠");
  assert.equal(await page.locator("#journey_steps [data-journey]").count(), 3);
  await page.locator("#journey_next").click();
  assert.equal(await page.locator("#reader").evaluate(el => el.classList.contains("on")), true);
  assert.equal(await page.locator("#rtitle").textContent(), data.morning.title);
  assert.deepEqual(errors, []);
});

test("daily journey reflects completed milestones from the existing history", async () => {
  const { page } = await openApp(browser, {
    now: "2026-12-21T09:00:00+03:00",
    storage: { athkar_hist_v1: { "2026-12-21": { morning: 1, afterprayer: 1 } } }
  });
  assert.equal(await page.locator("#journey_count").textContent(), "٢");
  assert.equal(await page.locator("#journey_steps .complete").count(), 2);
  assert.match(await page.locator("#journey_next").textContent(), /المساء/);
});
