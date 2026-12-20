const test = require("node:test");
const assert = require("node:assert/strict");
const { launch, openApp, ls } = require("./helpers");
const NOW = "2026-12-18T10:00:00+03:00", TODAY = "2026-12-18";
let b; test.before(async () => { b = await launch(); }); test.after(async () => { await b.close(); });
const open = async (o = {}) => { const a = await openApp(b, { now: NOW, ...o }); await a.page.click("#tab_tasbih"); return a; };
const tap = (page, n) => page.evaluate(n => { for (let i = 0; i < n; i++) document.getElementById("tsbtn").click(); }, n);

test("each tap counts once; total, today and persisted state agree", async () => {
  const { page, errors } = await open();
  await tap(page, 5);
  assert.equal(await page.textContent("#tsnum"), "٥");
  const s = await ls(page, "athkar_tasbih_v1");
  assert.equal(s.cur, 5); assert.equal(s.all, 5); assert.equal(s.days[TODAY], 5);
  assert.deepEqual(errors, []);
});
test("real mouse clicks in quick succession are all counted", async () => {
  const { page } = await open();
  for (let i = 0; i < 25; i++) await page.click("#tsbtn", { delay: 0 });
  assert.equal((await ls(page, "athkar_tasbih_v1")).all, 25);
});
test("undo removes exactly one tap and never goes below zero", async () => {
  const { page } = await open();
  await tap(page, 3); await page.click("#tsundo");
  let s = await ls(page, "athkar_tasbih_v1"); assert.deepEqual([s.cur, s.all, s.days[TODAY]], [2, 2, 2]);
  await page.click("#tsundo"); await page.click("#tsundo"); await page.click("#tsundo");
  s = await ls(page, "athkar_tasbih_v1"); assert.deepEqual([s.cur, s.all, s.days[TODAY]], [0, 0, 0]);
});
test("goal 33: round completes, counter restarts, rounds are recorded (100 taps = 3 rounds + 1)", async () => {
  const { page } = await open();
  await tap(page, 100);
  const s = await ls(page, "athkar_tasbih_v1");
  assert.deepEqual([s.cur, s.all, s.rounds[TODAY], s.days[TODAY]], [1, 100, 3, 100]);
});
test("goal 100 and unlimited goal", async () => {
  const { page } = await open();
  await page.click('#tst button[data-t="100"]'); await tap(page, 100);
  let s = await ls(page, "athkar_tasbih_v1"); assert.deepEqual([s.t, s.cur, s.rounds[TODAY]], [100, 0, 1]);
  await page.click('#tst button[data-t="0"]'); await tap(page, 150);
  s = await ls(page, "athkar_tasbih_v1"); assert.deepEqual([s.t, s.cur, s.rounds[TODAY]], [0, 150, 1]);
});
test("changing the dhikr restarts the current counter but keeps the total", async () => {
  const { page } = await open();
  await tap(page, 7); await page.click('#tsd button[data-d="2"]');
  const s = await ls(page, "athkar_tasbih_v1"); assert.deepEqual([s.d, s.cur, s.all], [2, 0, 7]);
  assert.equal(await page.textContent("#tsdh"), "اللَّهُ أَكْبَرُ");
});
test("reset zeroes the current round only (current behaviour: no confirmation)", async () => {
  const { page } = await open();
  await tap(page, 10); await page.click("#tsreset");
  const s = await ls(page, "athkar_tasbih_v1"); assert.deepEqual([s.cur, s.all, s.days[TODAY]], [0, 10, 10]);
});
test("state survives leaving and reopening the app", async () => {
  const { page } = await open();
  await tap(page, 12); await page.reload(); await page.waitForFunction(() => !document.getElementById("splash"));
  await page.click("#tab_tasbih");
  assert.equal(await page.textContent("#tsnum"), "١٢");
  assert.equal(await page.textContent("#ts_all"), "١٢");
});
test("legacy tasbih data (older shape without rounds) is kept and extended", async () => {
  const { page, errors } = await open({ seed: { athkar_tasbih_v1: { d: 1, t: 100, cur: 4, all: 500, days: { "2026-12-17": 80 } } } });
  await page.click("#tab_tasbih"); await tap(page, 1);
  const s = await ls(page, "athkar_tasbih_v1");
  assert.deepEqual([s.d, s.t, s.cur, s.all, s.days["2026-12-17"], s.rounds && typeof s.rounds], [1, 100, 5, 501, 80, "object"]);
  assert.deepEqual(errors, []);
});
