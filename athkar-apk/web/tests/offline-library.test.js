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
  assert.equal(q.data.surahs.reduce((n, s) => n + s.ayahs.length, 0), 6236);
  assert.equal(q.data.surahs[0].ayahs[0].page, 1);
  assert.equal(q.data.surahs.at(-1).ayahs.at(-1).page, 604);
  assert.ok(q.data.surahs.every(s =>
    s.ayahs.every(a => a.text && Number.isInteger(a.page) && a.page >= 1 && a.page <= 604)
  ));
});

// These source collections retain numbered records for which the upstream Arabic
// edition has no matn. Keep those placeholders: removing them would break the
// collection's numbering and book navigation. Bukhari also uses sub-numbers
// (for example 402.2), so hadithnumber is numeric, not necessarily an integer.
for (const [book, expectedTotal, expectedWithText] of [
  ["bukhari", 7589, 7580],
  ["muslim", 7563, 7360]
]) {
  test("offline " + book + " preserves the complete numbered collection and source placeholders", () => {
    const meta = read(book + "-meta.json");
    const parts = Array.from({ length: 7 }, (_, i) =>
      read(book + "-" + String(i + 1).padStart(2, "0") + ".json")
    ).flat();

    assert.equal(parts.length, expectedTotal);
    assert.ok(meta.name && Object.keys(meta.sections).length > 0);

    let withText = 0;
    let previousNumber = -Infinity;
    for (const [index, item] of parts.entries()) {
      assert.ok(Number.isFinite(item.hadithnumber), book + " record " + index + " has a numeric source number");
      assert.ok(item.hadithnumber > previousNumber, book + " source numbering is strictly increasing");
      previousNumber = item.hadithnumber;

      assert.equal(typeof item.text, "string", book + " record " + item.hadithnumber + " has a text field");
      if (item.text.trim()) withText++;

      // Some source records have no assigned book (book: 0); preserve that
      // source value instead of inventing a book assignment.
      assert.ok(Number.isInteger(item.reference?.book) && item.reference.book >= 0);
      assert.ok(Number.isFinite(item.reference?.hadith) && item.reference.hadith >= 0);
    }
    assert.equal(withText, expectedWithText);
  });
}

test("Android WebView reads bundled Quran and hadith assets through the native bridge", () => {
  const app = fs.readFileSync(path.resolve(__dirname, "../src/js/app.js"), "utf8");
  const java = fs.readFileSync(path.resolve(__dirname, "../../app/src/main/java/com/athkar/app/MainActivity.java"), "utf8");
  assert.match(app, /AthkarApp\.readBundledAssetChunk/);
  assert.match(app, /data\/quran-uthmani\.json/);
  assert.match(app, /BUKHARI_PARTS/);
  assert.match(app, /MUSLIM_PARTS/);
  assert.match(java, /readBundledAssetChunk\(String name, int offset, int maxBytes\)/);
  assert.match(java, /getAssets\(\)\.open\(name\)/);
});

test("Tanzil Uthmani bundle keeps basmala in the first ayah source text for correct Mushaf separation", () => {
  const q = read("quran-uthmani.json");
  const basmala = "بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ";
  const surahs = q.data.surahs;
  assert.equal(surahs[0].ayahs[0].text, basmala);
  assert.ok(surahs.filter(s => s.number !== 1 && s.number !== 9).every(s => s.ayahs[0].text.startsWith(basmala) || s.ayahs[0].text.startsWith("بِّسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ")));
  assert.ok(!surahs.find(s => s.number === 9).ayahs[0].text.startsWith(basmala));
  const app = fs.readFileSync(path.resolve(__dirname, "../src/js/app.js"), "utf8");
  assert.match(app, /function quranDisplayText/);
  assert.match(app, /t\.startsWith\(b\)/);
});

test("offline Mushaf font is bundled with its licence notice", () => {
  const fonts = fs.readFileSync(path.resolve(__dirname, "../src/css/fonts.css"), "utf8");
  const license = path.resolve(__dirname, "../../app/src/main/assets/fonts/KFGQPC-Uthmanic-Hafs-LICENSE.txt");
  assert.match(fonts, /KFGQPC-Uthmanic-Hafs/);
  assert.match(fonts, /data:font\/woff2;base64,/);
  assert.ok(fs.existsSync(license));
  assert.match(fs.readFileSync(license, "utf8"), /King Fahd Glorious Quran Printing Complex/);
});
