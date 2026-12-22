const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const dataDir = path.resolve(__dirname, "../../app/src/main/assets/data");
const read = name => JSON.parse(fs.readFileSync(path.join(dataDir, name), "utf8"));

test("Quran and both Sahih collections are bundled locally for offline use", () => {
  const q = read("quran-uthmani.json");
  assert.equal(q.code, 200);
  assert.equal(q.data.surahs.length, 114);
  assert.ok(q.data.surahs.every(s => s.ayahs.every(a => Number.isInteger(a.page) && a.page >= 1 && a.page <= 604)));

  const bukhari = Array.from({length:7}, (_,i) => read("bukhari-"+String(i+1).padStart(2,"0")+".json")).flat();
  const muslim = Array.from({length:3}, (_,i) => read("muslim-"+String(i+1).padStart(2,"0")+".json")).flat();
  assert.ok(bukhari.length > 7000);
  assert.ok(muslim.length > 7000);
  assert.ok(bukhari.some(h => h.hadithnumber === 1 && h.text));
  assert.ok(muslim.some(h => h.hadithnumber === 1));
  assert.ok(fs.existsSync(path.join(dataDir, "bukhari-meta.json")));
  assert.ok(fs.existsSync(path.join(dataDir, "muslim-meta.json")));
});

test("Quran and hadith loaders use packaged relative asset paths, not network APIs", () => {
  const app = fs.readFileSync(path.resolve(__dirname, "../src/js/app.js"), "utf8");
  assert.match(app, /data\/quran-uthmani\.json/);
  assert.match(app, /data\/bukhari-07\.json/);
  assert.match(app, /data\/muslim-03\.json/);
  assert.doesNotMatch(app, /api\.alquran\.cloud|api\.islamic\.app|cdn\.jsdelivr\.net\/gh\/fawazahmed0/);
});
