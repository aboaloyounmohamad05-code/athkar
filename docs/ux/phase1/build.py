#!/usr/bin/env python3
"""Builds the standalone prototype: embeds the app fonts and the real (unmodified) athkar data. Nothing here touches the app."""
import json, pathlib
H = pathlib.Path(__file__).parent; R = H.parents[2]
src = (H / "prototype.src.html").read_text(encoding="utf-8")
fonts = (R / "athkar-apk/web/src/css/fonts.css").read_text(encoding="utf-8")
g = json.loads((R / "athkar-apk/web/tests/golden/data.golden.json").read_text(encoding="utf-8"))["modes"]
keep = ["morning", "evening", "afterprayer", "sleep", "wake", "daily"]
data = {k: {"title": g[k]["title"], "items": g[k]["items"]} for k in keep}
out = src.replace("/*FONTS*/", fonts).replace("/*DATA*/", json.dumps(data, ensure_ascii=False))
ART = pathlib.Path(__import__("sys").argv[1]) if len(__import__("sys").argv) > 1 else None
if ART: ART.write_text(out, encoding="utf-8")          # fragment form (for hosting as an artifact page)
head, rest = out.split("<style>", 1)
full = '<!doctype html>\n<html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n' + head + "<style>" + rest + "\n</body></html>"
full = full.replace('<div class="wrap"', '<body><div class="wrap"', 1)
(H / "prototype.html").write_text(full, encoding="utf-8")
print("prototype.html", len(full))
