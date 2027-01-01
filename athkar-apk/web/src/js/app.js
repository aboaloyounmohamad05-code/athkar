/* ===================== المنطق ===================== */
const $ = id => document.getElementById(id);
const AR = n => String(n).replace(/\d/g, d => "٠١٢٣٤٥٦٧٨٩"[d]);
const hasApp = () => typeof AthkarApp !== "undefined";
const pad2 = n => String(n).padStart(2, "0");
const dkey = (d = new Date()) => d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
const store = {
  get(k, d){ try{ const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); }catch(e){ return d; } },
  set(k, v){ try{ localStorage.setItem(k, JSON.stringify(v)); }catch(e){} }
};

const ORDER = ["morning", "evening", "afterprayer", "sleep", "wake"];
let compassOn = false;
const EXTRA = ["home", "food", "wudu", "mosque", "travel", "rain", "istikhara", "distress", "sick", "daily"];
const MODE_ICONS = {morning:"i-sunrise",evening:"i-moon-stars",afterprayer:"i-prayer-beads",sleep:"i-moon-stars",wake:"i-sunrise",home:"i-house-heart",food:"i-utensils",wudu:"i-droplet",mosque:"i-mosque",travel:"i-plane",rain:"i-cloud-rain",istikhara:"i-compass-star",distress:"i-hand-heart",sick:"i-heart-pulse",daily:"i-clock",fav:"i-star",custom:"i-book-open"};
const META = {
  morning:     {short: "الصباح",     desc: "من بعد الفجر حتى طلوع الشمس وما بعده", icon: "i-sunrise"},
  evening:     {short: "المساء",     desc: "من بعد العصر حتى غروب الشمس وما بعده", icon: "i-moon-stars"},
  afterprayer: {short: "بعد الصلاة", desc: "بعد كل صلاة مكتوبة",                    icon: "i-prayer-beads"},
  sleep:       {short: "النوم",      desc: "عند الذهاب إلى الفراش",                 icon: "i-moon-stars"},
  wake:        {short: "الاستيقاظ",  desc: "عند الاستيقاظ من النوم",                icon: "i-sunrise"}
};

/* ---------- الإعدادات والمظهر ---------- */
const SAVED_SET = store.get("athkar_set_v1", {});
const SET = Object.assign({theme: "light", haptics: true, sound: false, fs: 1, auto: false, showFadl: true, showRef: true, tashkeel: true}, SAVED_SET);
const saveSet = () => store.set("athkar_set_v1", SET);
// لا نستبدل اختيار المظهر السابق عند التحديث؛ نضيف الافتراضي فقط للمستخدم الجديد.
if(!SET.v4){ SET.v4 = 1; if(!SAVED_SET.theme) SET.theme = "light"; }
const mq = window.matchMedia ? window.matchMedia("(prefers-color-scheme: light)") : null;
function applyTheme(){
  const light = SET.theme === "light" || (SET.theme === "auto" && mq && mq.matches);
  document.documentElement.dataset.theme = light ? "light" : "dark";
}
if(mq && mq.addEventListener) mq.addEventListener("change", applyTheme);
applyTheme();
function applyFs(){ document.documentElement.style.setProperty("--fs", SET.fs); }
applyFs();

function buzz(ms){
  if(!SET.haptics) return;
  try{
    if(hasApp() && typeof AthkarApp.vibrate === "function") AthkarApp.vibrate(ms);
    else if(navigator.vibrate) navigator.vibrate(ms);
  }catch(e){}
}
let uiAudioContext=null;
function playCompletionTone(){
  if(!SET.sound || screens.quran.classList.contains("on") || screens.prayer.classList.contains("on")) return;
  try{
    const Ctx=window.AudioContext||window.webkitAudioContext;if(!Ctx)return;
    uiAudioContext=uiAudioContext||new Ctx();
    if(uiAudioContext.state==="suspended")uiAudioContext.resume();
    const now=uiAudioContext.currentTime;
    [659.25,880].forEach((hz,i)=>{
      const osc=uiAudioContext.createOscillator(),gain=uiAudioContext.createGain();
      osc.type="sine";osc.frequency.setValueAtTime(hz,now+i*.11);
      gain.gain.setValueAtTime(.0001,now+i*.11);
      gain.gain.exponentialRampToValueAtTime(.055,now+i*.11+.018);
      gain.gain.exponentialRampToValueAtTime(.0001,now+i*.11+.22);
      osc.connect(gain);gain.connect(uiAudioContext.destination);
      osc.start(now+i*.11);osc.stop(now+i*.11+.24);
    });
  }catch(e){}
}
let toastT;
function toast(msg){
  const t = $("toast"); t.textContent = msg; t.classList.add("on");
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("on"), 1600);
}

/* ---------- السجل: الإنجاز اليومي والسلسلة ---------- */
let hist = store.get("athkar_hist_v1", {});
function markDone(m){
  const k = dkey();
  hist[k] = hist[k] || {};
  hist[k][m] = (hist[k][m] || 0) + 1;
  store.set("athkar_hist_v1", hist);
}
const doneToday = m => !!(hist[dkey()] && hist[dkey()][m]);
const dayDone = k => { const h = hist[k]; return !!h && Object.keys(h).some(x => h[x] > 0); };
function streakInfo(){
  const d = new Date();
  if(!dayDone(dkey(d))) d.setDate(d.getDate() - 1);
  let cur = 0;
  while(dayDone(dkey(d))){ cur++; d.setDate(d.getDate() - 1); }
  const keys = Object.keys(hist).filter(dayDone).sort();
  let best = 0, run = 0, prev = null;
  for(const k of keys){
    const p = k.split("-").map(Number), t = new Date(p[0], p[1] - 1, p[2]);
    if(prev && Math.round((t - prev) / 864e5) === 1) run++; else run = 1;
    if(run > best) best = run;
    prev = t;
  }
  return {cur, best: Math.max(best, cur)};
}

/* ---------- حفظ التقدّم داخل الذكر ---------- */
const PKEY = "athkar_prog_v2";
const readProg = () => store.get(PKEY, {});
function loadProg(m){
  const p = readProg()[m], items = DATA[m].items;
  if(!p || p.d !== dkey() || !Array.isArray(p.counts) || p.counts.length !== items.length || !(p.idx >= 0 && p.idx < items.length)) return null;
  return p;
}
function clearProg(m){ const o = readProg(); delete o[m]; store.set(PKEY, o); }
function saveProg(){
  if(!mode || !screens.reader.classList.contains("on")) return;
  const items = DATA[mode].items, o = readProg();
  const touched = idx > 0 || counts.some((c, i) => c !== items[i].n);
  if(touched) o[mode] = {d: dkey(), idx: idx, counts: counts.slice()}; else delete o[mode];
  store.set(PKEY, o);
}
function fracOf(m){
  if(doneToday(m) && !loadProg(m)) return 1;
  const p = loadProg(m);
  if(!p) return 0;
  return p.counts.filter(c => c === 0).length / p.counts.length;
}

/* ---------- التنقّل بين الشاشات ---------- */
const screens = {home: $("home"), timedhikr: $("timedhikr"), alladhkar: $("alladhkar"), duas: $("duas"), quran: $("quran"), stats: $("stats"), reader: $("reader"), finish: $("finish"), settings: $("settings"), tasbih: $("tasbih"), custom: $("customscr"), prayer: $("prayer")};
let mode = "morning", idx = 0, counts = [];
const hourNow = () => { const d = new Date(); return d.getHours() + d.getMinutes() / 60; };
const timeMode = () => { const h = hourNow(); return (h >= 4.5 && h < 15.5) ? "morning" : "evening"; };
const suggestMode = () => {
  const now = new Date(), h = hourNow();
  // أذكار ما بعد الصلاة تُقترح من الدقيقة 20 إلى الدقيقة 50 بعد الصلاة.
  // نعتمد مواقيت الصلاة المحسوبة محلياً؛ لا حاجة إلى اتصال بالإنترنت.
  if (typeof PRAY5 !== "undefined" && typeof dayTimes === "function") {
    const times = dayTimes(now);
    for (const prayer of PRAY5) {
      const at = times[prayer];
      if (!at) continue;
      const elapsed = now.getTime() - at.getTime();
      if (elapsed >= 20 * 60000 && elapsed < 50 * 60000) return "afterprayer";
    }
  }
  return (h >= 4.5 && h < 15.5) ? "morning" : (h >= 15.5 && h < 21) ? "evening" : "sleep";
};

function show(name){
  for(const k in screens) screens[k].classList.toggle("on", k === name);
  const tabbed = ["home","timedhikr","alladhkar","duas","quran","stats","tasbih","prayer"].includes(name);
  document.body.classList.toggle("has-tabs", tabbed);
  const tabOf = {alladhkar:"home", duas:"home", timedhikr:"home", tasbih:"home"}[name] || name;
  document.querySelectorAll(".tab").forEach(t => t.classList.toggle("on", t.dataset.to === tabOf));
  if(name === "home"){ document.body.dataset.mode = timeMode(); refreshDyn(); refreshHome(); }
  if(name === "timedhikr"){ refreshHome(); renderTimeDhikr(); }
  if(name === "alladhkar"){ refreshDyn(); renderCats(); refreshHome(); }
  if(name === "duas") renderDuas();
  if(name === "quran") initQuran();
  if(name === "tasbih") renderTasbih();
  if(name !== "prayer") stopCompass();
  if(name === "prayer"){ renderPrayer(); startCompass(); }
  if(name === "stats") renderStats();
  if(name === "settings") fillSettings();
  window.scrollTo(0, 0);
}
document.querySelectorAll(".tab").forEach(t => t.addEventListener("click", () => { buzz(8); show(t.dataset.to); }));
window.__back = function(){
  if(!screens.home.classList.contains("on")){ show("home"); return "handled"; }
  return "exit";
};

/* ---------- مشهد الرأس (يتبدّل مع الوقت) ---------- */
const PHASES = [
  {k: "night",   a: 19.5, b: 28.5, s: ["#060919", "#111641", "#232a63"], sil: "#030712", far: "#0d1433", stars: 1,   win: 1,  g: "ليلة هانئة، لا تنسَ أذكار النوم"},
  {k: "fajr",    a: 4.5,  b: 6,    s: ["#171a45", "#4c4585", "#e49a78"], sil: "#0a0d24", far: "#2b2c63", stars: .55, win: .8, g: "بارك الله في فجرك"},
  {k: "morning", a: 6,    b: 11,   s: ["#1c7d69", "#58b293", "#f6e2a8"], sil: "#0b3a2e", far: "#2d7d68", stars: 0,   win: 0,  g: "صباح الخير"},
  {k: "noon",    a: 11,   b: 15.5, s: ["#1f8a99", "#74c6c3", "#eef2cf"], sil: "#0f4a3c", far: "#4a9a88", stars: 0,   win: 0,  g: "ظهر مبارك"},
  {k: "asr",     a: 15.5, b: 17.7, s: ["#2f7469", "#d7a65c", "#f8d48e"], sil: "#10382e", far: "#7d8a5c", stars: 0,   win: .2, g: "عصر مبارك"},
  {k: "sunset",  a: 17.7, b: 19.5, s: ["#2b2457", "#b8503f", "#f0a24f"], sil: "#14091a", far: "#5a2f4f", stars: .35, win: .9, g: "مساء الخير"}
];
function phaseOf(h){
  const hh = h < 4.5 ? h + 24 : h;
  return PHASES.find(p => hh >= p.a && hh < p.b) || PHASES[0];
}
function updateSky(){
  // الرأس أصبح زخرفة ثابتة؛ نحتفظ فقط بتحية الوقت دون مشهد متحرك.
  $("greet").textContent = phaseOf(hourNow()).g;
}
const DAYS = ["الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
function dateLine(){
  let hj = "";
  try{
    hj = AR(new Intl.DateTimeFormat("ar-SA-u-ca-islamic-umalqura", {day: "numeric", month: "long", year: "numeric"}).format(new Date()));
    hj = hj.replace(/\s*هـ\s*$/, "") + " هـ";
  }catch(e){}
  return DAYS[new Date().getDay()] + (hj ? " · " + hj : "");
}

/* ---------- ذكر اليوم ---------- */
const DAILY = (function(){
  const seen = new Set(), list = [];
  for(const m of ORDER.concat(EXTRA)) for(const it of DATA[m].items){
    if(it.t.length >= 18 && it.t.length <= 170 && !seen.has(it.t)){ seen.add(it.t); list.push(it); }
  }
  const d = new Date(), doy = Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 864e5);
  return list[doy % list.length];
})();
const shareText = it => it.t + "\n\n" + (it.r || "") + "\n\n— تطبيق مسلم";
function doShare(text){
  if(hasApp() && typeof AthkarApp.share === "function"){ AthkarApp.share(text); return; }
  if(navigator.share){ navigator.share({text}).catch(() => {}); return; }
  copyText(text);
}
function copyText(t){
  const ta = document.createElement("textarea");
  ta.value = t; ta.style.cssText = "position:fixed;opacity:0;top:0;left:0";
  document.body.appendChild(ta); ta.select();
  let ok = false;
  try{ ok = document.execCommand("copy"); }catch(e){}
  ta.remove();
  toast(ok ? "تم النسخ ✓" : "تعذّر النسخ");
}

/* ---------- بناء الشاشة الرئيسية ---------- */
const CIRC = 182.2;
$("rings").innerHTML = ORDER.map(m => `
  <button class="ringbtn" data-go="${m}" aria-label="${DATA[m].title}">
    <div class="rb">
      <svg class="r" viewBox="0 0 64 64"><circle class="bg" cx="32" cy="32" r="29"/><circle class="fg" cx="32" cy="32" r="29"/></svg>
      <div class="ico"><svg class="ic"><use href="#${META[m].icon}"/></svg></div>
      <span class="ok"><svg class="ic"><use href="#i-check"/></svg></span>
    </div>
    <div class="rl">${META[m].short}</div>
    <div class="rs" data-rs="${m}"></div>
  </button>`).join("");
