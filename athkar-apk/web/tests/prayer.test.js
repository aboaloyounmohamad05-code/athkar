// Prayer times are checked against an independent astronomical reference (python `astral`, see tools/make-prayer-fixtures.py),
// in the time zone of each city, including DST transition days. Tolerance: 150 s.
const test = require("node:test");
const assert = require("node:assert/strict");
const { launch, openApp, ls } = require("./helpers");
const fx = require("./fixtures/prayer.json");
let b; test.before(async () => { b = await launch(); }); test.after(async () => { await b.close(); });
const NAMES = ["fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha"];

for (const c of fx.cases) test(`times: ${c.id} (${c.method}, asr x${c.asr}, ${c.tz}, ${c.date})`, async () => {
  const { page, errors } = await openApp(b, { tz: c.tz, now: c.date + "T05:00:00Z" });
  const got = await page.evaluate(c => {
    PR.lat = c.lat; PR.lng = c.lng; PR.method = c.method; PR.asr = c.asr;
    const [y, m, d] = c.date.split("-").map(Number), t = dayTimes(new Date(y, m - 1, d)), o = {};
    for (const k in t) o[k] = t[k] ? t[k].toISOString() : null;
    return o;
  }, c);
  for (const k of NAMES) {
    const want = c.expected[k];
    if (want === null) { assert.equal(got[k], null, `${k}: expected no time (no twilight)`); continue; }
    const diff = Math.abs(Date.parse(got[k]) - Date.parse(want)) / 1000;
    assert.ok(diff <= fx.toleranceSeconds, `${k}: got ${got[k]} want ${want} (off by ${Math.round(diff)}s)`);
  }
  const order = NAMES.map(k => got[k]).filter(Boolean).map(Date.parse);
  assert.deepEqual(order, [...order].sort((x, y) => x - y), "prayers must be in chronological order");
  assert.deepEqual(errors, []);
});

const damascus = fx.cases[0];
const setupDamascus = page => page.evaluate(() => { PR.lat = 33.5138; PR.lng = 36.2765; PR.method = "mwl"; PR.asr = 1; });
test("next prayer / countdown: after Dhuhr the next one is Asr; late evening rolls over to tomorrow's Fajr", async () => {
  let { page } = await openApp(b, { now: "2026-12-18T13:00:00+03:00" });   // 13:00 local: after dhuhr (12:31)
  await setupDamascus(page);
  let n = await page.evaluate(() => { const r = nextPrayer(); return { p: r.p, at: r.at.toISOString() }; });
  assert.equal(n.p, "asr");
  assert.ok(Math.abs(Date.parse(n.at) - Date.parse(damascus.expected.asr)) <= 150e3);
  ({ page } = await openApp(b, { now: "2026-12-18T22:00:00+03:00" }));
  await setupDamascus(page);
  n = await page.evaluate(() => { const r = nextPrayer(); return { p: r.p, at: r.at.toISOString() }; });
  assert.equal(n.p, "fajr"); assert.ok(Date.parse(n.at) > Date.parse("2026-12-18T19:00:00Z"));
  assert.equal(await page.evaluate(() => remText(90 * 60000)), "بعد ١ س و٣٠ د");
});
test("prayer screen shows six times and the city selection is saved", async () => {
  const { page, errors } = await openApp(b, { now: "2026-12-18T13:00:00+03:00" });
  await page.click("#tab_prayer");
  assert.equal(await page.locator("#plist .pr").count(), 6);
  await page.selectOption("#p_city", "19");                                  // Mecca
  const s = await ls(page, "athkar_pray_v1");
  assert.deepEqual([s.city, s.lat, s.lng], [19, 21.3891, 39.8579]);
  await page.selectOption("#p_method", "makkah"); await page.selectOption("#p_asr", "2");
  assert.deepEqual([(await ls(page, "athkar_pray_v1")).method, (await ls(page, "athkar_pray_v1")).asr], ["makkah", 2]);
  assert.deepEqual(errors, []);
});
test("alarm events handed to Android: only future events, adhan and after-prayer, within 7 days", async () => {
  const ctx = await b.newContext({ timezoneId: "Asia/Damascus", locale: "ar" });
  await ctx.addInitScript(() => { window.__ev = null; window.AthkarApp = new Proxy({ setPrayerAlarms(j) { window.__ev = JSON.parse(j); }, getReminders() { return "{}"; } }, { get: (t, k) => k in t ? t[k] : () => "" }); });
  const page = await ctx.newPage(); const errs = []; page.on("pageerror", e => errs.push(String(e)));
  await page.clock.setFixedTime(new Date("2026-12-18T13:00:00+03:00"));
  await page.goto(require("./helpers").INDEX_URL); await page.waitForFunction(() => !document.getElementById("splash"));
  await page.evaluate(() => { PR.adhan = true; PR.after = false; syncPrayerAlarms(); });
  let ev = await page.evaluate(() => __ev);
  const now = Date.parse("2026-12-18T10:00:00Z");
  assert.ok(ev.length >= 30 && ev.length <= 35, "adhan events: " + ev.length);
  assert.ok(ev.every(e => e.k === "adhan" && e.t > now && e.t < now + 8 * 864e5));
  assert.ok(!ev.some(e => e.p === "fajr" && new Date(e.t).toISOString().startsWith("2026-12-18")), "today's Fajr already passed");
  await page.evaluate(() => { PR.after = true; syncPrayerAlarms(); });
  ev = await page.evaluate(() => __ev);
  assert.ok(ev.some(e => e.k === "after") && ev.some(e => e.k === "adhan"));
  await page.evaluate(() => { PR.adhan = false; PR.after = false; syncPrayerAlarms(); });
  assert.deepEqual(await page.evaluate(() => __ev), []);
  assert.deepEqual(errs, []);
  await ctx.close();
});

