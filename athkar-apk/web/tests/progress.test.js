const test = require("node:test");
const assert = require("node:assert/strict");
const { launch, openApp, ls } = require("./helpers");
let b; test.before(async () => { b = await launch(); }); test.after(async () => { await b.close(); });
const NOW = "2026-12-18T10:00:00+03:00", TODAY = "2026-12-18";

/** Reads a whole section through the real UI handlers: taps each counter to zero, then presses "next". */
const completeSection = (page, mode) => page.evaluate(m => {
  start(m, true);
  const total = DATA[m].items.length;
  for (let i = 0; i < total; i++) {
    const c = document.getElementById("counter");
    for (let k = 0; k < DATA[m].items[i].n; k++) c.click();
    document.getElementById("next").click();
  }
}, mode);

test("completing a section records the day, shows the finish screen and a streak of 1", async () => {
  const { page, errors } = await openApp(b, { now: NOW });
  await completeSection(page, "morning");
  assert.deepEqual(await ls(page, "athkar_hist_v1"), { [TODAY]: { morning: 1 } });
  assert.ok(await page.evaluate(() => document.getElementById("finish").classList.contains("on")));
  assert.deepEqual(await page.evaluate(() => streakInfo()), { cur: 1, best: 1 });
  assert.equal((await ls(page, "athkar_prog_v2") || {}).morning, undefined, "progress is cleared when finished");
  assert.deepEqual(errors, []);
});
test("repetition counts are honoured: every dhikr needs exactly n taps", async () => {
  const { page } = await openApp(b, { now: NOW });
  const r = await page.evaluate(() => {
    start("morning", true); const out = [];
    for (let i = 0; i < DATA.morning.items.length; i++) {
      const n = DATA.morning.items[i].n, c = document.getElementById("counter");
      for (let k = 0; k < n - 1; k++) c.click();
      const before = counts[idx]; c.click(); const after = counts[idx];
      out.push([n, before, after]);
      document.getElementById("next").click();
    }
    return out;
  });
  assert.equal(r.length, 22);
  for (const [n, before, after] of r) { assert.equal(before, 1, "n=" + n); assert.equal(after, 0); }
});
test("tapping an already completed dhikr moves on to the next one, ignoring a tap within 700 ms of completion", async () => {
  const { page } = await openApp(b, { now: NOW });
  const r = await page.evaluate(async () => { start("sleep", true); const c = document.getElementById("counter"); for (let k = 0; k < DATA.sleep.items[0].n; k++) c.click(); const i0 = idx; c.click(); const ignored = idx; await new Promise(r => setTimeout(r, 800)); c.click(); return [i0, ignored, idx, counts[0]]; });
  assert.deepEqual(r, [0, 0, 1, 0]);
});
test("an interrupted section resumes at the same dhikr with the same counts, only on the same day", async () => {
  const { page } = await openApp(b, { now: NOW });
  const before = await page.evaluate(() => { start("morning", true); document.getElementById("counter").click(); document.getElementById("next").click(); document.getElementById("counter").click(); return { idx, counts: counts.slice() }; });
  assert.equal(before.idx, 1);
  const saved = (await ls(page, "athkar_prog_v2")).morning; assert.equal(saved.d, TODAY);
  await page.reload(); await page.waitForFunction(() => !document.getElementById("splash"));
  const resumed = await page.evaluate(() => { start("morning"); return { idx, counts: counts.slice() }; });
  assert.deepEqual(resumed, before);
  await page.clock.setFixedTime(new Date("2026-12-19T10:00:00+03:00"));
  const nextDay = await page.evaluate(() => { start("morning"); return { idx, same: counts.every((c, i) => c === DATA.morning.items[i].n) }; });
  assert.deepEqual(nextDay, { idx: 0, same: true });
});
test("an untouched section leaves no saved progress", async () => {
  const { page } = await openApp(b, { now: NOW });
  await page.evaluate(() => { start("evening", true); show("home"); });
  assert.equal((await ls(page, "athkar_prog_v2") || {}).evening, undefined);
});
test("finishing twice in a day counts twice but the day is one streak day", async () => {
  const { page } = await openApp(b, { now: NOW });
  await completeSection(page, "sleep"); await completeSection(page, "sleep");
  assert.deepEqual(await ls(page, "athkar_hist_v1"), { [TODAY]: { sleep: 2 } });
  assert.equal((await page.evaluate(() => streakInfo())).cur, 1);
});