function renderCats(){
  const iconFor = MODE_ICONS;
  const catButton = (key,title,icon,extra="") => `<button class="cat ${extra}" data-go="${key}"><span class="cat-icon"><svg class="ic"><use href="#${icon}"/></svg></span><span class="cat-name">${title}</span></button>`;
  $("cats").innerHTML = EXTRA.map(m => catButton(m,DATA[m].title,iconFor[m]||"i-star")).join("")
    + catButton("fav","مفضلتي"+(FAV.length ? " ("+AR(FAV.length)+")" : ""),"i-star","special")
    + catButton("custom","أذكاري"+(CUSTOM.length ? " ("+AR(CUSTOM.length)+")" : ""),"i-book-open","special");
  $("cats").querySelectorAll("[data-go]").forEach(b => b.addEventListener("click", () => go(b.dataset.go)));
}
function go(m){ buzz(10); if(m === "custom"){ openCustom(); return; } start(m); }
document.querySelectorAll("#rings [data-go]").forEach(b => b.addEventListener("click", () => go(b.dataset.go)));
$("openAllDhikr").addEventListener("click", () => { buzz(8); show("alladhkar"); });
$("openDuas").addEventListener("click", () => { buzz(8); show("duas"); });
function renderTimeDhikr(){
  const m=suggestMode(),p=loadProg(m),done=doneToday(m)&&!p;
  $("timeIcon").innerHTML='<svg class="ic"><use href="#'+META[m].icon+'"/></svg>';
  $("timeTag").textContent=done?"أتممت هذا الورد اليوم":"الورد المناسب حسب الوقت";
  $("timeTitle").textContent=DATA[m].title;
  $("timeDescription").textContent=META[m].desc;
  $("timeProgress").textContent=done?"أكملت أذكار هذا الوقت اليوم، ويمكنك إعادتها متى شئت.":p?"لديك متابعة محفوظة عند الذكر "+AR(p.idx+1)+" من "+AR(DATA[m].items.length)+".":"هذا الورد محفوظ داخل التطبيق ويعمل دون اتصال بالإنترنت.";
  $("timeStart").textContent=done?"إعادة الورد":"ابدأ الذكر الآن";
  $("timeStart").onclick=()=>{buzz(10);start(m,done);};
}
function refreshHome(){
  updateSky();
  $("hdate").textContent = dateLine();
  // السلسلة
  const sk = streakInfo();
  if(hasApp() && typeof AthkarApp.setWidget === "function"){ try{ AthkarApp.setWidget(DAILY.t, DAILY.r, sk.cur > 0 ? "🔥 " + AR(sk.cur) + " يوم متتالٍ" : ""); }catch(e){} }
  updateNextPrayer();
  const now = new Date();
  $("hijriToday").textContent = new Intl.DateTimeFormat("ar-SA-u-ca-islamic-umalqura",{day:"numeric",month:"long",year:"numeric"}).format(now);
  $("gregToday").textContent = new Intl.DateTimeFormat("ar",{day:"numeric",month:"long",year:"numeric"}).format(now);
  // بطاقة الآن
  const m = suggestMode(), nc = $("nowcard"), p = loadProg(m), done = doneToday(m) && !p;
  nc.dataset.m = m;
  $("nc_art").innerHTML = `<use href="#${META[m].icon}"/>`;
  $("nc_t").textContent = DATA[m].title;
  $("nc_d").textContent = done ? "أتممتَ هذا القسم اليوم ✓ · اضغط للإعادة"
    : p ? "تابع من الذكر " + AR(p.idx + 1) + " من " + AR(DATA[m].items.length)
        : META[m].desc;
  $("nc_chip").textContent = done ? "أحسنت" : "الوقت المناسب الآن";
  $("nc_bar").style.width = Math.round(fracOf(m) * 100) + "%";
  nc.onclick = () => { buzz(8); show("timedhikr"); };
  // تحديث مؤشرات الأقسام عند عرض صفحة كل الأذكار
  document.querySelectorAll(".ringbtn").forEach(b => {
    const k = b.dataset.go, f = fracOf(k), n = DATA[k].items.length, pr = loadProg(k);
    b.classList.toggle("done", f >= 1);
    b.querySelector(".fg").style.strokeDashoffset = (CIRC * (1 - f)).toFixed(1);
    b.querySelector(".rs").textContent = f >= 1 ? "تمّ ✓" : pr ? "متابعة" : AR(n) + " ذكرًا";
  });
}

$("settingsbtn").addEventListener("click",()=>{buzz(8);show("settings");});
$("tasbihEntry").addEventListener("click",()=>{buzz(8);show("tasbih");});
$("themebtn").addEventListener("click", () => {
  const light = document.documentElement.dataset.theme === "light";
  SET.theme = light ? "dark" : "light"; saveSet(); applyTheme(); buzz(10);
});

/* ---------- صفحة التقدّم ---------- */
const MONTHS = ["كانون الثاني", "شباط", "آذار", "نيسان", "أيار", "حزيران", "تموز", "آب", "أيلول", "تشرين الأول", "تشرين الثاني", "كانون الأول"];
let cm = new Date(); cm.setDate(1);
function renderStats(){
  const nowDate = new Date();
  $("hijriToday").textContent = new Intl.DateTimeFormat("ar-SA-u-ca-islamic-umalqura",{day:"numeric",month:"long",year:"numeric"}).format(nowDate);
  $("gregToday").textContent = new Intl.DateTimeFormat("ar",{day:"numeric",month:"long",year:"numeric"}).format(nowDate);
  const sk = streakInfo();
  $("st_now").textContent = AR(sk.cur);
  $("st_best").textContent = AR(sk.best);
  const mk = new Date().getFullYear() + "-" + pad2(new Date().getMonth() + 1);
  let total = 0, monthDays = 0; const per = {};
  for(const k in hist){
    if(k.startsWith(mk) && dayDone(k)) monthDays++;
    for(const m in hist[k]){ total += hist[k][m]; per[m] = (per[m] || 0) + hist[k][m]; }
  }
  $("st_month").textContent = AR(monthDays);
  $("st_total").textContent = AR(total);
  // التقويم
  const y = cm.getFullYear(), mo = cm.getMonth();
  $("cmon").textContent = MONTHS[mo] + " " + AR(y);
  const lead = (new Date(y, mo, 1).getDay() + 1) % 7, days = new Date(y, mo + 1, 0).getDate();
  const today = dkey(), tdy = new Date(); tdy.setHours(0, 0, 0, 0);
  let g = "";
  for(let i = 0; i < lead; i++) g += "<div></div>";
  for(let d = 1; d <= days; d++){
    const k = y + "-" + pad2(mo + 1) + "-" + pad2(d), h = hist[k];
    const n = h ? Math.min(3, Object.keys(h).filter(x => h[x] > 0).length) : 0;
    const fut = new Date(y, mo, d) > tdy;
    const hd = new Intl.DateTimeFormat("ar-SA-u-ca-islamic-umalqura",{day:"numeric"}).format(new Date(y, mo, d));
    g += `<div class="d${n ? " on" + n : ""}${k === today ? " today" : ""}${fut ? " fut" : ""}"><b>${AR(d)}</b><small>${hd}</small></div>`;
  }
  $("cgrid").innerHTML = g;
  renderWeek(); renderBadges();
  const other = total - ORDER.reduce((a, m) => a + (per[m] || 0), 0);
  $("bymode").innerHTML = ORDER.map(m => `<div class="bm"><svg class="ic"><use href="#${META[m].icon}"/></svg><span>${DATA[m].title}</span><b>${AR(per[m] || 0)}</b></div>`).join("") + `<div class="bm"><svg class="ic"><use href="#i-star"/></svg><span>أذكار أخرى</span><b>${AR(other)}</b></div>`;
}
$("cprev").addEventListener("click", () => { cm.setMonth(cm.getMonth() - 1); renderStats(); });
$("cnext").addEventListener("click", () => { cm.setMonth(cm.getMonth() + 1); renderStats(); });

/* ---------- القارئ ---------- */
function start(m, fresh, at){
  if(m === "fav" || m === "custom") refreshDyn();
  if(!DATA[m].items.length){ toast(m === "fav" ? "اضغط ★ في أي ذكر لإضافته هنا" : "أضف أذكارك أولًا"); return; }
  mode = m; idx = 0;
  counts = DATA[m].items.map(i => i.n);
  if(!fresh){ const p = loadProg(m); if(p){ idx = p.idx; counts = p.counts.slice(); } }
  else clearProg(m);
  if(at != null && at >= 0 && at < DATA[m].items.length) idx = at;
  document.body.dataset.mode = m;
  $("rtitle").textContent = DATA[m].title;
  show("reader");
  render(0);
}

const TK = /[\u064B-\u065F\u0670\u06D6-\u06ED]/g;
function sizeClass(len){ return len < 90 ? "s0" : len < 200 ? "s1" : len < 400 ? "s2" : "s3"; }

function dhikrIcon(it,category){
  const t=qNorm((it&&it.t||"")+" "+(it&&it.tag||""));
  if(/ايه الكرسي|قران|قرآن|سوره/.test(t))return "i-book-open";
  if(/استغفر|غفر|توب|رحم|مغفره/.test(t))return "i-hand-heart";
  if(/سبحان|الحمد|الله اكبر|لا اله الا الله|اذكار/.test(t))return "i-prayer-beads";
  if(/صل على|الصلاه على النبي|محمد رسول الله/.test(t))return "i-mosque";
  if(/اعوذ|احفظني|احفظنا|الشيطان|الحسد|شر ما/.test(t))return "i-shield";
  if(/رزق|طعام|اكل|جوع/.test(t))return "i-utensils";
  if(/سفر|ركوب|مسافر|دابه/.test(t))return "i-plane";
  if(/مطر|غيث|ريح|رعد|سحاب/.test(t))return "i-cloud-rain";
  if(/مريض|شفاء|مرض|وجع|الم/.test(t))return "i-heart-pulse";
  if(/وضوء|طهاره|ماء/.test(t))return "i-droplet";
  if(/صباح|اصبح|صبح/.test(t))return "i-sunrise";
  if(/مساء|امسى|ليل|نام|نوم/.test(t))return "i-moon-stars";
  if(/دعاء|اللهم|ربنا|يا رب/.test(t))return "i-hand-heart";
  return MODE_ICONS[category]||"i-prayer-beads";
}
function render(dir){
  const items = DATA[mode].items, it = items[idx], total = items.length;
  const card = $("card");
  card.style.setProperty("--dx", dir >= 0 ? "-26px" : "26px");
  card.classList.remove("swap"); void card.offsetWidth; card.classList.add("swap");

  $("tag").innerHTML = '<span class="reader-tag-icon"><svg class="ic"><use href="#' + dhikrIcon(it,mode) + '"/></svg></span><span>' + qEsc(it.tag) + '</span>';
  const tx = $("text");
  tx.className = "text " + sizeClass(it.t.length);
  tx.textContent = SET.tashkeel ? it.t : it.t.replace(TK, "");
  $("fadl").textContent = it.f || "";
  $("fadl").style.display = (it.f && SET.showFadl) ? "" : "none";
  $("ref").textContent = it.r || "";
  $("ref").style.display = (it.r && SET.showRef) ? "" : "none";
  $("favbtn").classList.toggle("on", isFav(it));
  card.querySelector(".body").scrollTop = 0;

  const pct = Math.round(((idx + 1) / total) * 100);
  $("pfill").style.width = pct + "%";
  $("pbar").setAttribute("aria-valuenow", pct);
  $("ptxt").textContent = "الذكر " + AR(idx + 1) + " من " + AR(total);
  $("ppct").textContent = AR(pct) + "٪";

  $("prev").disabled = idx === 0;
  $("next").firstChild.nodeValue = idx === total - 1 ? "إنهاء" : "التالي";
  drawCounter();
}

function drawCounter(){
  const it = DATA[mode].items[idx], left = counts[idx], c = $("counter");
  const once = it.n === 1;
  c.classList.toggle("once", once);
  c.classList.toggle("done", left === 0);
  $("cnum").textContent = left === 0 ? "✓" : AR(left);
  $("clab").textContent = left === 0 ? (idx === DATA[mode].items.length - 1 ? "المس للإنهاء" : "المس للتالي") : (once ? "مرة واحدة" : "اضغط للعدّ");
  $("ring").style.strokeDashoffset = 289 - 289 * ((it.n - left) / it.n);
  saveProg();
}

function pulse(el){ el.classList.remove("pulse"); void el.offsetWidth; el.classList.add("pulse"); }
function burst(){
  const c = $("counter");
  for(let i = 0; i < 12; i++){
    const s = document.createElement("i"), a = i / 12 * Math.PI * 2, r = 56 + Math.random() * 20;
    s.className = "sp";
    s.style.setProperty("--x", Math.cos(a) * r + "px"); s.style.setProperty("--y", Math.sin(a) * r + "px");
    c.appendChild(s); setTimeout(() => s.remove(), 750);
  }
}
let doneAt = -1e9;   /* لحظة اكتمال العدّ (performance.now): تُتجاهل اللمسة العرضية التالية */
$("counter").addEventListener("click", () => {
  if(counts[idx] > 0){
    counts[idx]--;
    pulse($("counter"));
    if(counts[idx] === 0){
      doneAt = performance.now();
      buzz(45); playCompletionTone(); burst();
      if(SET.auto){ const mi = idx, mm = mode; setTimeout(() => { if(screens.reader.classList.contains("on") && idx === mi && mode === mm && counts[idx] === 0) next(); }, 750); }
    } else buzz(12);
    drawCounter();
  } else if(performance.now() - doneAt > 700) next();
});

