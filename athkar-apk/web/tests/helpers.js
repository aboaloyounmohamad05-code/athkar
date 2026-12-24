const path = require("path");
const fs = require("fs");
const http = require("http");
const vm = require("vm");
const { chromium } = require("playwright");
const { OUT, SRC } = require("../build.js");

let INDEX_URL = null;
let assetServer = null;

function loadDataFromSources() {
  const dir = path.join(SRC, "js", "data");
  const code = fs.readdirSync(dir).filter(f => f.endsWith(".js")).sort()
    .map(f => fs.readFileSync(path.join(dir, f), "utf8")).join("\n") + "\n;JSON.stringify(DATA);";
  return JSON.parse(vm.runInNewContext(code, Object.create(null), { timeout: 5000 }));
}

async function startAssetServer() {
  if (assetServer) return;
  const assetRoot = path.join(__dirname, "..", "..", "app", "src", "main", "assets");
  const mime = {
    ".html": "text/html; charset=utf-8", ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg",
    ".woff": "font/woff", ".woff2": "font/woff2", ".ttf": "font/ttf"
  };
  assetServer = http.createServer((req, res) => {
    let pathname;
    try { pathname = decodeURIComponent(new URL(req.url, "http://127.0.0.1").pathname); }
    catch (_) { res.writeHead(400); return res.end("Bad request"); }
    const file = pathname === "/" ? OUT : path.resolve(assetRoot, "." + pathname);
    if (file !== OUT && !file.startsWith(assetRoot + path.sep)) {
      res.writeHead(403); return res.end("Forbidden");
    }
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
      res.writeHead(404); return res.end("Not found: " + pathname);
    }
    res.writeHead(200, { "Content-Type": mime[path.extname(file).toLowerCase()] || "application/octet-stream", "Cache-Control": "no-store" });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise((resolve, reject) => {
    assetServer.once("error", reject);
    assetServer.listen(0, "127.0.0.1", resolve);
  });
  INDEX_URL = "http://127.0.0.1:" + assetServer.address().port + "/";
}

async function launch() {
  await startAssetServer();
  const browser = await chromium.launch();
  browser.once("disconnected", () => {
    if (assetServer) { assetServer.close(); assetServer = null; INDEX_URL = null; }
  });
  return browser;
}

async function openApp(browser, opts = {}) {
  const ctx = await browser.newContext({
    timezoneId: opts.tz || "Asia/Damascus", locale: "ar", viewport: { width: 390, height: 844 },
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push("pageerror: " + String(e)));
  page.on("console", m => { if(m.type() === "error") errors.push("console: " + m.text()); });
  if (opts.now) await page.clock.setFixedTime(new Date(opts.now));
  // Use a local HTTP origin: Chromium blocks fetch() from file:// pages, so packaged
  // JSON assets must be served over HTTP for browser tests just as Android serves them.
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

module.exports = { get INDEX_URL() { return INDEX_URL; }, loadDataFromSources, launch, openApp, ls };
