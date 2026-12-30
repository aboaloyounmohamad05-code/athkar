const test = require("node:test");
const assert = require("node:assert/strict");
const { launch, openApp } = require("./helpers");
let b; test.before(async () => { b = await launch(); }); test.after(async () => { await b.close(); });

test("legacy standalone dhikr search has been removed from the interface", async () => {
  const { page, errors } = await openApp(b, {});
  await page.click("#openAllDhikr");
  for (const id of ["searchopen","searchov","searchin","searchgo","searchx","searchres","searchhint"]) {
    assert.equal(await page.locator("#"+id).count(), 0, id+" should not exist");
  }
  assert.equal(await page.locator("#alladhkar").count(), 1);
  assert.ok(await page.locator("#rings .ringbtn").count() >= 5);
  assert.deepEqual(errors, []);
});

test("navigation between home, sections and settings has no stale search overlay", async () => {
  const { page, errors } = await openApp(b, {});
  await page.click("#openAllDhikr");
  assert.equal(await page.locator("#alladhkar").isVisible(), true);
  // Settings is intentionally reached from the home hero, not hidden behind a global header.
  await page.click("#tab_home");
  await page.click("#settingsbtn");
  assert.equal(await page.locator("#settings").isVisible(), true);
  await page.click("#tab_home");
  assert.equal(await page.locator("#home").isVisible(), true);
  assert.equal(await page.locator(".sov:visible").count(), 0);
  assert.deepEqual(errors, []);
});

test("removing search does not alter bundled dhikr content", async () => {
  const { page } = await openApp(b, {});
  const before = await page.evaluate(() => JSON.stringify(DATA.morning.items.map(i => [i.t, i.n, i.r])));
  await page.click("#openAllDhikr");
  await page.click("#tab_home");
  const after = await page.evaluate(() => JSON.stringify(DATA.morning.items.map(i => [i.t, i.n, i.r])));
  assert.equal(after, before);
});
