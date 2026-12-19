#!/usr/bin/env python3
"""Developer-only: regenerate tests/fixtures/prayer.json from the independent `astral` library
(pip install astral). Reference = astral's solar position, NOT the app's own code.
Run:  python3 -I tools/make-prayer-fixtures.py > tests/fixtures/prayer.json"""
import json, math, datetime as dt
from zoneinfo import ZoneInfo
from astral import Observer, SunDirection
import astral.sun as S

METHODS = {"mwl": (18, 17, None), "makkah": (18.5, None, 90), "egypt": (19.5, 17.5, None),
           "karachi": (18, 18, None), "isna": (15, 15, None)}
CASES = [  # id, lat, lng, tz, date, method, asr factor
  ("damascus-winter-mwl", 33.5138, 36.2765, "Asia/Damascus", "2026-12-18", "mwl", 1),
  ("damascus-summer-mwl", 33.5138, 36.2765, "Asia/Damascus", "2026-06-21", "mwl", 1),
  ("mecca-summer-makkah", 21.3891, 39.8579, "Asia/Riyadh", "2026-06-21", "makkah", 1),
  ("cairo-equinox-egypt", 30.0444, 31.2357, "Africa/Cairo", "2026-03-20", "egypt", 1),
  ("london-bst-mwl", 51.5074, -0.1278, "Europe/London", "2026-06-21", "mwl", 1),
  ("london-spring-forward-day", 51.5074, -0.1278, "Europe/London", "2026-03-29", "mwl", 1),
  ("london-fall-back-day", 51.5074, -0.1278, "Europe/London", "2026-10-25", "mwl", 1),
  ("new-york-dst-isna", 40.7128, -74.0060, "America/New_York", "2026-03-08", "isna", 1),
  ("karachi-karachi-hanafi", 24.8607, 67.0011, "Asia/Karachi", "2026-12-18", "karachi", 2),
  ("istanbul-winter-mwl-hanafi", 41.0082, 28.9784, "Europe/Istanbul", "2026-12-18", "mwl", 2),
]
def iso(d): return d.astimezone(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
out = []
for cid, lat, lng, tz, ds, mk, af in CASES:
    obs = Observer(latitude=lat, longitude=lng); z = ZoneInfo(tz)
    day = dt.date.fromisoformat(ds); fa, ia, im = METHODS[mk]
    u = dt.timezone.utc
    # the app's "day" is the local calendar day; astral dates are UTC-day based, so pick the event closest to local noon
    noon = S.noon(obs, day, tzinfo=u)
    dec = S.sun_declination(S.julianday_to_juliancentury(S.julianday(day)) )
    def near(f):  # f(date)->datetime; choose the day that lands on the local date
        for dd in (day - dt.timedelta(days=1), day, day + dt.timedelta(days=1)):
            try: t = f(dd)
            except Exception: continue
            if t.astimezone(z).date() == day: return t
        return None  # e.g. no astronomical twilight at high latitude in summer
    r = {}
    r["fajr"] = near(lambda d: S.time_at_elevation(obs, -fa, d, SunDirection.RISING, u, with_refraction=False))
    r["sunrise"] = near(lambda d: S.sunrise(obs, d, tzinfo=u))
    r["dhuhr"] = near(lambda d: S.noon(obs, d, tzinfo=u))
    el = math.degrees(math.atan(1 / (af + math.tan(math.radians(abs(lat - dec))))))
    r["asr"] = near(lambda d: S.time_at_elevation(obs, el, d, SunDirection.SETTING, u, with_refraction=False))
    r["maghrib"] = near(lambda d: S.sunset(obs, d, tzinfo=u))
    r["isha"] = r["maghrib"] + dt.timedelta(minutes=im) if im else near(lambda d: S.time_at_elevation(obs, -ia, d, SunDirection.SETTING, u, with_refraction=False))
    out.append({"id": cid, "lat": lat, "lng": lng, "tz": tz, "date": ds, "method": mk, "asr": af,
                "expected": {k: (iso(v) if v else None) for k, v in r.items()}})
print(json.dumps({"source": "astral " + __import__("astral").__version__ + " (independent reference); tolerance 150 s",
                  "toleranceSeconds": 150, "cases": out}, indent=1, ensure_ascii=False))