function next(){
  const total = DATA[mode].items.length;
  if(idx < total - 1){ idx++; buzz(8); render(1); } else finish();
}
function prev(){ if(idx > 0){ idx--; buzz(8); render(-1); } }
$("next").addEventListener("click", next);
$("prev").addEventListener("click", prev);
$("back").addEventListener("click", () => show("home"));
let restartT = 0;
$("restart").addEventListener("click", () => {
  const b = $("restart"), fresh = idx === 0 && counts.every((c, i) => c === DATA[mode].items[i].n);
  if(!fresh && !b.classList.contains("armed")){
    b.classList.add("armed"); toast("اضغط مرة أخرى لإعادة القسم من البداية");
    clearTimeout(restartT); restartT = setTimeout(() => b.classList.remove("armed"), 3000); return;
  }
  b.classList.remove("armed"); clearTimeout(restartT); clearProg(mode); start(mode, true);
});
$("share").addEventListener("click", () => openShare(DATA[mode].items[idx]));
$("copy").addEventListener("click", () => copyText(shareText(DATA[mode].items[idx])));

/* حجم الخط: زر + قرص بإصبعين */
const FS_STEPS = [.9, 1, 1.15, 1.3, 1.5];
function setFs(v, persist){
  SET.fs = Math.min(1.7, Math.max(.8, +v.toFixed(2))); applyFs();
  if(persist) saveSet();
}
$("fsbtn").addEventListener("click", () => {
  let i = FS_STEPS.findIndex(s => s > SET.fs + .01);
  setFs(FS_STEPS[i < 0 ? 0 : i], true);
  toast("حجم الخط " + AR(Math.round(SET.fs * 100)) + "٪");
});

/* السحب للتنقّل + القرص للتكبير */
(function(){
  const card = $("card");
  let sx = 0, sy = 0, multi = false, pd = 0, pfs = 1;
  const dist = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  card.addEventListener("touchstart", e => {
    if(e.touches.length === 2){ multi = true; pd = dist(e.touches); pfs = SET.fs; }
    else if(e.touches.length === 1 && !multi){ sx = e.touches[0].clientX; sy = e.touches[0].clientY; }
  }, {passive: true});
  card.addEventListener("touchmove", e => {
    if(e.touches.length === 2 && pd){ e.preventDefault(); setFs(pfs * dist(e.touches) / pd, false); }
  }, {passive: false});
  card.addEventListener("touchend", e => {
    if(multi){ if(e.touches.length === 0){ multi = false; pd = 0; saveSet(); } return; }
    const t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy;
    if(Math.abs(dx) > 70 && Math.abs(dy) < 60 && Math.abs(dx) > Math.abs(dy) * 1.6){ if(dx < 0) next(); else prev(); }
  }, {passive: true});
})();

/* ---------- الإنهاء ---------- */
function celebrate(){
  for(let i = 0; i < 22; i++){
    const s = document.createElement("i");
    s.className = "spark" + (i % 3 === 0 ? " st" : "");
    s.style.left = Math.random() * 100 + "vw";
    s.style.setProperty("--x", (Math.random() * 80 - 40) + "px");
    s.style.setProperty("--t", (2 + Math.random() * 1.8) + "s");
    s.style.setProperty("--d", (Math.random() * .9) + "s");
    s.style.width = s.style.height = (6 + Math.random() * 9) + "px";
    document.body.appendChild(s); setTimeout(() => s.remove(), 4200);
  }
}
const FIN = {
  morning:     ["تقبّل الله أذكار صباحكم", "أتممتَ أذكار الصباح، جعلها الله نورًا لك وحفظًا في يومك،<br>وبارك لك في وقتك وعملك ورزقك."],
  evening:     ["تقبّل الله أذكار مسائكم", "أتممتَ أذكار المساء، جعلها الله حفظًا لك في ليلتك،<br>وغفر لك وسترك وجعل خاتمة يومك خيرًا."],
  afterprayer: ["تقبّل الله صلاتكم", "أتممتَ أذكار ما بعد الصلاة، تقبّل الله منك وجعلها في ميزان حسناتك."],
  sleep:       ["نومًا هانئًا", "أتممتَ أذكار النوم، حفظك الله في ليلتك وجعل نومك راحةً وطمأنينة."],
  wake:        ["صباحٌ مبارك", "أتممتَ أذكار الاستيقاظ، بارك الله لك في يومك وجعله يوم خيرٍ وطاعة."]
};
function finish(){
  clearProg(mode); markDone(mode);
  if(hasApp() && (mode === "morning" || mode === "evening")){ try{ AthkarApp.markDone(mode, dkey()); }catch(e){} }
  const fin = FIN[mode] || ["تقبّل الله منك", "أتممتَ «" + DATA[mode].title + "»، جعله الله في ميزان حسناتك."];
  $("fh").textContent = fin[0];
  $("fsub").innerHTML = fin[1] + "<br>اللهم صلِّ وسلِّم على نبينا محمد.";
  const c = streakInfo().cur;
  $("fstxt").textContent = c <= 1 ? "بدأتَ سلسلتك اليوم، واصل غدًا" : "سلسلتك: " + AR(c) + (c <= 10 ? " أيام متتالية" : " يومًا متتاليًا");
  show("finish");
  buzz(60); celebrate(); checkBadges();
}
$("again").addEventListener("click", () => start(mode, true));
$("home2").addEventListener("click", () => show("home"));

document.addEventListener("keydown", e => {
  if(!screens.reader.classList.contains("on")) return;
  if(e.key === "ArrowLeft") next();
  else if(e.key === "ArrowRight") prev();
  else if(e.key === "Escape") show("home");
});

/* ---------- الإعدادات والتنبيهات ---------- */
const REM_DEF = {morning: {on: false, h: 6, m: 0}, evening: {on: false, h: 17, m: 30}};
function getRem(){
  try{ if(hasApp()) return JSON.parse(AthkarApp.getReminders()); }catch(e){}
  return Object.assign({}, REM_DEF, store.get("athkar_rem", {}));
}
function fillSettings(){
  const r = getRem();
  for(const id of ["morning", "evening"]){
    const x = r[id] || REM_DEF[id];
    $("on_" + id).checked = !!x.on;
    $("t_" + id).value = pad2(x.h) + ":" + pad2(x.m);
  }
  let note = "";
  if(!hasApp()) note = "التنبيهات تعمل داخل تطبيق أندرويد فقط.";
  else { try{ if(!AthkarApp.notifEnabled()) note = "الإشعارات معطّلة لهذا التطبيق في إعدادات الهاتف."; }catch(e){} }
  $("snote").textContent = note;
  let exact = true;
  if(hasApp()){ try{ exact = AthkarApp.exactAllowed(); }catch(e){} }
  $("sexact").textContent = hasApp() && !exact ? "التنبيه الدقيق غير مسموح، فقد يتأخر التنبيه بضع دقائق. اسمح به لضمان وصوله في وقته." : "";
  $("sexactbtn").style.display = hasApp() && !exact ? "" : "none";
  let crash = "";
  if(hasApp()){ try{ crash = AthkarApp.getLastCrash() || ""; }catch(e){} }
  $("crashp").style.display = crash ? "" : "none";
  $("crashtxt").value = crash;
  $("sstatus").textContent = "";
  $("on_hap").checked = !!SET.haptics; $("on_sound").checked = !!SET.sound;
  $("on_auto").checked = !!SET.auto; $("on_fadl").checked = !!SET.showFadl; $("on_ref").checked = !!SET.showRef; $("on_tk").checked = !!SET.tashkeel;
  document.querySelectorAll("#themechips button").forEach(b => b.classList.toggle("on", b.dataset.th === SET.theme));
}
$("on_hap").addEventListener("change",e=>{SET.haptics=e.target.checked;saveSet();});
$("on_sound").addEventListener("change",e=>{SET.sound=e.target.checked;saveSet();});
$("ssave").addEventListener("click", () => {
  const out = {};
  for(const id of ["morning", "evening"]){
    const parts = ($("t_" + id).value || "06:00").split(":").map(Number);
    out[id] = {on: $("on_" + id).checked, h: parts[0], m: parts[1]};
    if(hasApp()){ try{ AthkarApp.setReminder(id, out[id].on, out[id].h, out[id].m); }catch(e){} }
  }
  store.set("athkar_rem", out);
  $("sstatus").textContent = "تم الحفظ ✓";
  buzz(15);
});
$("stest").addEventListener("click", () => {
  if(!hasApp()){ $("sstatus").textContent = "التجربة تعمل داخل تطبيق أندرويد فقط."; return; }
  try{ AthkarApp.testNotification(); }catch(e){}
  setTimeout(() => {
    let ok = true; try{ ok = AthkarApp.notifEnabled(); }catch(e){}
    $("sstatus").textContent = ok ? "أُرسل تنبيه تجريبي، تحقق من شريط الإشعارات."
      : "الإشعارات معطّلة: فعّلها من إعدادات الهاتف ← التطبيقات ← مسلم ← الإشعارات.";
  }, 700);
});
$("sexactbtn").addEventListener("click", () => { try{ AthkarApp.openExactSettings(); }catch(e){} });
$("crash_copy").addEventListener("click", () => copyText($("crashtxt").value));
$("crash_clear").addEventListener("click", () => { try{ AthkarApp.clearCrash(); }catch(e){} fillSettings(); });
document.querySelectorAll("#themechips button").forEach(b => b.addEventListener("click", () => {
  SET.theme = b.dataset.th; saveSet(); applyTheme(); fillSettings();
}));
$("on_hap").addEventListener("change", e => { SET.haptics = e.target.checked; saveSet(); if(SET.haptics) buzz(25); });

/* ---------- المفضلة وأذكاري ---------- */
let FAV = store.get("athkar_fav_v1", []);
let CUSTOM = store.get("athkar_custom_v1", []);
const favKey = it => it.tag + "|" + it.t.slice(0, 50);
const isFav = it => FAV.some(f => favKey(f) === favKey(it));
function refreshDyn(){
  DATA.fav.items = FAV.slice();
  DATA.custom.items = CUSTOM.map(c => ({tag: "ذكر خاص", n: c.n, t: c.t, f: "", r: ""}));
  renderCats();
}
$("favbtn").addEventListener("click", () => {
  const it = DATA[mode].items[idx];
  if(isFav(it)){ FAV = FAV.filter(f => favKey(f) !== favKey(it)); toast("أُزيل من المفضلة"); }
  else { FAV.push({tag: it.tag, n: it.n, t: it.t, f: it.f || "", r: it.r || ""}); toast("أُضيف إلى مفضلتي ★"); }
  store.set("athkar_fav_v1", FAV); buzz(15);
  $("favbtn").classList.toggle("on", isFav(it));
});
function openCustom(){ show("custom"); renderCustom(); }
function renderCustom(){
  $("cu_list").innerHTML = CUSTOM.length ? CUSTOM.map((c, i) => `<div class="cuitem"><p>${c.t.replace(/[<>&]/g, ch => ({"<": "&lt;", ">": "&gt;", "&": "&amp;"}[ch]))}</p><b>×${AR(c.n)}</b><button data-del="${i}" aria-label="حذف">✕</button></div>`).join("")
    : '<div class="empty">لم تضف شيئًا بعد</div>';
  $("cu_list").querySelectorAll("[data-del]").forEach(b => b.addEventListener("click", () => {
    CUSTOM.splice(+b.dataset.del, 1); store.set("athkar_custom_v1", CUSTOM); renderCustom();
  }));
}
$("cu_add").addEventListener("click", () => {
  const t = $("cu_t").value.trim(), n = Math.max(1, Math.min(1000, parseInt($("cu_n").value) || 1));
  if(!t){ toast("اكتب الذكر أولًا"); return; }
  CUSTOM.push({t: t.slice(0, 1500), n}); store.set("athkar_custom_v1", CUSTOM);
  $("cu_t").value = ""; $("cu_n").value = 1; buzz(15); renderCustom(); toast("تمت الإضافة ✓");
});
$("cu_start").addEventListener("click", () => start("custom"));
$("cback").addEventListener("click", () => show("home"));

