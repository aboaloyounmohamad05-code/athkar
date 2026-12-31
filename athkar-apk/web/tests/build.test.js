const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const { build, OUT } = require("../build.js");

test("assets/index.html is exactly what the build script generates from src/", () => {
  const out = build();
  assert.ok(!out.includes("{{"), "unreplaced placeholder");
  assert.ok(out.length > 250000, "suspiciously small output");
  assert.equal(fs.readFileSync(OUT, "utf8"), out, "stale asset: run `node web/build.js`");
});
test("generated page has exactly one <script>, one <style> and the app title", () => {
  const out = build();
  assert.equal(out.split("<script>").length, 2);
  assert.equal(out.split("<style>").length, 2);
  assert.match(out, /<title>مسلم<\/title>/);
});

test("premium v2 stylesheet is part of the generated app and preserves the six agreed destinations", () => {
  const out = build();
  assert.match(out, /Premium v2 — coherent component system/);
  for (const id of ["tab_home","tab_prayer","tab_timedhikr","tab_alladhkar","tab_stats","tab_quran"]) {
    assert.match(out, new RegExp('id="' + id + '"'));
  }
});