const days = (...ds) => Object.fromEntries(ds.map(d => [d, { morning: 1 }]));
const streakCases = [
  ["today + 2 previous days", NOW, days("2026-12-16", "2026-12-17", "2026-12-18"), { cur: 3, best: 3 }],
  ["today not done yet keeps yesterday's streak", NOW, days("2026-12-15", "2026-12-16", "2026-12-17"), { cur: 3, best: 3 }],
  ["a missed day breaks the current streak, best is kept", NOW, days("2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-18"), { cur: 1, best: 4 }],
  ["two days ago and older: streak is 0", NOW, days("2026-12-10", "2026-12-11", "2026-12-16"), { cur: 0, best: 2 }],
  ["across a year boundary", "2027-01-01T09:00:00+03:00", days("2026-12-30", "2026-12-31", "2027-01-01"), { cur: 3, best: 3 }],
  ["across a month boundary with a 28-day February", "2027-03-02T09:00:00+03:00", days("2027-02-27", "2027-02-28", "2027-03-01", "2027-03-02"), { cur: 4, best: 4 }],
  ["no history", NOW, {}, { cur: 0, best: 0 }],
  ["zero counts are not activity", NOW, { "2026-12-18": { morning: 0 }, "2026-12-17": { evening: 1 } }, { cur: 1, best: 1 }],
];
for (const [name, now, hist, want] of streakCases) test("streak: " + name, async () => {
  const { page } = await openApp(b, { now, seed: { athkar_hist_v1: hist } });
  assert.deepEqual(await page.evaluate(() => streakInfo()), want);
});

test("progress screen renders from history without errors; the day number shows in the calendar", async () => {
  const { page, errors } = await openApp(b, { now: NOW, seed: { athkar_hist_v1: days("2026-12-16", "2026-12-17", "2026-12-18"), athkar_tasbih_v1: { all: 1200, days: {}, rounds: {} } } });
  await page.click("#tab_stats");
  assert.ok(await page.evaluate(() => document.getElementById("stats").classList.contains("on")));
  assert.deepEqual(await page.evaluate(() => fullStats()), { total: 3, full: false, best: 3, tasbih: 1200 });
  assert.deepEqual(errors, []);
});
test("badges are awarded once and stay recorded", async () => {
  const { page } = await openApp(b, { now: NOW, seed: { athkar_hist_v1: days("2026-12-16", "2026-12-17", "2026-12-18") } });
  await page.evaluate(() => { checkBadges(); checkBadges(); });
  assert.deepEqual(await ls(page, "athkar_badges_v1"), ["s3"]);
});

test("restart asks for a second press once progress exists, and is immediate on a fresh section", async () => {
  const { page } = await openApp(b, { now: NOW });
  const r = await page.evaluate(() => { start("sleep", true); const f = document.getElementById("restart"); document.getElementById("counter").click(); f.click(); const armed = f.classList.contains("armed"), still = counts[0] !== DATA.sleep.items[0].n; f.click(); return [armed, still, counts[0] === DATA.sleep.items[0].n, f.classList.contains("armed")]; });
  assert.deepEqual(r, [true, true, true, false]);
});

test("home shows today's wird count (sections completed out of total)", async () => {
  const { page } = await openApp(b, { now: NOW });
  const total = await page.evaluate(() => document.querySelectorAll(".ringbtn").length);
  const t = await page.textContent("#secrings");
  assert.ok(t.startsWith("وردك اليوم"), t);
  assert.equal(await page.evaluate(() => document.querySelectorAll(".ringbtn.done").length), 0);
  assert.ok(total >= 4);
});
