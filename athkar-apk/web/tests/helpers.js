const path = require("path");
const fs = require("fs");
const vm = require("vm");
const { chromium } = require("playwright");
const { OUT, SRC } = require("../build.js");

const INDEX_URL = "file://" + OUT;

function loadDataFromSources() {
  const dir = path.join(SRC, "js", "data");
  const code = fs.readdirSync(dir).filter(f => f.endsWith(".js")).sort()
    .map(f => fs.readFileSync(path.join(dir, f), "utf8")).join("\n") + "\n;JSON.stringify(DATA);";
  return JSON.parse(vm.runInNewContext(code, Object.create(null), { timeout: 5000 }));
}

async function launch() { return chromium.launch(); }

async function openApp(browser, opts = {}) {
  const ctx = await browser.newContext({
    timezoneId: opts.tz || "Asia/Damascus", locale: "ar", viewport: { width: 390, height: 844 },
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push("pageerror: " + String(e)));
  page.on("console", m => { if(m.type() === "error") errors.push("console: " + m.text()); });
  if (opts.now) await page.clock.setFixedTime(new Date(opts.now));
  // Match the Android bridge contract before application startup. Quran initialization
  // happens as soon as its tab opens, so installing this mock after navigation is too late.
  const quranPath = path.join(__dirname, "..", "..", "app", "src", "main", "assets", "data", "quran-uthmani.json");
  const quranJson = fs.readFileSync(quranPath, "utf8");
  await page.addInitScript(json => {
    window.AthkarApp = {
      readBundledAsset: name => name === "data/quran-uthmani.json" ? json : null
    };
  }, quranJson);
  await page.route("**/data/*.json", async route => {
    const name = path.basename(new URL(route.request().url()).pathname);
    const asset = path.join(__dirname, "..", "..", "app", "src", "main", "assets", "data", name);
    if (!fs.existsSync(asset)) return route.fulfill({ status: 404, body: "Missing test asset: " + name });
    return route.fulfill({ status: 200, contentType: "application/json; charset=utf-8", body: fs.readFileSync(asset) });
  });
  await page.goto(INDEX_URL);
  if (opts.seed) {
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