/* ---------- السبحة ---------- */
const TS_D = [
  ["سُبْحَانَ اللَّهِ", "سبحان الله"], ["الْحَمْدُ لِلَّهِ", "الحمد لله"], ["اللَّهُ أَكْبَرُ", "الله أكبر"],
  ["لَا إِلَهَ إِلَّا اللَّهُ", "لا إله إلا الله"], ["أَسْتَغْفِرُ اللَّهَ", "أستغفر الله"],
  ["اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ", "الصلاة على النبي"], ["لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ", "لا حول ولا قوة"]
];
const TS_T = [33, 100, 1000, 0];
let TS = Object.assign({d: 0, t: 33, cur: 0, all: 0, days: {}, rounds: {}}, store.get("athkar_tasbih_v1", {}));
const saveTs = () => store.set("athkar_tasbih_v1", TS);
function renderTasbih(){
  $("tsd").innerHTML = TS_D.map((d, i) => `<button data-d="${i}" class="${i === TS.d ? "on" : ""}">${d[1]}</button>`).join("");
  $("tst").innerHTML = TS_T.map(t => `<button data-t="${t}" class="${t === TS.t ? "on" : ""}">${t ? AR(t) : "∞"}</button>`).join("");
  $("tsd").querySelectorAll("button").forEach(b => b.addEventListener("click", () => { TS.d = +b.dataset.d; TS.cur = 0; saveTs(); renderTasbih(); buzz(8); }));
  $("tst").querySelectorAll("button").forEach(b => b.addEventListener("click", () => { TS.t = +b.dataset.t; TS.cur = 0; saveTs(); renderTasbih(); buzz(8); }));
  drawTasbih();
  const on = $("tsd").querySelector(".on");
  if(on && $("tsd").scrollWidth > $("tsd").clientWidth) $("tsd").scrollLeft += on.getBoundingClientRect().left + on.offsetWidth / 2 - ($("tsd").getBoundingClientRect().left + $("tsd").clientWidth / 2);
}
const BEADS = 33;   /* حبّات السبحة حول الدائرة: عرض بصري فقط للنسبة المنجزة */
(function buildBeads(){
  const g = $("tsbeads"), NS = "http://www.w3.org/2000/svg";
  for(let i = 0; i < BEADS; i++){
    const a = i / BEADS * Math.PI * 2, c = document.createElementNS(NS, "circle");
    c.setAttribute("cx", (50 + 46 * Math.cos(a)).toFixed(2)); c.setAttribute("cy", (50 + 46 * Math.sin(a)).toFixed(2));
    c.setAttribute("r", "2.6"); c.setAttribute("class", "bd"); g.appendChild(c);
  }
})();
function drawTasbih(){
  const k = dkey();
  const frac = TS.t ? Math.min(1, TS.cur / TS.t) : (TS.cur % 100) / 100, lit = Math.floor(frac * BEADS + 1e-9), bs = $("tsbeads").children;
  for(let i = 0; i < BEADS; i++){ bs[i].classList.toggle("on", i < lit); bs[i].classList.toggle("cur", i === lit - 1); }
  $("tsnum").textContent = AR(TS.cur);
  $("tsdh").textContent = TS_D[TS.d][0];
  $("tsring").style.strokeDashoffset = TS.t ? 289 - 289 * Math.min(1, TS.cur / TS.t) : 289 - 289 * ((TS.cur % 100) / 100);
  $("ts_today").textContent = AR(TS.days[k] || 0);
  $("ts_rounds").textContent = AR(TS.rounds[k] || 0);
  $("ts_all").textContent = AR(TS.all);
}
$("tsbtn").addEventListener("click", () => {
  const k = dkey();
  TS.cur++; TS.all++; TS.days[k] = (TS.days[k] || 0) + 1;
  pulse($("tsbtn"));
  if(TS.t && TS.cur >= TS.t){
    TS.rounds[k] = (TS.rounds[k] || 0) + 1; buzz(80);
    toast("أتممتَ " + AR(TS.t) + " ✓"); TS.cur = 0;
  } else buzz(10);
  saveTs(); drawTasbih(); checkBadges();
  const cb = $("tsbeads").querySelector(".cur");
  if(cb){ cb.classList.remove("pop"); void cb.getBoundingClientRect(); cb.classList.add("pop"); }
});
$("tsundo").addEventListener("click", () => {
  if(TS.cur > 0){ TS.cur--; TS.all--; const k = dkey(); TS.days[k] = Math.max(0, (TS.days[k] || 0) - 1); saveTs(); drawTasbih(); buzz(8); }
});
let resetT = 0;
function disarmReset(){ const b = $("tsreset"); b.classList.remove("armed"); b.textContent = "تصفير"; clearTimeout(resetT); }
$("tsreset").addEventListener("click", () => {
  if(TS.cur === 0) return;                       /* لا شيء يُفقد */
  if(!$("tsreset").classList.contains("armed")){
    const b = $("tsreset"); b.classList.add("armed"); b.textContent = "اضغط للتأكيد"; buzz(12);
    clearTimeout(resetT); resetT = setTimeout(disarmReset, 3000); return;
  }
  disarmReset(); TS.cur = 0; saveTs(); drawTasbih(); buzz(20);
});

/* ---------- الأسبوع والشارات ---------- */
function renderWeek(){
  const L = ["ح", "ن", "ث", "ر", "خ", "ج", "س"], vals = [], d = new Date();
  for(let i = 0; i < 7; i++){
    const k = dkey(d), h = hist[k] || {};
    vals.push({n: Object.keys(h).filter(x => h[x] > 0).length, l: L[d.getDay()], today: i === 0});
    d.setDate(d.getDate() - 1);
  }
  const mx = Math.max(5, ...vals.map(v => v.n));
  $("week").innerHTML = vals.map(v => `<div class="wc${v.today ? " today" : ""}"><div class="wb${v.n ? " on" : ""}" style="height:${Math.round(v.n / mx * 78) + 5}px"></div><div class="wl">${v.l}</div></div>`).join("");
}
function fullStats(){
  let total = 0, full = false;
  for(const k in hist){
    const h = hist[k];
    for(const m in h) total += h[m];
    if(ORDER.every(m => h[m] > 0)) full = true;
  }
  const sk = streakInfo();
  return {total, full, best: sk.best, tasbih: TS.all};
}
const BADGES = [
  {id: "s3",  t: "٣",   n: "٣ أيام متتالية",   ok: s => s.best >= 3},
  {id: "s7",  t: "٧",   n: "أسبوع كامل",       ok: s => s.best >= 7},
  {id: "s14", t: "١٤",  n: "أسبوعان",          ok: s => s.best >= 14},
  {id: "s30", t: "٣٠",  n: "شهر متواصل",       ok: s => s.best >= 30},
  {id: "s100", t: "١٠٠", n: "١٠٠ يوم",          ok: s => s.best >= 100},
  {id: "t10", t: "١٠",  n: "١٠ أقسام",         ok: s => s.total >= 10},
  {id: "t50", t: "٥٠",  n: "٥٠ قسمًا",         ok: s => s.total >= 50},
  {id: "t200", t: "٢٠٠", n: "٢٠٠ قسم",          ok: s => s.total >= 200},
  {id: "all", t: "★",   n: "يوم كامل",         ok: s => s.full},
  {id: "tb1", t: "١ك",  n: "ألف تسبيحة",       ok: s => s.tasbih >= 1000},
  {id: "tb10", t: "١٠ك", n: "١٠ آلاف تسبيحة",  ok: s => s.tasbih >= 10000},
  {id: "fav", t: "♥",   n: "جامع المفضلة",     ok: s => FAV.length >= 5}
];
function renderBadges(){
  const s = fullStats(), got = store.get("athkar_badges_v1", []);
  $("badges").innerHTML = BADGES.map(b => `<div class="badge${(got.includes(b.id) || b.ok(s)) ? "" : " lock"}"><i>${b.t}</i><b>${b.n}</b></div>`).join("");
}
function checkBadges(){
  const s = fullStats(), got = store.get("athkar_badges_v1", []);
  const fresh = BADGES.filter(b => b.ok(s) && !got.includes(b.id));
  if(fresh.length){
    store.set("athkar_badges_v1", got.concat(fresh.map(b => b.id)));
    setTimeout(() => { toast("شارة جديدة: " + fresh[0].n); buzz(40); }, 900);
  }
}

/* ---------- النسخة الاحتياطية ---------- */
const BK_KEYS = ["athkar_hist_v1", "athkar_set_v1", "athkar_fav_v1", "athkar_custom_v1", "athkar_tasbih_v1", "athkar_badges_v1", "athkar_rem"];
function backupText(){
  const data = {};
  for(const k of BK_KEYS){ try{ const v = localStorage.getItem(k); if(v !== null) data[k] = v; }catch(e){} }
  return JSON.stringify({app: "athkar", v: 1, data});
}
$("bk_share").addEventListener("click", () => doShare(backupText()));
$("bk_copy").addEventListener("click", () => copyText(backupText()));
$("bk_imp").addEventListener("click", () => {
  try{
    const o = JSON.parse($("bk_in").value.trim());
    if(o.app !== "athkar" || !o.data) throw 0;
    for(const k of BK_KEYS) if(typeof o.data[k] === "string"){ JSON.parse(o.data[k]); localStorage.setItem(k, o.data[k]); }
    toast("تم الاستيراد ✓"); setTimeout(() => location.reload(), 900);
  }catch(e){ toast("النسخة غير صالحة"); }
});
for(const [id, key] of [["on_auto", "auto"], ["on_fadl", "showFadl"], ["on_ref", "showRef"], ["on_tk", "tashkeel"]])
  $(id).addEventListener("change", e => { SET[key] = e.target.checked; saveSet(); });

/* ===================== الصلاة والقبلة ===================== */
const CITIES = [
  ["دمشق", 33.5138, 36.2765], ["حلب", 36.2021, 37.1343], ["حمص", 34.7324, 36.7137], ["حماة", 35.1318, 36.7578],
  ["اللاذقية", 35.5317, 35.7900], ["طرطوس", 34.8890, 35.8866], ["دير الزور", 35.3359, 40.1408], ["الرقة", 35.9528, 39.0079],
  ["الحسكة", 36.5024, 40.7477], ["القامشلي", 37.0522, 41.2314], ["درعا", 32.6189, 36.1021], ["السويداء", 32.7089, 36.5663],
  ["إدلب", 35.9306, 36.6339], ["بيروت", 33.8938, 35.5018], ["عمّان", 31.9454, 35.9284], ["القدس", 31.7683, 35.2137],
  ["غزة", 31.5017, 34.4668], ["بغداد", 33.3152, 44.3661], ["الرياض", 24.7136, 46.6753], ["مكة المكرمة", 21.3891, 39.8579],
  ["المدينة المنورة", 24.5247, 39.5692], ["جدة", 21.4858, 39.1925], ["الكويت", 29.3759, 47.9774], ["الدوحة", 25.2854, 51.5310],
  ["دبي", 25.2048, 55.2708], ["مسقط", 23.5880, 58.3829], ["صنعاء", 15.3694, 44.1910], ["القاهرة", 30.0444, 31.2357],
  ["الإسكندرية", 31.2001, 29.9187], ["الخرطوم", 15.5007, 32.5599], ["طرابلس (ليبيا)", 32.8872, 13.1913], ["تونس", 36.8065, 10.1815],
  ["الجزائر", 36.7538, 3.0588], ["الرباط", 34.0209, -6.8416], ["إسطنبول", 41.0082, 28.9784], ["أنقرة", 39.9334, 32.8597],
  ["لندن", 51.5074, -0.1278], ["باريس", 48.8566, 2.3522], ["برلين", 52.5200, 13.4050], ["نيويورك", 40.7128, -74.0060]
];
const METHODS = {
  mwl:     {n: "رابطة العالم الإسلامي", f: 18, i: 17},
  makkah:  {n: "أم القرى (مكة المكرمة)", f: 18.5, im: 90},
  egypt:   {n: "الهيئة المصرية العامة للمساحة", f: 19.5, i: 17.5},
  karachi: {n: "جامعة العلوم الإسلامية بكراتشي", f: 18, i: 18},
  isna:    {n: "أمريكا الشمالية (ISNA)", f: 15, i: 15}
};
const PRAY5 = ["fajr", "dhuhr", "asr", "maghrib", "isha"];
const PNAME = {fajr: "الفجر", sunrise: "الشروق", dhuhr: "الظهر", asr: "العصر", maghrib: "المغرب", isha: "العشاء"};
let PR = Object.assign({city: 0, lat: 33.5138, lng: 36.2765, method: "mwl", asr: 1, adhan: false, after: false}, store.get("athkar_pray_v1", {}));
const savePr = () => store.set("athkar_pray_v1", PR);

const rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI;
const dsin = d => Math.sin(rad(d)), dcos = d => Math.cos(rad(d)), dtan = d => Math.tan(rad(d));
const darcsin = x => deg(Math.asin(x)), darccos = x => deg(Math.acos(x)), darctan2 = (y, x) => deg(Math.atan2(y, x)), darccot = x => deg(Math.atan(1 / x));
const fixa = a => { a -= 360 * Math.floor(a / 360); return a < 0 ? a + 360 : a; };
const fixh = a => { a -= 24 * Math.floor(a / 24); return a < 0 ? a + 24 : a; };
function julian(y, m, d){
  if(m <= 2){ y -= 1; m += 12; }
  const A = Math.floor(y / 100), B = 2 - A + Math.floor(A / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + B - 1524.5;
}
function sunPos(jd){
  const D = jd - 2451545.0;
  const g = fixa(357.529 + 0.98560028 * D), q = fixa(280.459 + 0.98564736 * D);
  const L = fixa(q + 1.915 * dsin(g) + 0.020 * dsin(2 * g));
  const e = 23.439 - 0.00000036 * D;
  const RA = fixh(darctan2(dcos(e) * dsin(L), dcos(L)) / 15);
  return {decl: darcsin(dsin(e) * dsin(L)), eq: q / 15 - RA};
}
/** أوقات الصلاة بالساعات العشرية (بتوقيت الجهاز) ليوم معيّن */
function prayerTimes(date, lat, lng){
  const tz = -date.getTimezoneOffset() / 60;
  const jd = julian(date.getFullYear(), date.getMonth() + 1, date.getDate()) - lng / (15 * 24);
  const M = METHODS[PR.method] || METHODS.mwl;
  const mid = t => fixh(12 - sunPos(jd + t).eq);
  const at = (ang, t, ccw) => {
    const dc = sunPos(jd + t).decl;
    const n = (-dsin(ang) - dsin(dc) * dsin(lat)) / (dcos(dc) * dcos(lat));
    const v = darccos(n) / 15;
    return mid(t) + (ccw ? -v : v);
  };
  const asrT = (f, t) => { const dc = sunPos(jd + t).decl; return at(-darccot(f + dtan(Math.abs(lat - dc))), t, false); };
  let t = {fajr: 5 / 24, sunrise: 6 / 24, dhuhr: 12 / 24, asr: 13 / 24, sunset: 18 / 24, isha: 18 / 24}, r;
  for(let i = 0; i < 2; i++){
    r = {fajr: at(M.f, t.fajr, true), sunrise: at(0.833, t.sunrise, true), dhuhr: mid(t.dhuhr),
         asr: asrT(PR.asr, t.asr), maghrib: at(0.833, t.sunset, false), isha: M.im ? 0 : at(M.i, t.isha, false)};
    t = {fajr: r.fajr / 24, sunrise: r.sunrise / 24, dhuhr: r.dhuhr / 24, asr: r.asr / 24, sunset: r.maghrib / 24, isha: (M.im ? r.maghrib : r.isha) / 24};
  }
  const adj = tz - lng / 15;
  for(const k in r) r[k] += adj;
  if(M.im) r.isha = r.maghrib + M.im / 60;
  return r;
}
function hoursToDate(day, h){
  if(!isFinite(h)) return null;
  const b = new Date(day.getFullYear(), day.getMonth(), day.getDate());
  return new Date(b.getTime() + Math.round(h * 3600000));
}
const fmtTime = d => {
  if(!d) return "—";
  const h = d.getHours(), m = d.getMinutes();
  return AR(pad2(h % 12 || 12) + ":" + pad2(m)) + " " + (h >= 12 ? "م" : "ص");
};
function dayTimes(day){
  const r = prayerTimes(day, PR.lat, PR.lng), o = {};
  for(const k of ["fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha"]) o[k] = hoursToDate(day, r[k]);
  return o;
}
function nextPrayer(){
  const now = new Date();
  for(let d = 0; d < 2; d++){
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + d), tm = dayTimes(day);
    for(const p of PRAY5) if(tm[p] && tm[p] > now) return {p, at: tm[p]};
  }
  return null;
}
function remText(ms){
  const m = Math.max(0, Math.round(ms / 60000)), h = Math.floor(m / 60), mm = m % 60;
  if(h === 0) return "بعد " + AR(mm) + " د";
  return "بعد " + AR(h) + " س" + (mm ? " و" + AR(mm) + " د" : "");
}
function updateNextPrayer(){
  const n = nextPrayer();
  if(!n){ $("np_n").textContent = "—"; $("np_t").textContent = ""; $("np_r").textContent = ""; return; }
  $("np_n").textContent = PNAME[n.p];
  $("np_t").textContent = fmtTime(n.at);
  $("np_r").textContent = remText(n.at - new Date());
}
$("nextp").addEventListener("click", () => { buzz(8); show("prayer"); });

function cityName(){ return PR.city >= 0 && CITIES[PR.city] ? CITIES[PR.city][0] : "موقعي الحالي"; }
function updatePrayerClock(){
  const now=new Date(),hour=now.getHours()%12,minute=now.getMinutes(),second=now.getSeconds();
  $("clockHour").setAttribute("transform","rotate("+((hour+minute/60)*30)+" 100 100)");
  $("clockMinute").setAttribute("transform","rotate("+((minute+second/60)*6)+" 100 100)");
  $("clockSecond").setAttribute("transform","rotate("+(second*6)+" 100 100)");
  $("clockDigital").textContent=AR(pad2(now.getHours())+":"+pad2(minute));
  if(screens.prayer.classList.contains("on")){
    const next=nextPrayer();
    if(next) $("pn_rem").textContent=remText(next.at-now)+" · "+cityName();
  }
}
function renderPrayer(){
  // الخيارات
  $("p_city").innerHTML = (PR.city < 0 ? '<option value="-1">موقعي الحالي</option>' : "") + CITIES.map((c, i) => `<option value="${i}">${c[0]}</option>`).join("");
  $("p_city").value = String(PR.city);
  $("p_method").innerHTML = Object.keys(METHODS).map(k => `<option value="${k}">${METHODS[k].n}</option>`).join("");
  $("p_method").value = PR.method; $("p_asr").value = String(PR.asr);
  $("p_adhan").checked = !!PR.adhan; $("p_after").checked = !!PR.after;
  if(hasApp()){try{AthkarApp.setAdhanEnabled(!!PR.adhan);}catch(e){}}
  $("p_nnote").textContent = hasApp() ? "يمكنك تجربة الصوت وإيقافه من الأزرار هنا. يعمل الأذان عند دخول الوقت ما دام الخيار مفعّلاً." : "تجربة الأذان والتنبيهات الصوتية متاحة داخل تطبيق أندرويد فقط.";
  // الأوقات
  updatePrayerClock();
  const now = new Date(), tm = dayTimes(now), n = nextPrayer();
  $("plist").innerHTML = ["fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha"].map(k => {
    const past = tm[k] && tm[k] < now, isNext = n && n.p === k && n.at.toDateString() === now.toDateString();
    return `<div class="pr${k === "sunrise" ? " sun" : ""}${isNext ? " next" : ""}${past && !isNext ? " past" : ""}"><span>${PNAME[k]}</span><b>${fmtTime(tm[k])}</b></div>`;
  }).join("");
  if(n){
    $("pn_name").textContent = PNAME[n.p]; $("pn_time").textContent = fmtTime(n.at); $("pn_rem").textContent = remText(n.at - now) + " · " + cityName();
  }
  $("q_deg").textContent = "";
  drawCompass();
}
$("p_city").addEventListener("change", e => {
  const i = +e.target.value; if(i < 0) return;
  PR.city = i; PR.lat = CITIES[i][1]; PR.lng = CITIES[i][2]; savePr(); renderPrayer(); syncPrayerAlarms(); updateNextPrayer(); startCompass();
});
$("p_method").addEventListener("change", e => { PR.method = e.target.value; savePr(); renderPrayer(); syncPrayerAlarms(); updateNextPrayer(); });
$("p_asr").addEventListener("change", e => { PR.asr = +e.target.value; savePr(); renderPrayer(); syncPrayerAlarms(); updateNextPrayer(); });
for(const [id, key] of [["p_adhan", "adhan"], ["p_after", "after"]]){
  $(id).addEventListener("change", e => {
    PR[key] = e.target.checked; savePr();
    if(key === "adhan" && hasApp()){try{AthkarApp.setAdhanEnabled(PR.adhan);}catch(err){}}
    if(PR[key] && hasApp()){ try{ AthkarApp.askNotifPermission(); }catch(err){} }
    syncPrayerAlarms();
  });
}
$("adhanTest").addEventListener("click",()=>{if(!hasApp()||typeof AthkarApp.playAdhanTest!=="function"){$("p_nnote").textContent="تجربة الأذان متاحة داخل تطبيق أندرويد فقط.";return;}try{AthkarApp.playAdhanTest();$("p_nnote").textContent="بدأ تشغيل الأذان التجريبي. أوقفه من الزر المجاور.";}catch(e){$("p_nnote").textContent="تعذّر تشغيل الأذان التجريبي.";}});
$("adhanStop").addEventListener("click",()=>{if(hasApp()&&typeof AthkarApp.stopAdhan==="function"){try{AthkarApp.stopAdhan();$("p_nnote").textContent="تم إيقاف صوت الأذان الحالي.";}catch(e){}}});
$("p_loc").addEventListener("click", () => {
  if(!hasApp() || typeof AthkarApp.requestLocation !== "function"){ $("p_locnote").textContent = "تحديد الموقع يعمل داخل تطبيق أندرويد فقط، اختر مدينتك من القائمة."; return; }
  $("p_locnote").textContent = "جارٍ تحديد موقعك…";
  try{ AthkarApp.requestLocation(); }catch(e){ $("p_locnote").textContent = "تعذّر تحديد الموقع."; }
});
window.onLocation = function(lat, lng){
  if(lat === null || lat === undefined){ $("p_locnote").textContent = "تعذّر تحديد الموقع. فعّل الموقع في الهاتف أو اختر مدينتك."; return; }
  PR.city = -1; PR.lat = +lat; PR.lng = +lng; savePr();
  renderPrayer(); $("p_locnote").textContent = "تم تحديد موقعك ✓"; syncPrayerAlarms(); updateNextPrayer(); startCompass();
};

/* تنبيهات الصلاة: نُمرّر أحداث الأيام السبعة القادمة إلى أندرويد */
function syncPrayerAlarms(){
  if(!hasApp() || typeof AthkarApp.setPrayerAlarms !== "function") return;
  const ev = [], now = Date.now();
  if(PR.adhan || PR.after){
    for(let d = 0; d < 7; d++){
      const day = new Date(); day.setDate(day.getDate() + d);
      const tm = dayTimes(day);
      for(const p of PRAY5){
        if(!tm[p]) continue;
        const t = tm[p].getTime();
        if(PR.adhan && t > now) ev.push({t, k: "adhan", p});
        if(PR.after && t + 20 * 60000 > now) ev.push({t: t + 20 * 60000, k: "after", p});
      }
    }
  }
  try{ AthkarApp.setPrayerAlarms(JSON.stringify(ev)); }catch(e){}
}

/* القبلة */
function qiblaBearing(lat, lng){
  const KL = 21.4225, KG = 39.8262, dl = rad(KG - lng);
  const y = Math.sin(dl), x = Math.cos(rad(lat)) * Math.tan(rad(KL)) - Math.sin(rad(lat)) * Math.cos(dl);
  return (deg(Math.atan2(y, x)) + 360) % 360;
}
function kaabaKm(lat, lng){
  const R = 6371, dLat = rad(21.4225 - lat), dLn = rad(39.8262 - lng);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat)) * Math.cos(rad(21.4225)) * Math.sin(dLn / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(a)));
}
let heading = null, qHit = false;
(function(){
  let t = "";
  for(let a = 0; a < 360; a += 15){
    const l = a % 90 === 0 ? 0 : a % 30 === 0 ? 6 : 3;
    if(l) t += `<line x1="100" y1="${22 + 0}" x2="100" y2="${22 + l}" transform="rotate(${a} 100 100)"/>`;
  }
  $("qticks").innerHTML = t;
})();
function startCompass(){
  if(!hasApp() || typeof AthkarApp.hasCompass !== "function") return;
  try{ if(AthkarApp.hasCompass()){ AthkarApp.startCompass(PR.lat, PR.lng); compassOn = true; } }catch(e){}
}
function stopCompass(){
  if(!compassOn) return;
  try{ AthkarApp.stopCompass(); }catch(e){}
  compassOn = false; heading = null;
}
window.onHeading = function(h){ heading = h; drawCompass(); };
function drawCompass(){
  const q = qiblaBearing(PR.lat, PR.lng);
  $("qk").setAttribute("transform", `rotate(${q.toFixed(1)} 100 100)`);
  const km = kaabaKm(PR.lat, PR.lng);
  if(heading === null){
    $("qdial").style.transform = "rotate(0deg)";
    $("q_deg").textContent = "القبلة " + AR(Math.round(q)) + "° من الشمال";
    $("q_note").textContent = (hasApp() ? "ضع الهاتف أفقيًا ليعمل مؤشر الاتجاه. " : "") + "المسافة إلى الكعبة نحو " + AR(km) + " كم.";
    $("qring").classList.remove("hit"); qHit = false;
    return;
  }
  $("qdial").style.transform = `rotate(${-heading}deg)`;
  let diff = ((q - heading + 540) % 360) - 180;
  const hit = Math.abs(diff) < 4;
  $("qring").classList.toggle("hit", hit);
  if(hit && !qHit) buzz(30);
  qHit = hit;
  $("q_deg").textContent = hit ? "أنت متجه نحو القبلة ✓" : "القبلة " + AR(Math.round(q)) + "° · انحرف " + AR(Math.abs(Math.round(diff))) + "° " + (diff > 0 ? "يمينًا" : "يسارًا");
  $("q_note").textContent = "ابتعد عن المعادن والمغناطيس، وحرّك الهاتف على شكل ٨ لمعايرته. المسافة نحو " + AR(km) + " كم.";
}

/* ===================== الأدعية (نصوصها مولّدة من بيانات القرآن والصحيحين) ===================== */
let duaCat = "";
function duaRef(d){
  if(d.k === "q") return d.sn + " · " + (d.a === d.b ? "الآية " + AR(d.a) : "الآيات " + AR(d.a) + "–" + AR(d.b));
  return (d.k === "b" ? "صحيح البخاري" : "صحيح مسلم") + " · الحديث " + AR(d.n);
}
function duaItem(d){ return {tag: d.t, t: d.x, r: duaRef(d)}; }
function renderDuas(){
  const cats = [...new Set(DUAS.map(d => d.c))];
  $("duaChips").innerHTML = ["", ...cats].map(c => '<button type="button" class="dchip' + (c === duaCat ? " on" : "") + '" data-c="' + c + '" role="tab" aria-selected="' + (c === duaCat) + '">' + (c || "الكل") + "</button>").join("");
  const list = DUAS.map((d, i) => [d, i]).filter(([d]) => !duaCat || d.c === duaCat);
  let last = "";
  $("duaList").innerHTML = list.map(([d, i]) => {
    const head = (!duaCat && d.c !== last) ? '<h3 class="dua-cat">' + d.c + "</h3>" : ""; last = d.c;
    return head + '<article class="dua-card"><header><b>' + d.t + '</b></header><p class="dua-text">' + d.x + '</p><footer><span class="dua-ref">' + duaRef(d) + '</span><span class="dua-acts"><button type="button" class="dua-btn" data-share="' + i + '" aria-label="مشاركة ' + d.t + '"><svg class="ic"><use href="#i-share"/></svg><span>مشاركة</span></button><button type="button" class="dua-btn" data-copy="' + i + '" aria-label="نسخ ' + d.t + '"><svg class="ic"><use href="#i-copy"/></svg><span>نسخ</span></button></span></footer></article>';
  }).join("");
}
$("duaChips").addEventListener("click", e => { const b = e.target.closest(".dchip"); if(!b) return; duaCat = b.dataset.c; renderDuas(); buzz(6); $("duas").scrollIntoView({block:"start"}); });
$("duaList").addEventListener("click", e => {
  const sh = e.target.closest("[data-share]"), cp = e.target.closest("[data-copy]");
  if(sh) openShare(duaItem(DUAS[+sh.dataset.share]));
  else if(cp){ const it = duaItem(DUAS[+cp.dataset.copy]); copyText(shareText(it)); }
});

