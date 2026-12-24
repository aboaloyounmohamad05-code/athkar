const path = require("path");
const fs = require("fs");
const vm = require("vm");
const { chromium } = require("playwright");
const { OUT, SRC } = require("../build.js");

const INDEX_URL = "file://" + OUT;

/** Evaluate the data sources (src/js/data/*.js) in an empty sandbox and return a plain copy of DATA. */
function loadDataFromSources() {
  const dir = path.join(SRC, "js", "data");
  const code = fs.readdirSync(dir).filter(f => f.endsWith(".js")).sort()
    .map(f => fs.readFileSync(path.join(dir, f), "utf8")).join("\n") + "\n;JSON.stringify(DATA);";
  return JSON.parse(vm.runInNewContext(code, Object.create(null), { timeout: 5000 }));
}

async function launch() { return chromium.launch(); }

/** Open the built app in a fresh context. opts: {tz, now (ISO), seed {key:value}} */
async function openApp(browser, opts = {}) {
  const ctx = await browser.newContext({
    timezoneId: opts.tz || "Asia/Damascus", locale: "ar", viewport: { width: 390, height: 844 },
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push("pageerror: " + String(e)));
  page.on("console", m => { if(m.type() === "error") errors.push("console: " + m.text()); });
  if (opts.now) await page.clock.setFixedTime(new Date(opts.now));
  await page.route("**/data/*.json", async route => {\n    const name = path.basename(new URL(route.request().url()).pathname);\n    const asset = path.join(__dirname, "..", "..", "app", "src", "main", "assets", "data", name);\n    if (!fs.existsSync(asset)) return route.fulfill({ status: 404, body: "Missing test asset: " + name });\n    return route.fulfill({ status: 200, contentType: "application/json; charset=utf-8", body: fs.readFileSync(asset) });\n  });\n  await page.goto(INDEX_URL);
  if (opts.seed) {   // seed once, then reload so the app starts "as an existing user"
    await page.evaluate(s => { for (const k in s) localStorage.setItem(k, typeof s[k] === "string" ? s[k] : JSON.stringify(s[k])); }, opts.seed);
    await page.reload();
  }
  try {
    await page.waitForFunction(() => !document.getElementById("splash"), null, { timeout: 8000 });
  } catch (e) {
    throw new Error("App startup timed out. Browser diagnostics: " + (errors.join(" | ") || "No browser errors captured"));
  }
  return { ctx, page, errors };
}
const ls = (page, key) => page.evaluate(k => { const v = localStorage.getItem(k); return v === null ? null : JSON.parse(v); }, key);

module.exports = { INDEX_URL, loadDataFromSources, launch, openApp, ls };
