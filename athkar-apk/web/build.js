#!/usr/bin/env node
// Generates app/src/main/assets/index.html from web/src/**.
// Usage: node web/build.js [--check]   (--check: fail if the committed output is stale)
const fs = require("fs");
const path = require("path");

const SRC = path.join(__dirname, "src");
const OUT = path.join(__dirname, "..", "app", "src", "main", "assets", "index.html");

const read = (...p) => fs.readFileSync(path.join(SRC, ...p), "utf8");
const dataFiles = () =>
  fs.readdirSync(path.join(SRC, "js", "data")).filter(f => f.endsWith(".js")).sort().map(f => path.join("data", f));

const CSS = ["fonts.css", "base.css", "app.css", "premium-v2.css", "premium-editorial.css"].map(f => path.join("css", f));
const JS = [...dataFiles(), "app.js"];

function build() {
  const css = CSS.map(f => read(...f.split(path.sep))).join("");
  const js = JS.map(f => read("js", ...f.split(path.sep))).join("");
  const body = read("html", "body.html");
  let out = read("index.template.html");
  for (const [k, v] of [["{{CSS}}", css], ["{{BODY}}", body], ["{{JS}}", js]]) {
    if (out.split(k).length !== 2) throw new Error("template placeholder missing or duplicated: " + k);
    out = out.split(k).join(v); // split/join: no "$" replacement patterns
  }
  return out;
}

function main() {
  const out = build();
  if (process.argv.includes("--check")) {
    const cur = fs.existsSync(OUT) ? fs.readFileSync(OUT, "utf8") : "";
    if (cur !== out) { console.error("assets/index.html is stale; run: node web/build.js"); process.exit(1); }
    console.log("up to date");
    return;
  }
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, out);
  console.log("wrote", path.relative(process.cwd(), OUT), Buffer.byteLength(out), "bytes");
}
if (require.main === module) main();
module.exports = { build, OUT, SRC };
