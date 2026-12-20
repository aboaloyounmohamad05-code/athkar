const { chromium } = require("/home/claude/athkar/athkar-apk/web/node_modules/playwright");
const S = process.argv[2];
const CSS = `
/* PROPOSED v2 (preview only, CSS-only) */
#counter{width:118px;height:118px;margin-top:10px}
#counter span{font-size:48px}
#counter small{bottom:17px;font-size:14px}
#counter::before{content:"";position:absolute;inset:-26px;border-radius:50%}
#back,#favbtn,#fsbtn,#restart{width:44px;height:44px}
.mbtn{position:relative}
.mbtn::before{content:"";position:absolute;inset:-6px}
#tsbtn{width:min(270px,72vw,34vh)}
#tsbtn span{font-size:88px}
#tsd button,#tst button{min-height:46px}
.srow2{gap:14px}
#tsundo{flex:2;min-height:54px;font-size:20px}
#tsreset{flex:1;background:transparent;border-color:rgba(216,180,106,.35);color:var(--muted);font-size:16px;min-height:54px}
.counter,.tsbtn{touch-action:manipulation}
@media (max-height:800px){ .pg{gap:10px} #tsd{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;padding-bottom:2px} #tsd button{flex:none;white-space:nowrap} .tsmain{margin-top:-4px} }
`;
(async () => {
  const b = await chromium.launch();
  for (const [w, h] of [[360, 640], [360, 740], [390, 844], [412, 915]]) for (const mode of ["before", "after"]) {
    const ctx = await b.newContext({ timezoneId: "Asia/Damascus", locale: "ar", viewport: { width: w, height: h }, deviceScaleFactor: 1.5 });
    const p = await ctx.newPage(); const errs = [];
    p.on("pageerror", e => errs.push(String(e)));
    await p.clock.setFixedTime(new Date("2026-12-20T08:10:00+03:00"));
    await p.goto("file:///home/claude/athkar/athkar-apk/app/src/main/assets/index.html");
    await p.evaluate(() => localStorage.setItem("athkar_tasbih_v1", JSON.stringify({ d: 0, t: 33, cur: 12, all: 1840, days: { "2026-12-20": 120 }, rounds: { "2026-12-20": 3 } })));
    await p.reload(); await p.waitForFunction(() => !document.getElementById("splash")); await p.waitForTimeout(1200);
    if (mode === "after") await p.addStyleTag({ content: CSS });
    await p.evaluate(() => { start("morning", true); for (let i = 0; i < 2; i++) { const c = document.getElementById("counter"); for (let k = 0; k < DATA.morning.items[i].n; k++) c.click(); document.getElementById("next").click(); } document.getElementById("counter").click(); });
    await p.waitForTimeout(900); await p.screenshot({ path: `${S}/r_${w}_${mode}.png` });
    const m1 = await p.evaluate(() => { const g = id => { const r = document.getElementById(id).getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height), Math.round(r.top), Math.round(r.bottom)]; }; return { counter: g("counter"), next: g("next"), body: (() => { const r = document.querySelector("#reader .body").getBoundingClientRect(); return [Math.round(r.height), document.querySelector("#reader .body").scrollHeight]; })(), vh: innerHeight, docScroll: document.documentElement.scrollHeight }; });
    await p.evaluate(() => show("tasbih")); await p.waitForTimeout(900); await p.screenshot({ path: `${S}/t_${w}_${mode}.png` });
    const m2 = await p.evaluate(() => { const g = id => { const r = document.getElementById(id).getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height), Math.round(r.top), Math.round(r.bottom)]; }; return { tsbtn: g("tsbtn"), undo: g("tsundo"), reset: g("tsreset"), tabbarTop: Math.round(document.querySelector(".tabbar").getBoundingClientRect().top), docScroll: document.documentElement.scrollHeight, vh: innerHeight }; });
    console.log(w + "x" + h, mode, JSON.stringify(m1), JSON.stringify(m2), errs.join("|"));
    await ctx.close();
  }
  await b.close();
})();
