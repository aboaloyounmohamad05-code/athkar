#!/usr/bin/env node
// Developer tool: writes tests/golden/data.golden.json from a built index.html (default: the current build).
// Use it ONLY for an intentional, reviewed change to religious content (see tests/golden/README.md).
// Usage: node tools/make-data-golden.js [path/to/index.html]
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const { chromium } = require("playwright");
const { OUT } = require("../build.js");
(async () => {
  const html = path.resolve(process.argv[2] || OUT);
  const b = await chromium.launch(), p = await b.newPage();
  await p.goto("file://" + html);
  const DATA = JSON.parse(await p.evaluate(() => JSON.stringify(DATA)));
  await b.close();
  const sortKeys = o => Array.isArray(o) ? o.map(sortKeys) : o && typeof o === "object" ? Object.fromEntries(Object.keys(o).sort().map(k => [k, sortKeys(o[k])])) : o;
  const out = { note: "Golden copy of every dhikr (text t, repetitions n, tag, fadl f, reference r). Changing it requires a reviewed PR.", modes: {} };
  for (const m of Object.keys(DATA).sort()) {
    const mode = sortKeys(DATA[m]);
    out.modes[m] = { sha256: crypto.createHash("sha256").update(JSON.stringify(mode)).digest("hex"), ...mode };
  }
  const dest = path.join(__dirname, "..", "tests", "golden", "data.golden.json");
  fs.writeFileSync(dest, JSON.stringify(out, null, 1) + "\n");
  console.log("wrote", dest, Object.keys(out.modes).length, "modes,", Object.values(out.modes).reduce((a, m) => a + m.items.length, 0), "items");
})();
