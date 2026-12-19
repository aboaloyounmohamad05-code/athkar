// Protects the religious content: text (t), repetitions (n), tag, fadl (f) and reference (r).
// Any change to src/js/data/*.js must match tests/golden/data.golden.json, which was generated from the
// v3.0-baseline build. See golden/README.md for the (reviewed) way to change it.
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("crypto");
const path = require("path");
const { loadDataFromSources, launch, openApp } = require("./helpers");
const golden = require("./golden/data.golden.json").modes;
const STATIC = Object.keys(golden).filter(m => m !== "fav" && m !== "custom");
const sortKeys = o => Array.isArray(o) ? o.map(sortKeys) : o && typeof o === "object" ? Object.fromEntries(Object.keys(o).sort().map(k => [k, sortKeys(o[k])])) : o;

test("sources define exactly the golden set of modes", () => {
  assert.deepEqual(Object.keys(loadDataFromSources()).sort(), Object.keys(golden).sort());
});

for (const m of Object.keys(golden)) {
  test(`golden: ${m} (title, order, text, repetitions, fadl, reference)`, () => {
    const cur = sortKeys(loadDataFromSources()[m]);
    const { sha256, ...want } = golden[m];
    assert.equal(crypto.createHash("sha256").update(JSON.stringify(cur)).digest("hex"), sha256, "hash differs: content of '" + m + "' changed");
    assert.deepEqual(cur, want);
  });
}

test("every static dhikr has text, tag, integer repetitions >= 1 and a source reference", () => {
  const D = loadDataFromSources();
  for (const m of STATIC) for (const [i, it] of D[m].items.entries()) {
    const where = `${m}[${i}] ${it.tag}`;
    assert.ok(typeof it.t === "string" && it.t.trim().length > 5, where + ": text");
    assert.ok(typeof it.tag === "string" && it.tag.trim(), where + ": tag");
    assert.ok(Number.isInteger(it.n) && it.n >= 1, where + ": n");
    assert.ok(typeof it.r === "string" && it.r.trim(), where + ": missing reference (r)");
    assert.ok(it.f === undefined || typeof it.f === "string", where + ": fadl type");
  }
});

test("morning and evening are identical to the user's original file", async () => {
  const b = await launch();
  try {
    const page = await b.newPage();
    await page.goto("file://" + path.join(__dirname, "..", "original", "athkar-original-user-file.html"));
    const orig = JSON.parse(await page.evaluate(() => JSON.stringify(DATA)));
    const cur = loadDataFromSources();
    for (const m of ["morning", "evening"]) {
      assert.equal(cur[m].title, orig[m].title);
      assert.equal(cur[m].items.length, orig[m].items.length);
      orig[m].items.forEach((o, i) => { for (const k of ["tag", "n", "t", "f", "r"]) assert.equal(cur[m].items[i][k], o[k], `${m}[${i}].${k}`); });
    }
  } finally { await b.close(); }
});

test("the running app never mutates the data (walk every static mode, every dhikr)", async () => {
  const b = await launch();
  try {
    const { page, errors } = await openApp(b);
    await page.evaluate(modes => {
      for (const m of modes) { start(m, true); for (let i = 0; i < DATA[m].items.length; i++) { render(0); idx = Math.min(idx + 1, DATA[m].items.length - 1); } }
    }, STATIC);
    const live = JSON.parse(await page.evaluate(() => JSON.stringify(DATA)));
    for (const m of STATIC) assert.deepEqual(sortKeys(live[m]), (({ sha256, ...x }) => x)(golden[m]), m);
    assert.deepEqual(errors, []);
  } finally { await b.close(); }
});
