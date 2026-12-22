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

for (const [book, expected] of [["bukhari",7589],["muslim",7563]]) {
  test("offline " + book + " preserves the complete indexed collection and original numbering", () => {
    const meta = read(book + "-meta.json");
    const parts = Array.from({length:7},(_,i)=>read(book+"-"+String(i+1).padStart(2,"0")+".json")).flat();
    assert.equal(parts.length, expected);
    assert.ok(meta.name && Object.keys(meta.sections).length > 0);

    // hadithnumber is the collection's source identifier, not an array index:
    // Bukhari includes fractional supplementary numbers (e.g. 402.2).
    const ids = new Set();
    for (const [i, hadith] of parts.entries()) {
      assert.ok(Number.isFinite(hadith.hadithnumber) && hadith.hadithnumber > 0, book + "[" + i + "]: invalid source number");
      assert.ok(!ids.has(hadith.hadithnumber), book + "[" + i + "]: duplicate source number " + hadith.hadithnumber);
      ids.add(hadith.hadithnumber);
      assert.ok(hadith.reference && Number.isInteger(hadith.reference.book) && hadith.reference.book >= 0, book + "[" + i + "]: invalid book reference");
      assert.ok(Number.isFinite(hadith.reference.hadith) && hadith.reference.hadith > 0, book + "[" + i + "]: invalid hadith reference");
      // Some source records are section/index entries with no Arabic matn;
      // keep them intact rather than inventing text or deleting source records.
      assert.equal(typeof hadith.text, "string", book + "[" + i + "]: text must be a string");
    }
  });
}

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
