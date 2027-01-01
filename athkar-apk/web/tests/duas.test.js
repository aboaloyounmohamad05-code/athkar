const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { launch, openApp } = require("./helpers");
const ROOT = path.join(__dirname, "..", "..", "app", "src", "main", "assets", "data");
const norm = s => String(s).replace(/[\u064B-\u0652\u0670\u0640\u06DE\u06E9۞]/g, "").replace(/[ٱأإآ]/g, "ا").replace(/ى/g, "ي").replace(/[^\u0621-\u064A0-9]/g, "");
const DUAS = vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "src", "js", "data", "duas.js"), "utf8") + ";DUAS");
const quran = JSON.parse(fs.readFileSync(path.join(ROOT, "quran-uthmani.json"), "utf8")).data.surahs;
const hadith = (pre) => { const m = new Map(); for (let i = 1; i <= 7; i++) { const f = path.join(ROOT, pre + "-0" + i + ".json"); if (!fs.existsSync(f)) continue; const j = JSON.parse(fs.readFileSync(f, "utf8")); for (const h of j.hadiths || j) m.set(h.hadithnumber, h.text); } return m; };
const B = hadith("bukhari"), M = hadith("muslim");

test("every dua text is contained verbatim in its bundled source", () => {
  assert.ok(DUAS.length >= 60);
  for (const d of DUAS) {
    assert.ok(!d.x.includes("\uFFFD"), "U+FFFD in dua");
    let src;
    if (d.k === "q") { const s = quran.find(x => x.number === d.s); src = s.ayahs.filter(a => a.numberInSurah >= d.a && a.numberInSurah <= d.b).map(a => a.text).join(" "); }
    else src = (d.k === "b" ? B : M).get(d.n);
    assert.ok(src, "missing source for " + JSON.stringify(d).slice(0, 80));
    assert.ok(norm(src).includes(norm(d.x)), "text not found in source: " + d.x.slice(0, 40));
  }
});

test("duas screen renders, is reachable from home and shareable", async () => {
  const { page, errors } = await openApp(b, {});
  await page.click("#openDuas");
  assert.equal(await page.locator("#duas").isVisible(), true);
  assert.equal(await page.locator("#duaList .dua-card").count(), DUAS.length);
  assert.equal(await page.locator("#tab_alladhkar").count(), 0);
  await page.locator("#duaList .dua-btn").first().click();
  assert.equal(await page.locator("#sh_img").isVisible(), true);
  assert.deepEqual(errors, []);
});
let b;
test.before(async () => { b = await launch(); });
test.after(async () => { await b.close(); });
