import pathlib
B = pathlib.Path("/tmp/claude-0/-home-claude/22876edd-e3dd-58f1-8737-d723fba60d47/scratchpad")
V = B / "v2"
OUT = pathlib.Path("/home/claude/athkar/athkar-apk/app/src/main/assets/index.html")
s = (B / "index.orig.html").read_text(encoding="utf-8")

# 1) title
assert s.count("<title>أذكار الصباح والمساء</title>") == 1
s = s.replace("<title>أذكار الصباح والمساء</title>", "<title>أذكار المسلم</title>")

# 2) CSS appended
assert s.count("</style>") == 1
s = s.replace("</style>", (V / "css.css").read_text(encoding="utf-8") + "</style>")

# 3) markup: from <body ...> to <script>
a = s.index('<body data-mode="morning">')
b = s.index("<script>")
s = s[:a] + (V / "markup.html").read_text(encoding="utf-8") + s[b:]

# 4) logic: from marker to </script>, with data additions first
marker = "/* ===================== المنطق ===================== */"
m = s.index(marker)
e = s.index("</script>", m)
data_add = (B / "snip" / "data_add.js").read_text(encoding="utf-8") + (V / "data_more.js").read_text(encoding="utf-8")
s = s[:m] + data_add + (V / "logic.js").read_text(encoding="utf-8") + s[e:]

OUT.write_text(s, encoding="utf-8")
print("ok", len(s))
