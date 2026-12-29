const test = require("node:test");
const assert = require("node:assert/strict");
const { launch } = require("./helpers");
const fs = require("fs"), path = require("path");
const URL = "file://" + path.resolve(__dirname, "../../app/src/main/assets/index.html");
let b; test.before(async () => { b = await launch(); }); test.after(async () => { await b.close(); });
const VP = [[360, 640], [360, 740], [390, 844], [412, 915]];
const page = async (w, h) => { const c = await b.newContext({ viewport: { width: w, height: h } }); const p = await c.newPage(); await p.goto(URL); await p.waitForFunction(() => !document.getElementById("splash")); return p; };
for (const [w, h] of VP) {
  test(`tasbih at ${w}x${h}: controls sit above the tab bar and targets are >= 44px`, async () => {
    const p = await page(w, h); await p.click("#openAllDhikr"); await p.click("#tasbihEntry"); await p.waitForTimeout(800);
    const r = await p.evaluate(() => {
      const R = id => document.getElementById(id).getBoundingClientRect(), tab = document.querySelector(".tabs,nav,#tabs") && document.querySelector(".tabs,nav,#tabs").getBoundingClientRect().top;
      const sz = id => { const x = R(id); return [Math.round(x.width), Math.round(x.height)]; };
      return { tab, undoBottom: R("tsundo").bottom, undo: sz("tsundo"), reset: sz("tsreset"), btn: sz("tsbtn"), chips: [...document.querySelectorAll("#tsd button,#tst button")].map(x => Math.round(x.getBoundingClientRect().height)) };
    });
    if (h < 800 && r.tab) assert.ok(r.undoBottom <= r.tab, `undo bottom ${r.undoBottom} > tab ${r.tab}`);
    assert.ok(r.undo[1] >= 44 && r.reset[1] >= 44 && r.btn[0] >= 200);
    assert.ok(Math.min(...r.chips) >= 44);
  });
  test(`reader at ${w}x${h}: counter >= 118px (96px on short screens), 44px header buttons, hit area beyond the circle`, async () => {
    const p = await page(w, h);
    await p.evaluate(() => start("sleep", true)); await p.waitForTimeout(1000);
    const m = await p.evaluate(() => { const c = document.getElementById("counter").getBoundingClientRect(); return { w: c.width, cx: c.left + c.width / 2, cy: c.top + c.height / 2, hb: [...document.querySelectorAll(".top .icon-btn")].map(x => Math.round(x.getBoundingClientRect().width)).filter(x => x > 0) }; });
    assert.ok(m.w >= (h <= 700 ? 96 : 118)); assert.ok(m.hb.length && Math.min(...m.hb) >= 44);
    const before = await p.evaluate(() => counts[idx]);
    await p.evaluate(() => window.scrollTo(0, 0));
    await p.mouse.click(m.cx, m.cy + m.w / 2 + 15);
    const after = await p.evaluate(() => counts[idx]);
    assert.ok(after === before - 1 || m.cy + m.w / 2 + 15 > h, "tap just outside the circle should count");
  });
}


test("home hero places mosque image left and greeting right", async () => {
  const p = await page(390, 844);
  const m = await p.evaluate(() => {
    const hero=document.querySelector(".identity-hero"), photo=hero.querySelector(".hero-mosque-photo").getBoundingClientRect(), txt=hero.querySelector(".hero-txt").getBoundingClientRect();
    return {photoLeft:photo.left,photoRight:photo.right,textLeft:txt.left,textRight:txt.right,heroRight:hero.getBoundingClientRect().right};
  });
  assert.ok(m.photoLeft <= 1, `mosque image should touch the left edge: ${m.photoLeft}`);
  assert.ok(m.textRight >= m.heroRight - 24, "greeting should stay on the far right");
  assert.ok(m.photoRight < m.textRight, "photo and greeting should occupy opposite sides");
  await p.context().close();
});

test("all adhkar uses a plain settings-style heading and has no standalone search", async () => {
  const p = await page(390, 844);
  assert.equal(await p.locator("#searchopen").count(),0);
  assert.equal(await p.locator("#searchov").count(),0);
  await p.click("#openAllDhikr");
  assert.equal(await p.locator("#alladhkar .pgt").textContent(), "كل الأذكار");
  assert.equal(await p.locator("#alladhkar .section-hero").count(),0);
  const ids=["prayer","timedhikr","alladhkar","stats","quran","tasbih"];
  const backgrounds=await p.evaluate(ids=>ids.map(id=>{
    const h=document.querySelector("#"+id+" .section-hero");
    return {id,exists:!!h,bg:h?getComputedStyle(h).backgroundImage:""};
  }),ids);
  for(const x of backgrounds) assert.ok(x.exists,`missing header in ${x.id}`);
  assert.equal(new Set(backgrounds.map(x=>x.bg)).size,ids.length,"each section needs its own background treatment");
  assert.equal(await p.locator("#settings .section-hero").count(),0,"settings should not keep the large section banner");
  await p.context().close();
});

test("after-prayer dhikr is included in the offline time-selection logic", () => {
  const js=fs.readFileSync(path.resolve(__dirname,"../src/js/app.js"),"utf8");
  assert.match(js,/elapsed >= 20 \* 60000 && elapsed < 50 \* 60000/);
  assert.match(js,/return "afterprayer"/);
});

test("Quran verse and hadith sharing actions include source references", () => {
  const html=fs.readFileSync(path.resolve(__dirname,"../../app/src/main/assets/index.html"),"utf8");
  assert.match(html,/data-share-verse/);
  assert.match(html,/data-share-hadith/);
  assert.match(html,/سورة /);
  assert.match(html,/صحيح البخاري/);
  assert.match(html,/صحيح مسلم/);
});

test("Quran and hadith share controls open the image-capable share sheet", () => {
  const js=fs.readFileSync(path.resolve(__dirname,"../src/js/app.js"),"utf8");
  assert.match(js,/if\(s&&a\)openShare\(\{tag:"القرآن الكريم"/);
  assert.match(js,/if\(body\)openShare\(\{tag:/);
  assert.match(js,/AthkarApp\.shareImage\(url\.split/);
});