/* ===================== المشاركة كنص أو صورة ===================== */
let shareItem = null;
function openShare(it){
  shareItem = it; $("sheet").classList.add("on"); $("sheet").setAttribute("aria-hidden", "false"); buzz(8);
}
function closeShare(){ $("sheet").classList.remove("on"); $("sheet").setAttribute("aria-hidden", "true"); }
$("sheet").addEventListener("click", e => { if(e.target === $("sheet")) closeShare(); });
$("sh_x").addEventListener("click", closeShare);
$("sh_text").addEventListener("click", () => { closeShare(); doShare(shareText(shareItem)); });
$("sh_copy").addEventListener("click", () => { closeShare(); copyText(shareText(shareItem)); });
$("sh_img").addEventListener("click", async () => {
  const it = shareItem; closeShare(); toast("جارٍ تجهيز الصورة…");
  try{
    const url = await makeImage(it);
    if(hasApp() && typeof AthkarApp.canShareImage === "function" && AthkarApp.canShareImage()){
      AthkarApp.shareImage(url.split(",")[1]);
    } else {
      const a = document.createElement("a"); a.href = url; a.download = "athkar.png"; document.body.appendChild(a); a.click(); a.remove();
      if(hasApp()) doShare(shareText(it));
    }
  }catch(e){ toast("تعذّر إنشاء الصورة"); }
});
function partsText(el, fb){
  const kids = Array.from(el.children).map(k => k.textContent.replace(/\s+/g, " ").trim()).filter(Boolean);
  return (kids.length ? kids.join(" · ") : el.textContent.replace(/\s+/g, " ").trim()) || fb;
}
function wrapText(g, text, maxW){
  const words = text.split(/\s+/), lines = []; let cur = "";
  for(const w of words){
    const test = cur ? cur + " " + w : w;
    if(g.measureText(test).width > maxW && cur){ lines.push(cur); cur = w; } else cur = test;
  }
  if(cur) lines.push(cur);
  return lines;
}
function starPath(g, cx, cy, R, r, n){
  g.beginPath();
  for(let i = 0; i < n * 2; i++){
    const ang = Math.PI * i / n - Math.PI / 2, rad = i % 2 ? r : R;
    const x = cx + Math.cos(ang) * rad, y = cy + Math.sin(ang) * rad;
    i ? g.lineTo(x, y) : g.moveTo(x, y);
  }
  g.closePath();
}
function ornamentRule(g, cx, y, half){
  g.save(); g.strokeStyle = "#d8b46a"; g.fillStyle = "#d8b46a"; g.lineWidth = 2;
  g.globalAlpha = .75;
  g.beginPath(); g.moveTo(cx - half, y); g.lineTo(cx - 28, y); g.moveTo(cx + 28, y); g.lineTo(cx + half, y); g.stroke();
  g.globalAlpha = 1; starPath(g, cx, y, 15, 7, 8); g.fill();
  g.beginPath(); g.arc(cx - 44, y, 3.2, 0, 7); g.arc(cx + 44, y, 3.2, 0, 7); g.fill();
  g.restore();
}
async function makeImage(it){
  const W = 1080, MINH = 1350, fam = "Qomra, Brackets, serif";
  try{ await document.fonts.load("70px Qomra"); await document.fonts.load("40px Brackets"); await document.fonts.ready; }catch(e){}
  const text = String(it.t || "").replace(/\s+/g, " ").trim();
  const ref = String(it.r || "").replace(/\s+/g, " ").trim();
  const tag = String(it.tag || "").replace(/\s+/g, " ").trim();
  // القياس أولاً: حجم الخط يتدرج حسب الطول، والارتفاع يتمدد ليتسع النص كله
  const m = document.createElement("canvas").getContext("2d"); m.direction = "rtl";
  const maxW = 820, len = text.length;
  const size = len <= 160 ? 68 : len <= 320 ? 58 : len <= 700 ? 50 : 44;
  m.font = `${size}px ${fam}`;
  const lines = wrapText(m, text, maxW), lh = Math.round(size * 1.85);
  m.font = `34px ${fam}`;
  const refLines = ref ? wrapText(m, ref, 800) : [];
  const TOP = 420, textH = lines.length * lh;
  const refH = refLines.length * 52;
  const need = TOP + textH + 110 + refH + 230, H = Math.max(MINH, need), pad = Math.floor((H - need) / 2) - 20;
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d");
  // الخلفية
  const bg = g.createLinearGradient(0, 0, W * .6, H); bg.addColorStop(0, "#176a52"); bg.addColorStop(1, "#06180f");
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  const glow = g.createRadialGradient(W / 2, 260, 20, W / 2, 260, 720); glow.addColorStop(0, "rgba(244,226,176,.22)"); glow.addColorStop(1, "rgba(244,226,176,0)");
  g.fillStyle = glow; g.fillRect(0, 0, W, Math.min(H, 1400));
  // زخرفة النجوم الثمانية كنسيج خفيف
  g.save(); g.strokeStyle = "rgba(216,180,106,.10)"; g.lineWidth = 1.4;
  for(let y = 90; y < H; y += 150) for(let x = (Math.round(y / 150) % 2 ? 75 : 0); x < W + 75; x += 150){ starPath(g, x, y, 46, 26, 8); g.stroke(); }
  g.restore();
  // حجب النسيج خلف النص ليبقى مقروءاً
  // الإطار المزدوج وزخارف الزوايا
  g.strokeStyle = "#d8b46a"; g.lineWidth = 4; g.strokeRect(44, 44, W - 88, H - 88);
  g.lineWidth = 1.5; g.globalAlpha = .6; g.strokeRect(62, 62, W - 124, H - 124); g.globalAlpha = 1;
  g.fillStyle = "#d8b46a";
  for(const [x, y] of [[44, 44], [W - 44, 44], [44, H - 44], [W - 44, H - 44]]){ starPath(g, x, y, 26, 12, 8); g.fill(); }
  for(const x of [W / 2]){ starPath(g, x, 44, 16, 7, 8); g.fill(); starPath(g, x, H - 44, 16, 7, 8); g.fill(); }
  // القوس (المحراب) أعلى الصورة
  g.save(); g.strokeStyle = "#d8b46a"; g.lineWidth = 3; g.globalAlpha = .85;
  g.beginPath(); g.moveTo(W / 2 - 90, 132); g.bezierCurveTo(W / 2 - 90, 96, W / 2 - 30, 90, W / 2, 66);
  g.bezierCurveTo(W / 2 + 30, 90, W / 2 + 90, 96, W / 2 + 90, 132); g.stroke(); g.restore();
  g.direction = "rtl"; g.textAlign = "center"; g.textBaseline = "alphabetic";
  g.fillStyle = "#f4e2b0"; g.font = `44px ${fam}`; g.fillText("بسم الله الرحمن الرحيم", W / 2, 195);
  // الوسم
  g.font = `38px ${fam}`;
  const tw = Math.min(W - 200, g.measureText(tag).width + 80), tx = (W - tw) / 2;
  const pg = g.createLinearGradient(0, 245, 0, 309); pg.addColorStop(0, "#f7e7b5"); pg.addColorStop(1, "#d8b46a");
  g.fillStyle = pg; g.beginPath(); g.roundRect ? g.roundRect(tx, 245, tw, 64, 32) : g.rect(tx, 245, tw, 64); g.fill();
  g.fillStyle = "#2a1d00"; g.fillText(tag, W / 2, 290, W - 240);
  ornamentRule(g, W / 2, 358, 260);
  // النص
  g.font = `${size}px ${fam}`; g.fillStyle = "#fbf1d2";
  let y = TOP + pad + lh * .72;
  for(const ln of lines){ g.fillText(ln, W / 2, y); y += lh; }
  // المرجع
  const refTop = TOP + pad + textH + 40;
  ornamentRule(g, W / 2, refTop, 200);
  g.font = `34px ${fam}`; g.fillStyle = "#c9d6c6";
  let ry = refTop + 68;
  for(const ln of refLines){ g.fillText(ln, W / 2, ry); ry += 52; }
  // التذييل
  g.fillStyle = "#d8b46a"; g.font = `46px ${fam}`; g.fillText("مسلم", W / 2, H - 120);
  return c.toDataURL("image/png");
}

/* ===================== فتح قسم من خارج الصفحة (إشعار أو اختصار) ===================== */
window.openFromApp = function(m){
  if(m === "tasbih" || m === "prayer" || m === "stats"){ show(m); return; }
  if(DATA[m] && m !== "fav" && m !== "custom") start(m);
};

/* ---------- البدء ---------- */
document.body.classList.add("has-tabs");
document.body.dataset.mode = timeMode();
refreshDyn();
refreshHome();
if(hasApp()){try{AthkarApp.setAdhanEnabled(!!PR.adhan);}catch(e){}}
syncPrayerAlarms();
setInterval(() => { if(screens.home.classList.contains("on")){ updateSky(); updateNextPrayer(); } if(screens.prayer.classList.contains("on")) updatePrayerClock(); if(screens.timedhikr.classList.contains("on"))renderTimeDhikr(); }, 1000);
document.addEventListener("visibilitychange", () => { if(!document.hidden && screens.home.classList.contains("on")) refreshHome(); });
setTimeout(() => {
  const sp = $("splash"); sp.classList.add("out");
  setTimeout(() => sp.remove(), 900);
}, 2100);

/* ---------- القرآن والسنة: تحميل النص الكامل من مصدر خارجي موثق ---------- */
let qData=null,hData=null,qLoadPromise=null,hLoadPromise={},qPage=1,qSurah=1,selectedHadithSource="bukhari",selectedHadithSection="1",hadithPage=0;
const QURAN_ASSET="data/quran-uthmani.json";
const BUKHARI_PARTS=Array.from({length:7},(_,i)=>"data/bukhari-"+String(i+1).padStart(2,"0")+".json");
const MUSLIM_PARTS=Array.from({length:7},(_,i)=>"data/muslim-"+String(i+1).padStart(2,"0")+".json");
const HADITH_PAGE_SIZE=12;
let qPageMap=null,qSearchIndex=null,hSearchIndexes={bukhari:null,muslim:null},hSectionsByBook={bukhari:null,muslim:null},qSearchTimer=null,hSearchTimer=null,qSearchSeq=0,hSearchSeq=0;
const qcf4PageCache=new Map(),qcf4FontLoads=new Map();
let qIndexBuilding=null,hIndexBuilding={};
function qNorm(s){return String(s||"").normalize("NFD").replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g,"").replace(/[أإآٱ]/g,"ا").replace(/ى/g,"ي").replace(/ة/g,"ه").replace(/ؤ/g,"و").replace(/ئ/g,"ي").toLowerCase();}
function qEsc(s){return String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));}
function readBundledJson(path){
  if(hasApp()&&typeof AthkarApp.readBundledAssetChunk==="function"){
    const chunks=[];let offset=0;const chunkSize=192*1024;
    for(let guard=0;guard<128;guard++){const encoded=AthkarApp.readBundledAssetChunk(path,offset,chunkSize);if(!encoded)break;const binary=atob(encoded),bytes=new Uint8Array(binary.length);for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);chunks.push(bytes);offset+=bytes.length;if(bytes.length<chunkSize)break;}
    if(!offset)throw new Error("Missing packaged asset: "+path);const all=new Uint8Array(offset);let pos=0;for(const chunk of chunks){all.set(chunk,pos);pos+=chunk.length;}return Promise.resolve(JSON.parse(new TextDecoder("utf-8").decode(all)));
  }
  if(hasApp()&&typeof AthkarApp.readBundledAsset==="function"){const raw=AthkarApp.readBundledAsset(path);if(!raw)return Promise.reject(new Error("Missing packaged asset: "+path));return Promise.resolve(JSON.parse(raw));}
  return fetch(path).then(r=>{if(!r.ok)throw new Error("Missing local data file: "+path);return r.json();});
}
async function loadQuran(){
  if(qData)return qData;if(qLoadPromise)return qLoadPromise;
  qLoadPromise=readBundledJson(QURAN_ASSET).then(j=>{if(!j||j.code!==200||!j.data||!Array.isArray(j.data.surahs)||j.data.surahs.length!==114)throw new Error("Invalid Quran data");qData=j.data;qPageMap=new Map();for(const s of qData.surahs)for(const a of s.ayahs){if(!qPageMap.has(a.page))qPageMap.set(a.page,[]);qPageMap.get(a.page).push({surah:s,ayah:a});}renderSurahGrid();return qData;}).finally(()=>{qLoadPromise=null;});
  return qLoadPromise;
}
async function loadHadithBook(book){
  if(!hData)hData={bukhari:null,muslim:null};if(hData[book])return hData[book];if(hLoadPromise[book])return hLoadPromise[book];
  const files=book==="muslim"?MUSLIM_PARTS:BUKHARI_PARTS;
  hLoadPromise[book]=Promise.all([readBundledJson("data/"+book+"-meta.json"),...files.map(readBundledJson)]).then(([metadata,...parts])=>{const hadiths=parts.flat(),grouped=new Map();for(const h of hadiths){const key=String((h.reference||{}).book??"");if(!grouped.has(key))grouped.set(key,[]);if(String(h.text||h.arabic||h.hadith||"").trim())grouped.get(key).push(h);}hData[book]={metadata,hadiths};hSectionsByBook[book]=grouped;return hData[book];}).finally(()=>{hLoadPromise[book]=null;});
  return hLoadPromise[book];
}
async function loadHadith(){await Promise.all([loadHadithBook("bukhari"),loadHadithBook("muslim")]);return hData;}
async function initQuran(){try{await loadQuran();$("quran").dataset.ready="1";$("quranStatus").textContent="مصحف المدينة النبوية QCF4 برواية حفص، مع بيانات الصفحات والخطوط المضمّنة. القرآن والصحيحان متاحون دون إنترنت.";}catch(e){console.error("Quran library load failed",e);$("quranStatus").textContent="تعذر تحميل بيانات المكتبة المحلية.";}}

