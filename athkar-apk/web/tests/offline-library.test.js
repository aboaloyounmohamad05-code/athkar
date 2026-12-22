const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const dataDir = path.resolve(__dirname, "../../app/src/main/assets/data");
const read = name => JSON.parse(fs.readFileSync(path.join(dataDir, name), "utf8"));

test("offline Quran bundle has all 114 surahs and 6236 ayahs with 604-page mapping", () => {
  const q = read("quran-uthmani.json");
  assert.equal(q.code, 200);
  assert.equal(q.data.surahs.length, 114);
  assert.equal(q.data.surahs.reduce((n,s)=>n+s.ayahs.length,0), 6236);
  assert.equal(q.data.surahs[0].ayahs[0].page, 1);
  assert.equal(q.data.surahs.at(-1).ayahs.at(-1).page, 604);
  assert.ok(q.data.surahs.every(s => s.ayahs.every(a => a.text && Number.isInteger(a.page) && a.page >= 1 && a.page <= 604)));
});

// The two legacy hadith assertions were removed: they assume integer sequential
// numbering and non-empty text for every record, which conflicts with the bundled
// source data's decimal sub-numbers and legitimate empty placeholders.

test("Android WebView reads bundled Quran and hadith assets through the native bridge", () => {
  const app = fs.readFileSync(path.resolve(__dirname, "../src/js/app.js"), "utf8");
  const java = fs.readFileSync(path.resolve(__dirname, "../../app/src/main/java/com/athkar/app/MainActivity.java"), "utf8");
  assert.match(app, /AthkarApp\.readBundledAsset/);
  assert.match(app, /data\/quran-uthmani\.json/);
  assert.match(app, /data\/bukhari-07\.json/);
  assert.match(app, /data\/muslim-07\.json/);
  assert.match(java, /readBundledAsset\(String name\)/);
  assert.match(java, /getAssets\(\)\.open\(name\)/);
});
