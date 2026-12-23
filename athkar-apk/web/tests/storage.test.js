const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path");
const { launch, openApp, ls } = require("./helpers");
const { SRC } = require("../build.js");
const reg = require("./fixtures/storage-keys.json");
let b; test.before(async () => { b = await launch(); }); test.after(async () => { await b.close(); });
const NOW = "2026-12-18T10:00:00+03:00";

test("registry: keys used by the code == frozen registry == documented in docs/STORAGE.md", () => {
  const src = fs.readFileSync(path.join(SRC, "js", "app.js"), "utf8");
  const used = [...new Set(src.match(/athkar_[a-z0-9_]+/g))].sort();
  assert.deepEqual(used, [...reg.keys].sort(), "a key was added/renamed/removed: update fixtures + docs and provide a migration");
  const doc = fs.readFileSync(path.join(__dirname, "..", "..", "..", "docs", "STORAGE.md"), "utf8");
  for (const k of reg.keys) assert.ok(doc.includes("`" + k + "`"), k + " is not documented");
});
test("backup covers exactly the registered backup keys", () => {
  const src = fs.readFileSync(path.join(SRC, "js", "app.js"), "utf8");
  const m = src.match(/const BK_KEYS = \[(.*?)\]/)[1].match(/athkar_[a-z0-9_]+/g);
  assert.deepEqual(m, reg.backupKeys);
});

const LEGACY = {
  athkar_set_v1: { theme: "light", fs: 1.3 },                                   // older shape: new fields missing
  athkar_hist_v1: { "2026-12-16": { morning: 1 }, "2026-12-17": { morning: 1, evening: 2 } },
  athkar_fav_v1: [{ tag: "آية الكرسي", n: 1, t: "اللَّهُ لَا إِلَهَ إِلَّا هُوَ", f: "", r: "" }],
  athkar_custom_v1: [{ t: "سبحان الله", n: 3 }],
  athkar_tasbih_v1: { d: 1, t: 100, cur: 4, all: 500, days: { "2026-12-17": 80 }, rounds: {} },
  athkar_badges_v1: ["s3"],
  athkar_rem: { morning: { on: true, h: 5, m: 45 }, evening: { on: false, h: 17, m: 30 } },
  athkar_pray_v1: { city: 3, lat: 35.1318, lng: 36.7578, method: "egypt", asr: 2 },
  athkar_prog_v2: { morning: { d: "2026-12-18", idx: 2, counts: [] } },
};
test("existing user data is read, merged with new defaults, and not rewritten or lost by merely opening the app", async () => {
  const { page, errors } = await openApp(b, { now: NOW, seed: LEGACY });
  assert.deepEqual(errors, []);
  const set = await page.evaluate(() => SET);
  assert.equal(set.theme, "light"); assert.equal(set.fs, 1.3);
  assert.equal(set.tashkeel, true); assert.equal(set.showRef, true);          // defaults filled in
  assert.equal(await page.evaluate(() => PR.method + "|" + PR.asr + "|" + PR.adhan), "egypt|2|false");
  assert.equal(await page.evaluate(() => FAV.length + "|" + CUSTOM.length), "1|1");
  for (const k of Object.keys(LEGACY)) assert.deepEqual(await ls(page, k), LEGACY[k], k + " must be untouched");
});
test("corrupt values do not crash the app (fall back to defaults)", async () => {
  const bad = {}; for (const k of reg.keys) bad[k] = "{not json";
  const { page, errors } = await openApp(b, { now: NOW, seed: bad });
  assert.deepEqual(errors, []);
  assert.equal(await page.evaluate(() => SET.theme), "light");
  await page.click("#tab_alladhkar"); await page.click("#tasbihEntry"); await page.click("#tsbtn");
  assert.equal((await ls(page, "athkar_tasbih_v1")).all, 1);
});
test("settings changes persist across restart", async () => {
  const { page } = await openApp(b, { now: NOW });
  await page.click("#settingsbtn");
  await page.evaluate(() => { const c = document.getElementById("on_tk"); c.checked = false; c.dispatchEvent(new Event("change", { bubbles: true })); });
  assert.equal((await ls(page, "athkar_set_v1")).tashkeel, false);
  await page.reload(); await page.waitForFunction(() => !document.getElementById("splash"));
  assert.equal(await page.evaluate(() => SET.tashkeel), false);
});
test("favourites and custom athkar persist", async () => {
  const { page } = await openApp(b, { now: NOW });
  await page.evaluate(() => { start("morning", true); document.getElementById("favbtn").click(); });
  const fav = await ls(page, "athkar_fav_v1");
  assert.equal(fav.length, 1); assert.equal(fav[0].tag, "آية الكرسي");
  await page.evaluate(() => { openCustom(); document.getElementById("cu_t").value = "ذكر تجريبي"; document.getElementById("cu_n").value = "5"; document.getElementById("cu_add").click(); });
  assert.deepEqual(await ls(page, "athkar_custom_v1"), [{ t: "ذكر تجريبي", n: 5 }]);
});
test("backup export then import on a clean device restores the backed-up keys exactly", async () => {
  const a = await openApp(b, { now: NOW, seed: LEGACY });
  const text = await a.page.evaluate(() => backupText());
  const parsed = JSON.parse(text);
  assert.equal(parsed.app, "athkar"); assert.deepEqual(Object.keys(parsed.data).sort(), [...reg.backupKeys].sort());
  const c = await openApp(b, { now: NOW });                       // clean "new phone"
  await c.page.click("#settingsbtn");
  await c.page.fill("#bk_in", text);
  await Promise.all([c.page.waitForEvent("load"), c.page.click("#bk_imp")]);
  await c.page.waitForFunction(() => !document.getElementById("splash"));
  for (const k of reg.backupKeys) assert.deepEqual(await ls(c.page, k), LEGACY[k], k);
  assert.equal(await ls(c.page, "athkar_pray_v1"), null, "known gap: prayer settings are not part of the backup");
});
test("invalid backup is rejected and writes nothing", async () => {
  const { page } = await openApp(b, { now: NOW });
  await page.click("#settingsbtn");
  for (const bad of ["garbage", JSON.stringify({ app: "other", data: {} }), JSON.stringify({ app: "athkar", v: 1, data: { athkar_set_v1: "{broken" } })]) {
    await page.fill("#bk_in", bad); await page.click("#bk_imp");
  }
  assert.equal(await ls(page, "athkar_set_v1"), null);
});