const QURAN_BASMALA="بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ";
function quranBasmalaHtml(n,a){return n!==1&&n!==9&&a.numberInSurah===1?'<span class="mushaf-basmala">'+QURAN_BASMALA+'</span>':"";}
function quranDisplayText(n,a){let t=String(a.text||"");const b=t.startsWith(QURAN_BASMALA)?QURAN_BASMALA:"بِّسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ";if(n!==1&&n!==9&&a.numberInSurah===1&&t.startsWith(b))t=t.slice(b.length).trimStart();return t;}
function setQuranView(id){document.querySelectorAll("#quran .qlibrary-view").forEach(v=>v.hidden=v.id!==id);$("quran").scrollTop=0;}
function renderSurahGrid(filter=""){
  if(!qData)return;const term=qNorm(filter);
  const items=qData.surahs.filter(s=>!term||qNorm(s.name).includes(term)||qNorm(s.englishName||"").includes(term));
  $("surahGrid").innerHTML=items.map(s=>'<button class="surah-card" type="button" data-surah="'+s.number+'"><span class="surah-medallion"><svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 3 39 12 51 9 52 22 61 32 52 42 51 55 39 52 32 61 25 52 13 55 12 42 3 32 12 22 13 9 25 12Z"/><path d="M32 10 38 18 47 16 47 25 54 32 47 39 47 48 38 46 32 54 26 46 17 48 17 39 10 32 17 25 17 16 26 18Z"/></svg><b>'+AR(s.number)+'</b></span><span class="surah-card-name">'+qEsc(s.name)+'</span><small>'+AR(s.numberOfAyahs)+' آية</small></button>').join("");
  $("surahGrid").querySelectorAll("[data-surah]").forEach(b=>b.addEventListener("click",()=>openSurah(+b.dataset.surah)));
}
let qHighlightVerse=null;
function openSurah(number){const s=qData.surahs.find(x=>x.number===number);if(!s)return;qHighlightVerse=null;qSurah=number;qPage=s.ayahs[0].page;setQuranView("quranReaderView");$("mushafTitle").textContent=s.name;$("mushafSearch").value="";renderMushafPage(qPage,"next");}
async function loadQcf4Page(page){
  if(qcf4PageCache.has(page))return qcf4PageCache.get(page);
  const padded=String(page).padStart(3,"0");
  const data=await readBundledJson("qcf4/pages/"+padded+".json");
  if(!data||data.page!==page||!Array.isArray(data.lines)||!data.lines.length)throw new Error("Invalid QCF4 page "+page);
  qcf4PageCache.set(page,data);return data;
}
function loadQcf4Font(name){
  if(!/^QCF4_(?:Hafs_\d{2}|QBSML)$/.test(name))return Promise.reject(new Error("Unknown QCF4 font: "+name));
  if(qcf4FontLoads.has(name))return qcf4FontLoads.get(name);
  const file=name==="QCF4_QBSML"?"QCF4_QBSML.woff2":name+"_W.woff2";
  const promise=new FontFace(name,'url("qcf4/fonts-woff2/'+file+'")').load().then(face=>{document.fonts.add(face);return face;}).catch(error=>{qcf4FontLoads.delete(name);throw error;});
  qcf4FontLoads.set(name,promise);return promise;
}
async function renderMushafPage(page,direction="next"){
  if(!qData)return;
  qPage=Math.max(1,Math.min(604,page));const requestedPage=qPage;clearVerseSel();
  $("quranResults").innerHTML='<div class="qcf4-loading" role="status">جارٍ تجهيز صفحة المصحف…</div>';
  try{
    const data=await loadQcf4Page(requestedPage);if(requestedPage!==qPage)return;
    const fonts=new Set(["QCF4_QBSML",data.font]);
    for(const line of data.lines)for(const word of line.words||[])if(word.font)fonts.add(word.font);
    await Promise.all([...fonts].map(loadQcf4Font));if(requestedPage!==qPage)return;
    const highlightedWords=new Set();let verseWords=[];
    if(qHighlightVerse&&qHighlightVerse.page===requestedPage){for(const line of data.lines)for(const word of line.words||[]){verseWords.push(word);if(word.type==="end"&&word.verse_key){if(String(word.verse_key)===qHighlightVerse.key)verseWords.forEach(w=>highlightedWords.add(w));verseWords=[];}}}
    const vkOf=new Map();{let buf=[];for(const line of data.lines)for(const word of line.words||[]){if(word.type==="end"&&word.verse_key){buf.push(word);buf.forEach(w=>vkOf.set(w,String(word.verse_key)));buf=[];}else if(word.type==="word"||word.type==="end")buf.push(word);}}
    const lines=data.lines.map(line=>'<div class="qcf4-line" data-line="'+AR(line.line)+'">'+(line.words||[]).map(word=>{
      const font=/^QCF4_(?:Hafs_\d{2}|QBSML)$/.test(word.font||"")?word.font:data.font;
      const label=word.type==="end"?(word.verse_key?"نهاية الآية "+word.verse_key:"علامة نهاية آية"):String(word.text||"");
      const mark=highlightedWords.has(word)?" qcf4-search-highlight":"";
      return '<span class="qcf4-word type-'+qEsc(word.type||"word")+mark+'" style="font-family:\''+font+'\'"'+(vkOf.has(word)?' data-vk="'+vkOf.get(word)+'"':'')+' aria-label="'+qEsc(label)+'">'+qEsc(word.char||"")+'</span>';
    }).join("")+'</div>').join("");
    const stage=$("mushafStage");stage.classList.remove("page-turn-next","page-turn-prev");void stage.offsetWidth;stage.classList.add(direction==="prev"?"page-turn-prev":"page-turn-next");
    $("quranResults").innerHTML='<div class="mushaf-page qcf4-page" dir="rtl" aria-label="صفحة المصحف '+AR(requestedPage)+'">'+lines+'</div>';
    const selectedVerse=$("quranResults").querySelector(".qcf4-search-highlight");if(selectedVerse)selectedVerse.scrollIntoView({block:"center",behavior:"smooth"});
    // Keep unusually long QCF4 lines within the visible page frame.
    $("quranResults").querySelectorAll(".qcf4-line").forEach(line=>{line.style.transform="";const available=line.clientWidth,needed=line.scrollWidth;if(available>0&&needed>available){const scale=Math.max(.88,available/needed);line.style.transform="scaleX("+scale.toFixed(4)+")";}});
    const first=data.surahs&&data.surahs[0];if(first){const surah=qData.surahs.find(x=>x.number===first.id);if(surah){qSurah=surah.number;$("mushafTitle").textContent=surah.name;$("quranSurahLabel").textContent="سورة "+surah.name;}}
    $("quranPageLabel").textContent="الصفحة "+AR(requestedPage)+" / ٦٠٤";$("mushafPageCounter").textContent=AR(requestedPage)+" / ٦٠٤";
    $("quranPagePrev").disabled=requestedPage===1;$("quranPageNext").disabled=requestedPage===604;
    store.set("quran_last_page",requestedPage);
  }catch(error){console.error("QCF4 page render failed",error);if(requestedPage===qPage)$("quranResults").innerHTML='<div class="empty">تعذر عرض صفحة المصحف. تحقق من ملفات QCF4 المضمّنة.</div>';}
}
// مشاركة آيات نتائج البحث مع اسم السورة ورقم الآية.
function renderSurahSearchResults(hits){
  $("quranSearchResults").innerHTML=hits.length?'<div class="qsearch-results">'+hits.slice(0,60).map(({s,a})=>'<button class="search-hit" data-page="'+a.page+'" data-surah="'+s.number+'" data-ayah="'+a.numberInSurah+'"><b>'+qEsc(s.name)+' · الآية '+AR(a.numberInSurah)+'</b><span>'+qEsc(quranDisplayText(s.number,a))+'</span><em class="verse-share" data-share-verse="'+s.number+':'+a.numberInSurah+'">مشاركة الآية</em></button>').join("")+'</div>':'<div class="empty">لا توجد نتائج مطابقة.</div>';
  $("quranSearchResults").querySelectorAll("[data-page]").forEach(b=>b.addEventListener("click",e=>{if(e.target.closest("[data-share-verse]"))return;const p=+b.dataset.page,sn=+b.dataset.surah,an=+b.dataset.ayah;openSurah(sn);qHighlightVerse={page:p,key:sn+":"+an};renderMushafPage(p);}));$("quranSearchResults").querySelectorAll("[data-share-verse]").forEach(b=>b.addEventListener("click",e=>{e.stopPropagation();const [sn,an]=b.dataset.shareVerse.split(":").map(Number),s=qData.surahs.find(x=>x.number===sn),a=s&&s.ayahs.find(x=>x.numberInSurah===an);if(s&&a)openShare({tag:"القرآن الكريم",t:quranDisplayText(sn,a),r:surahLabel(s)+" · الآية "+AR(an)});}));
}
function buildQuranSearchIndex(){
  if(qSearchIndex)return Promise.resolve(qSearchIndex);if(qIndexBuilding)return qIndexBuilding;
  qIndexBuilding=new Promise(resolve=>{const out=[];let si=0,ai=0;function step(){let budget=220;while(si<qData.surahs.length&&budget--){const s=qData.surahs[si],a=s.ayahs[ai++];if(a)out.push({s,a,n:qNorm(a.text)});if(ai>=s.ayahs.length){si++;ai=0;}}if(si<qData.surahs.length)setTimeout(step,0);else{qSearchIndex=out;resolve(out);}}step();});
  return qIndexBuilding;
}
function scheduleQuranSearch(value,target){
  clearTimeout(qSearchTimer);const seq=++qSearchSeq,term=qNorm(value.trim());
  if(!term){if(target==="list"){$("quranSearchResults").innerHTML="";renderSurahGrid();}return;}
  qSearchTimer=setTimeout(async()=>{if(target==="list")$("quranSearchResults").innerHTML='<div class="empty">جارٍ البحث…</div>';const index=await buildQuranSearchIndex();if(seq!==qSearchSeq)return;
    const hits=[];for(const x of index){if(x.n.includes(term)){hits.push(x);if(hits.length>=60)break;}}
    if(target==="list")renderSurahSearchResults(hits);else renderMushafSearch(hits);
  },320);
}
function renderMushafSearch(hits){$("quranResults").innerHTML=hits.length?hits.map(({s,a})=>'<button class="search-hit" data-page="'+a.page+'" data-surah="'+s.number+'" data-ayah="'+a.numberInSurah+'"><b>'+qEsc(s.name)+' · الآية '+AR(a.numberInSurah)+'</b><span>'+qEsc(quranDisplayText(s.number,a))+'</span></button>').join(""):'<div class="empty">لا توجد نتائج مطابقة.</div>';$("quranResults").querySelectorAll("[data-page]").forEach(b=>b.addEventListener("click",()=>{ $("mushafSearch").value="";const p=+b.dataset.page,sn=+b.dataset.surah,an=+b.dataset.ayah;qHighlightVerse={page:p,key:sn+":"+an};renderMushafPage(p);}));}
const HADITH_SECTIONS_AR={
 bukhari:{
  0:"أحاديث غير مصنّفة",1:"بدء الوحي",2:"الإيمان",3:"العلم",4:"الوضوء",5:"الغسل",6:"الحيض",7:"التيمم",8:"الصلاة",9:"مواقيت الصلاة",10:"الأذان",11:"الجمعة",12:"صلاة الخوف",13:"العيدين",14:"الوتر",15:"الاستسقاء",16:"الكسوف",17:"سجود القرآن",18:"تقصير الصلاة",19:"التهجد",20:"فضل الصلاة في المسجد الحرام والمسجد النبوي",21:"العمل في الصلاة",22:"السهو",23:"الجنائز",24:"الزكاة",25:"الحج",26:"العمرة",27:"المحصر",28:"جزاء الصيد",29:"فضل المدينة",30:"الصوم",31:"صلاة التراويح",32:"فضل ليلة القدر",33:"الاعتكاف",34:"البيوع",35:"السلم",36:"الشفعة",37:"الإجارة",38:"الحوالات",39:"الكفالة",40:"الوكالة",41:"الحرث والمزارعة",42:"المساقاة",43:"القروض وأداء الديون والحجر والتفليس",44:"الخصومات",45:"اللقطة",46:"المظالم",47:"الشركة",48:"الرهن",49:"العتق",50:"المكاتب",51:"الهبة وفضلها",52:"الشهادات",53:"الصلح",54:"الشروط",55:"الوصايا",56:"الجهاد والسير",57:"فرض الخمس",58:"الجزية والموادعة",59:"بدء الخلق",60:"أحاديث الأنبياء",61:"المناقب",62:"فضائل أصحاب النبي ﷺ",63:"مناقب الأنصار",64:"المغازي",65:"التفسير",66:"فضائل القرآن",67:"النكاح",68:"الطلاق",69:"النفقات",70:"الأطعمة",71:"العقيقة",72:"الذبائح والصيد",73:"الأضاحي",74:"الأشربة",75:"المرضى",76:"الطب",77:"اللباس",78:"الأدب",79:"الاستئذان",80:"الدعوات",81:"الرقاق",82:"القدر",83:"الأيمان والنذور",84:"كفارات الأيمان",85:"الفرائض",86:"الحدود",87:"الديات",88:"استتابة المرتدين والمعاندين",89:"الإكراه",90:"الحيل",91:"تعبير الرؤيا",92:"الفتن",93:"الأحكام",94:"التمني",95:"أخبار الآحاد",96:"الاعتصام بالكتاب والسنة",97:"التوحيد"
 },
 muslim:{
  0:"المقدمة",1:"الإيمان",2:"الطهارة",3:"الحيض",4:"الصلاة",5:"المساجد ومواضع الصلاة",6:"صلاة المسافرين وقصرها",7:"الجمعة",8:"العيدين",9:"الاستسقاء",10:"الكسوف",11:"الجنائز",12:"الزكاة",13:"الصيام",14:"الاعتكاف",15:"الحج",16:"النكاح",17:"الرضاع",18:"الطلاق",19:"اللعان",20:"العتق",21:"البيوع",22:"المساقاة",23:"الفرائض",24:"الهبات",25:"الوصية",26:"النذر",27:"الأيمان",28:"القسامة والمحاربون والقصاص والديات",29:"الحدود",30:"الأقضية",31:"اللقطة",32:"الجهاد والسير",33:"الإمارة",34:"الصيد والذبائح وما يؤكل",35:"الأضاحي",36:"الأشربة",37:"اللباس والزينة",38:"الآداب",39:"السلام",40:"الألفاظ من الأدب وغيرها",41:"الشعر",42:"الرؤيا",43:"الفضائل",44:"فضائل الصحابة",45:"البر والصلة والآداب",46:"القدر",47:"العلم",48:"الذكر والدعاء والتوبة والاستغفار",49:"الزهد والرقائق",50:"التوبة",51:"صفات المنافقين وأحكامهم",52:"صفة القيامة والجنة والنار",53:"الجنة وصفة نعيمها وأهلها",54:"الفتن وأشراط الساعة",55:"الزهد والرقائق",56:"التفسير"
 }
};