const qibla = [["Damascus", 33.5138, 36.2765, 164.5], ["London", 51.5074, -0.1278, 118.99], ["New York", 40.7128, -74.006, 58.48], ["Jakarta", -6.2088, 106.8456, 295.15], ["Cairo", 30.0444, 31.2357, 136.1]];
for (const [name, lat, lng, want] of qibla) test("qibla bearing: " + name, async () => {
  const { page } = await openApp(b);
  const got = await page.evaluate(([a, o]) => qiblaBearing(a, o), [lat, lng]);
  assert.ok(Math.abs(got - want) < 0.6, `${name}: ${got.toFixed(2)} vs ${want}`);
});
test("distance to the Kaaba from Damascus is ~1,389 km (haversine, computed independently)", async () => {
  const { page } = await openApp(b);
  const km = await page.evaluate(() => kaabaKm(33.5138, 36.2765)); assert.ok(Math.abs(km - 1389) <= 10, String(km));
});

test("adhan playback service has wake-lock permission and a packaged M4A source", () => {
  const fs = require("node:fs"), path = require("node:path");
  const manifest = fs.readFileSync(path.resolve(__dirname, "../../app/src/main/AndroidManifest.xml"), "utf8");
  const service = fs.readFileSync(path.resolve(__dirname, "../../app/src/main/java/com/athkar/app/AdhanService.java"), "utf8");
  const audio = path.resolve(__dirname, "../../app/src/main/res/raw/adhan.m4a");
  assert.match(manifest, /android\.permission\.WAKE_LOCK/);
  assert.match(manifest, /android:name="\.AdhanService"/);
  assert.match(service, /setWakeMode/);
  assert.match(service, /openRawResourceFd\(R\.raw\.adhan\)/);
  assert.match(service, /prepareAsync\(\)/);
  assert.ok(fs.existsSync(audio) && fs.statSync(audio).size > 100000, "adhan recording must be packaged");
});

test("SVG prayer-clock hands rotate as centered groups around the same dial pivot", async () => {
  const { page, errors } = await openApp(b, { now: "2026-12-18T15:15:30+03:00" });
  await page.click("#tab_prayer");
  const hands = await page.evaluate(() => {
    updatePrayerClock();
    return ["clockHour","clockMinute","clockSecond"].map(id => {
      const node = document.getElementById(id);
      return { tag: node.tagName.toLowerCase(), transform: node.getAttribute("transform") };
    });
  });
  assert.deepEqual(hands.map(x => x.tag), ["g","g","g"]);
  assert.deepEqual(hands.map(x => x.transform), [
    "rotate(97.5 100 100)",
    "rotate(93 100 100)",
    "rotate(180 100 100)"
  ]);
  assert.deepEqual(errors, []);
});