function hadithSectionName(book,key){const translations=HADITH_SECTIONS_AR[book]||{};return translations[String(key)]||"الكتاب "+AR(key);}
function hadithSectionItems(book){const data=hData&&hData[book],groups=hSectionsByBook[book];if(!data||!groups)return [];return Object.keys(data.metadata.sections||{}).filter(key=>(groups.get(String(key))||[]).length>0).map(key=>({key,name:hadithSectionName(book,key)}));}
function hadithItemsForSection(book,sectionKey){const groups=hSectionsByBook[book];return groups?(groups.get(String(sectionKey))||[]):[];}
function renderHadithBooks(filter=""){
  const term=qNorm(filter),items=hadithSectionItems(selectedHadithSource).filter(s=>!term||qNorm(s.name).includes(term));
  $("hadithBooksGrid").innerHTML=items.map((s,i)=>'<button class="hadith-book-card" data-section="'+qEsc(s.key)+'" type="button"><span class="hadith-book-icon"><svg class="ic"><use href="#i-book-open"/></svg><b>'+AR(i+1)+'</b></span><span><strong>'+qEsc(s.name)+'</strong><small>الكتاب '+AR(s.key)+'</small></span><i>‹</i></button>').join("");
  $("hadithBooksGrid").querySelectorAll("[data-section]").forEach(b=>b.addEventListener("click",()=>openHadithSection(b.dataset.section)));
}
function openHadithSection(key){selectedHadithSection=String(key);hadithPage=0;$("hadithSearch").value="";$("hadithReaderTitle").textContent=hadithSectionName(selectedHadithSource,key);setQuranView("hadithReaderView");renderHadithPage();}
function hadithCardMarkup(h){
  const source=selectedHadithSource==="bukhari"?"صحيح البخاري":"صحيح مسلم";
  const number=h.arabicnumber??h.hadithnumber??h.number??h.id??"—";
  const refNumber=h.reference&&h.reference.hadith!=null?h.reference.hadith:null;
  const section=hadithSectionName(selectedHadithSource,h.reference&&h.reference.book!=null?h.reference.book:selectedHadithSection);
  const text=String(h.text||h.arabic||h.hadith||"");
  return '<article class="hadith-hit"><header class="hadith-card-head"><span class="hadith-card-source">'+source+'</span><span class="hadith-number">الحديث '+AR(number)+'</span></header><p class="hadith-card-text">'+qEsc(text)+'</p><footer class="hadith-card-foot"><span>ضمن: <strong>'+qEsc(section)+'</strong></span>'+(refNumber==null?'':'<span>رقمه في الكتاب: <strong>'+AR(refNumber)+'</strong></span>')+'</footer><button type="button" class="btn hadith-share" data-share-hadith="'+qEsc(String(number))+'">مشاركة الحديث </button></article>';
}
// مشاركة الحديث من البطاقة مع نصه ومصدره ورقمه.
$("hadithResults").addEventListener("click",e=>{const b=e.target.closest("[data-share-hadith]");if(!b)return;const card=b.closest(".hadith-hit");const body=card&&card.querySelector(".hadith-card-text");const head=card&&card.querySelector(".hadith-card-head");const foot=card&&card.querySelector(".hadith-card-foot");if(body)openShare({tag:head?partsText(head,"الحديث النبوي"):"الحديث النبوي",t:body.textContent,r:foot?partsText(foot,""):""});});
function renderHadithPage(){
  const items=hadithItemsForSection(selectedHadithSource,selectedHadithSection),pages=Math.max(1,Math.ceil(items.length/HADITH_PAGE_SIZE));hadithPage=Math.max(0,Math.min(hadithPage,pages-1));
  const shown=items.slice(hadithPage*HADITH_PAGE_SIZE,(hadithPage+1)*HADITH_PAGE_SIZE);
  $("hadithPageLabel").textContent=AR(hadithPage+1)+" / "+AR(pages)+" · "+AR(items.length)+" حديث";$("hadithPrev").disabled=hadithPage===0;$("hadithNext").disabled=hadithPage>=pages-1;
  $("hadithResults").innerHTML=shown.map(h=>hadithCardMarkup(h)).join("")||'<div class="empty">لا توجد أحاديث ذات متن عربي في هذا الكتاب.</div>';
}
function buildHadithSearchIndex(book){
  if(hSearchIndexes[book])return Promise.resolve(hSearchIndexes[book]);if(hIndexBuilding[book])return hIndexBuilding[book];
  hIndexBuilding[book]=new Promise(resolve=>{const rows=hData[book].hadiths;let i=0;const out=[];function step(){const end=Math.min(i+260,rows.length);for(;i<end;i++){const h=rows[i],text=String(h.text||h.arabic||h.hadith||"");if(text.trim())out.push({h,n:qNorm(text)});}if(i<rows.length)setTimeout(step,0);else{hSearchIndexes[book]=out;resolve(out);}}step();});
  return hIndexBuilding[book];
}
function scheduleHadithSearch(value){
  clearTimeout(hSearchTimer);const seq=++hSearchSeq,term=qNorm(value.trim());if(!term){$("hadithResults").innerHTML="";renderHadithPage();return;}
  hSearchTimer=setTimeout(async()=>{$("hadithResults").innerHTML='<div class="empty">جارٍ البحث في '+(selectedHadithSource==="bukhari"?"صحيح البخاري":"صحيح مسلم")+'…</div>';try{await loadHadithBook(selectedHadithSource);const index=await buildHadithSearchIndex(selectedHadithSource);if(seq!==hSearchSeq)return;const hits=[];for(const x of index)if(x.n.includes(term)){hits.push(x.h);if(hits.length>=80)break;}if(seq!==hSearchSeq)return;const label=selectedHadithSource==="bukhari"?"صحيح البخاري":"صحيح مسلم";$("hadithResults").innerHTML=hits.map(h=>hadithCardMarkup(h)).join("")||'<div class="empty">لا توجد نتائج مطابقة في هذا المصدر.</div>';}catch(e){if(seq===hSearchSeq)$("hadithResults").innerHTML='<div class="empty">تعذر البحث في بيانات هذا المصدر.</div>';}}
  ,360);
}
function openHadithSource(book){selectedHadithSource=book;setQuranView("hadithBooksView");$("hadithBooksTitle").textContent=book==="bukhari"?"كتب صحيح البخاري":"كتب صحيح مسلم";$("hadithBooksSearch").value="";loadHadithBook(book).then(()=>renderHadithBooks()).catch(e=>{$("hadithBooksGrid").innerHTML='<div class="empty">تعذر تحميل كتب المصدر.</div>';});}
$("openQuranLibrary").addEventListener("click",()=>{setQuranView("quranSurahView");initQuran();});
$("openSunnahLibrary").addEventListener("click",()=>setQuranView("sunnahHome"));
$("quranHomeBack").addEventListener("click",()=>setQuranView("quranHome"));
$("sunnahHomeBack").addEventListener("click",()=>setQuranView("quranHome"));
$("quranReaderBack").addEventListener("click",()=>setQuranView("quranSurahView"));
$("hadithBooksBack").addEventListener("click",()=>setQuranView("sunnahHome"));
$("hadithReaderBack").addEventListener("click",()=>setQuranView("hadithBooksView"));
document.querySelectorAll("[data-hadith-source]").forEach(b=>b.addEventListener("click",()=>openHadithSource(b.dataset.hadithSource)));
$("quranSearchToggle").addEventListener("click",()=>{$("quranSearchWrap").hidden=!$("quranSearchWrap").hidden;if(!$("quranSearchWrap").hidden)$("quranSearch").focus();});
$("mushafSearchToggle").addEventListener("click",()=>{$("mushafSearchWrap").hidden=!$("mushafSearchWrap").hidden;if(!$("mushafSearchWrap").hidden)$("mushafSearch").focus();});
$("hadithBooksSearchToggle").addEventListener("click",()=>{$("hadithBooksSearchWrap").hidden=!$("hadithBooksSearchWrap").hidden;if(!$("hadithBooksSearchWrap").hidden)$("hadithBooksSearch").focus();});
$("hadithSearchToggle").addEventListener("click",()=>{$("hadithSearchWrap").hidden=!$("hadithSearchWrap").hidden;if(!$("hadithSearchWrap").hidden)$("hadithSearch").focus();});
$("quranSearch").addEventListener("input",e=>{const term=e.target.value.trim();if(term)scheduleQuranSearch(term,"list");else{clearTimeout(qSearchTimer);qSearchSeq++;$("quranSearchResults").innerHTML="";renderSurahGrid();}});
$("mushafSearch").addEventListener("input",e=>scheduleQuranSearch(e.target.value,"reader"));
$("hadithBooksSearch").addEventListener("input",e=>{clearTimeout(hSearchTimer);hSearchTimer=setTimeout(()=>renderHadithBooks(e.target.value),250);});
$("hadithSearch").addEventListener("input",e=>scheduleHadithSearch(e.target.value));
function surahLabel(s){const n=String(s.name||"");return n.replace(/[\u064B-\u0652\u0670]/g,"").startsWith("سورة")?n:"سورة "+n;}
function clearVerseSel(){document.querySelectorAll(".qcf4-word.verse-sel").forEach(w=>w.classList.remove("verse-sel"));const b=$("verseBar");if(b)b.hidden=true;}
$("quranResults").addEventListener("click",e=>{const w=e.target.closest("[data-vk]");if(!w){clearVerseSel();return;}const key=w.dataset.vk,[sn,an]=key.split(":").map(Number),s=qData&&qData.surahs.find(x=>x.number===sn),a=s&&s.ayahs.find(x=>x.numberInSurah===an);if(!a)return;document.querySelectorAll(".qcf4-word.verse-sel").forEach(x=>x.classList.remove("verse-sel"));$("quranResults").querySelectorAll('[data-vk="'+key+'"]').forEach(x=>x.classList.add("verse-sel"));const bar=$("verseBar");bar.hidden=false;bar.dataset.key=key;$("verseBarLabel").textContent=surahLabel(s)+" · الآية "+AR(an);});
$("verseShare").addEventListener("click",()=>{const key=$("verseBar").dataset.key;if(!key)return;const [sn,an]=key.split(":").map(Number),s=qData.surahs.find(x=>x.number===sn),a=s.ayahs.find(x=>x.numberInSurah===an);openShare({tag:"القرآن الكريم",t:quranDisplayText(sn,a),r:surahLabel(s)+" · الآية "+AR(an)});});
$("verseClose").addEventListener("click",clearVerseSel);
$("quranPagePrev").addEventListener("click",()=>renderMushafPage(qPage-1,"prev"));
$("quranPageNext").addEventListener("click",()=>renderMushafPage(qPage+1,"next"));
$("hadithPrev").addEventListener("click",()=>{hadithPage--;renderHadithPage();});
$("hadithNext").addEventListener("click",()=>{hadithPage++;renderHadithPage();});
$("hadithSearch").addEventListener("focus",()=>{if(!$("hadithSearch").value)renderHadithPage();});
$("quran").addEventListener("touchstart",e=>{const t=e.changedTouches[0];window.__mushafTouchX=t.clientX;window.__mushafTouchY=t.clientY;},{passive:true});
$("quran").addEventListener("touchend",e=>{if(!$("quranReaderView").hidden&&!$("mushafSearchWrap").hidden)return;const t=e.changedTouches[0],dx=t.clientX-window.__mushafTouchX,dy=t.clientY-window.__mushafTouchY;if(Math.abs(dx)>65&&Math.abs(dx)>Math.abs(dy)*1.3)renderMushafPage(qPage+(dx<0?1:-1),dx<0?"next":"prev");},{passive:true});
