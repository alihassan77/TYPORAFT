#!/usr/bin/env python3
"""TYPORAFT - Illustrative Title Creation Skill by Ali.

Font file + reference image + title text  ->  PSD (1024x1024 by default) with live text per letter and
layer styles (gradient face, rim light, extrude, outline, plate), built by Photoshop.

Commands
  python typoraft.py font    --font F.ttf                  install (per user) + print PostScript name / metrics
  python typoraft.py sample  --image ref.png [--at x,y ...] [--column x] [--palette N]
  python typoraft.py styles                                list style presets
  python typoraft.py build   --font F.ttf --title "LAND|of|WONDERS" --style style.json
                             [--ref ref.png] [--out DIR] [--name NAME] [--margin 64] [--canvas 1024|WxH|ref]
  python typoraft.py compare --ref ref.png --preview preview.png [--out compare.png]
  python typoraft.py install                               copy this skill into ~/.claude/skills/typoraft

Title text: "|" separates lines. Spaces inside a line are kept as gaps.
"""
import argparse, json, math, os, platform, shutil, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
SKILL = os.path.dirname(HERE)
JSX_DIR = os.path.join(HERE, "jsx")
STYLES_DIR = os.path.join(SKILL, "styles")
BRAND = "TYPORAFT - Illustrative Title Creation Skill by Ali"


def need(mod, pipname):
    try:
        return __import__(mod)
    except ImportError:
        print(f"installing {pipname} ...", file=sys.stderr)
        subprocess.run([sys.executable, "-m", "pip", "install", "--user", "-q", pipname], check=True)
        return __import__(mod)


# ----------------------------------------------------------------------------- fonts
def font_info(path):
    need("fontTools", "fonttools")
    from fontTools.ttLib import TTFont
    from fontTools.pens.boundsPen import BoundsPen
    f = TTFont(path, fontNumber=0)
    name = f["name"]
    ps = name.getDebugName(6) or os.path.splitext(os.path.basename(path))[0]
    upm = f["head"].unitsPerEm
    gs = f.getGlyphSet()
    cmap = f.getBestCmap()
    cap = getattr(f["OS/2"], "sCapHeight", 0) or 0
    if not cap and ord("H") in cmap:
        bp = BoundsPen(gs); gs[cmap[ord("H")]].draw(bp); cap = bp.bounds[3]
    return {"font": f, "path": path, "ps": ps, "family": name.getDebugName(1), "full": name.getDebugName(4) or ps,
            "upm": upm, "cap": cap or upm * 0.7, "gs": gs, "cmap": cmap, "hmtx": f["hmtx"]}


def glyph_metrics(fi, ch):
    from fontTools.pens.boundsPen import BoundsPen
    gname = fi["cmap"].get(ord(ch))
    if gname is None:
        raise SystemExit(f"Font has no glyph for {ch!r}")
    adv = fi["hmtx"][gname][0]
    bp = BoundsPen(fi["gs"]); fi["gs"][gname].draw(bp)
    b = bp.bounds or (0, 0, adv, 0)
    return adv, b  # bounds: xMin, yMin, xMax, yMax (font units, y up)


def user_fonts_dir():
    return os.path.join(os.environ.get("LOCALAPPDATA", ""), "Microsoft", "Windows", "Fonts")


def install_font(path, fi):
    """Per-user install on Windows (no admin). Returns (path_used, newly_installed)."""
    if platform.system() != "Windows":
        dst_dir = os.path.expanduser("~/Library/Fonts")
        dst = os.path.join(dst_dir, os.path.basename(path))
        if os.path.exists(dst):
            return dst, False
        os.makedirs(dst_dir, exist_ok=True); shutil.copy2(path, dst)
        return dst, True
    # already installed system-wide or per user with the same PostScript name?
    for d in (user_fonts_dir(), os.path.join(os.environ.get("WINDIR", "C:/Windows"), "Fonts")):
        if not os.path.isdir(d):
            continue
        for fn in os.listdir(d):
            if fn.lower().endswith((".ttf", ".otf")) and os.path.splitext(fn)[0].replace(" ", "").lower().startswith(fi["ps"].split("-")[0].lower()[:6]):
                try:
                    from fontTools.ttLib import TTFont
                    if TTFont(os.path.join(d, fn), fontNumber=0, lazy=True)["name"].getDebugName(6) == fi["ps"]:
                        return os.path.join(d, fn), False
                except Exception:
                    pass
    d = user_fonts_dir(); os.makedirs(d, exist_ok=True)
    dst = os.path.join(d, os.path.basename(path))
    if not os.path.exists(dst):
        shutil.copy2(path, dst)
    import winreg
    kind = "OpenType" if path.lower().endswith(".otf") else "TrueType"
    with winreg.CreateKey(winreg.HKEY_CURRENT_USER, r"Software\Microsoft\Windows NT\CurrentVersion\Fonts") as k:
        winreg.SetValueEx(k, f"{fi['full']} ({kind})", 0, winreg.REG_SZ, dst)
    try:  # tell running apps
        import ctypes
        ctypes.windll.gdi32.AddFontResourceW(dst)
        ctypes.windll.user32.SendMessageTimeoutW(0xFFFF, 0x001D, 0, 0, 0x0002, 1000, None)
    except Exception:
        pass
    return dst, True


# ----------------------------------------------------------------------------- photoshop
def run_photoshop(js, timeout=900):
    if platform.system() == "Windows":
        ps1 = os.path.join(tempfile.gettempdir(), "typoraft_photoshop.ps1")
        with open(ps1, "w", encoding="utf-8") as f:
            f.write("$js = @'\n%s\n'@\n" % js)
            f.write("$ps = New-Object -ComObject Photoshop.Application\n")
            f.write("for ($i=0; $i -lt 120; $i++) { try { $r = $ps.DoJavaScript($js); Write-Output $r; exit 0 } catch { if (\"$_\" -match 'busy|RETRYLATER') { Start-Sleep 2 } else { Write-Error \"$_\"; exit 1 } } }\nexit 2\n")
        out = subprocess.run(["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", ps1],
                             capture_output=True, text=True, timeout=timeout, encoding="utf-8", errors="replace")
    else:
        script = 'tell application id "com.adobe.Photoshop" to do javascript "%s"' % js.replace("\\", "\\\\").replace('"', '\\"')
        out = subprocess.run(["osascript", "-e", script], capture_output=True, text=True, timeout=timeout)
    if out.returncode != 0:
        raise SystemExit("Photoshop error: " + (out.stderr or out.stdout))
    return out.stdout.strip()


def ps_font_available(psname):
    js = "(function(){try{return app.fonts.getByName('%s')?'yes':'no'}catch(e){return 'no'}})();" % psname.replace("'", "")
    return run_photoshop(js).strip().endswith("yes")


# ----------------------------------------------------------------------------- style -> effects
def hexc(c):
    return c if str(c).startswith("#") else "#" + str(c)


def mix(c1, c2, t):
    a, b = hexc(c1).lstrip("#"), hexc(c2).lstrip("#")
    a = [int(a[i:i + 2], 16) for i in (0, 2, 4)]; b = [int(b[i:i + 2], 16) for i in (0, 2, 4)]
    return "#%02X%02X%02X" % tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))


def darken(c, t):
    return mix(c, "#000000", t)


def lighten(c, t):
    return mix(c, "#FFFFFF", t)


def luma(c):
    c = hexc(c).lstrip("#")
    r, g, b = (int(c[i:i + 2], 16) for i in (0, 2, 4))
    return 0.299 * r + 0.587 * g + 0.114 * b


def stops(lst):
    out = []
    for s in lst:
        if isinstance(s, dict):
            out.append({"color": hexc(s["color"]), "location": s.get("location", 0), "opacity": s.get("opacity", 100)})
        else:
            out.append({"color": hexc(s[0]), "location": s[1], "opacity": s[2] if len(s) > 2 else 100})
    return out


def face_effects(st):
    fx = []
    for r in st.get("rims", []) + ([st["rim"]] if st.get("rim") else []):
        fx.append({"type": "innerShadow", "color": hexc(r.get("color", "#ffffff")), "opacity": r.get("opacity", 100),
                   "angle": r.get("angle", 90), "distance": r.get("distance", 4), "size": r.get("size", 0),
                   "spread": r.get("spread", 0), "blend": r.get("blend", "overlay"), "contour": r.get("contour", "linear")})
    if st.get("shade"):
        r = st["shade"]
        fx.append({"type": "innerShadow", "color": hexc(r["color"]), "opacity": r.get("opacity", 60),
                   "angle": r.get("angle", -90), "distance": r.get("distance", 3), "size": r.get("size", 3),
                   "spread": r.get("spread", 0), "blend": r.get("blend", "normal"), "contour": r.get("contour", "linear")})
    if st.get("innerGlow"):
        g = st["innerGlow"]
        fx.append({"type": "innerGlow", "color": hexc(g["color"]), "opacity": g.get("opacity", 100),
                   "size": g.get("size", 4), "spread": g.get("spread", 0), "blend": g.get("blend", "normal")})
    grads = st.get("gradients") or ([st["gradient"]] if st.get("gradient") else [])
    for g in grads:
        fx.append({"type": "gradientOverlay", "stops": stops(g["stops"]), "angle": g.get("angle", -90),
                   "scale": g.get("scale", 118), "opacity": g.get("opacity", 100), "blend": g.get("blend", "normal")})
    if st.get("color") and not grads:
        fx.append({"type": "colorOverlay", "color": hexc(st["color"])})
    for s in st.get("faceStrokes", []):
        fx.append({"type": "stroke", "size": s.get("size", 2), "color": hexc(s["color"]), "opacity": s.get("opacity", 100),
                   "position": s.get("position", "outside")})
    fx += st.get("extraFace", [])
    return fx


def depth_effects(st):
    d = st.get("depth")
    if not d or d.get("mode") == "perspective" or not d.get("distance"):
        return []
    D = float(d["distance"])
    steps = int(d.get("steps") or min(10, max(1, math.ceil(D / 3.0))))
    bands = d.get("bands") or [{"color": d.get("color", "#000000"), "until": 100}]
    fx = []
    for i in range(1, steps + 1):
        di = D * i / steps
        pct = di / D * 100
        col = next((b["color"] for b in bands if pct <= b.get("until", 100) + 1e-6), bands[-1]["color"])
        fx.append({"type": "dropShadow", "color": hexc(col), "opacity": d.get("opacity", 100), "angle": d.get("angle", 90),
                   "distance": di, "spread": 100, "size": d.get("grow", 1.5), "blend": "normal"})
    return fx  # nearest first = drawn on top


def perspective_depth(st):
    """depth.mode "perspective": letter copies scaled toward a vanishing point (learned from SKI Summit).
    Returns the job part; the vanishing point itself is added in make_job."""
    d = st.get("depth")
    if not d or d.get("mode") != "perspective":
        return None
    color = hexc(d.get("color", "#000000"))
    fx = []
    if d.get("gradient"):  # soft shading over the depth (the source artist painted this by hand)
        g = d["gradient"]
        fx.append({"type": "gradientOverlay", "stops": stops(g["stops"]), "angle": g.get("angle", -90),
                   "scale": g.get("scale", 100), "opacity": g.get("opacity", 60), "blend": g.get("blend", "normal")})
    else:  # Photoshop draws Color Overlay above Gradient Overlay, so use it only when there is no shading
        fx.append({"type": "colorOverlay", "color": color})
    return {"scale": d.get("scale", 86) / 100.0, "steps": int(d.get("steps", 10)), "color": color, "fx": fx,
            "vanish": d.get("vanish", {})}


def line_effects(st, part="full"):
    """part: "full" (no face copy), "base" (silhouette under the plate: outline + soft shadow),
    "copy" (face copy above the plate: lineShade + outline; the contact shadow is added by make_job)."""
    fx = []
    if st.get("lineShade") and part != "base":  # inner shadow from below on the whole line (face + depth): dark bottom edge
        r = st["lineShade"]
        fx.append({"type": "innerShadow", "color": hexc(r["color"]), "opacity": r.get("opacity", 45),
                   "angle": r.get("angle", -95), "distance": r.get("distance", 3), "size": r.get("size", 4),
                   "spread": r.get("spread", 0), "blend": r.get("blend", "normal"), "contour": r.get("contour", "halfRound")})
    for s in st.get("outline", []):
        fx.append({"type": "stroke", "size": s.get("size", 3), "color": hexc(s["color"]), "opacity": s.get("opacity", 100),
                   "position": s.get("position", "outside")})
    for sh in ([] if part == "copy" else [st["shadow"]] if isinstance(st.get("shadow"), dict) else st.get("shadow", []) or []):
        fx.append({"type": "dropShadow", "color": hexc(sh.get("color", "#000000")), "opacity": sh.get("opacity", 60),
                   "angle": sh.get("angle", 90), "distance": sh.get("distance", 6), "size": sh.get("size", 12),
                   "spread": sh.get("spread", 0), "blend": sh.get("blend", "normal")})
    return fx


def ring_stroke(s, size, lit):
    """One plate ring stroke. Lit (learned from Ski Summit 2, only when the reference shows it): a gradient stroke,
    dark at the bottom and light at the top with a short blend (scale 10-15 %), so the plate reads as lit from above.
    Set by `stops` on the stroke (colours sampled from the reference) or `plate.lit` (colours made from `color`)."""
    e = {"type": "stroke", "size": size, "color": hexc(s["color"]), "opacity": s.get("opacity", 100)}
    if s.get("stops"):
        e.update({"stops": stops(s["stops"]), "angle": s.get("angle", 90), "scale": s.get("scale", 15)})
    elif lit is not None and luma(s["color"]) < WHITE:  # white rings stay pure white (team rule)
        e.update({"stops": [{"color": darken(s["color"], lit.get("dark", 0.25)), "location": 0, "opacity": 100},
                            {"color": lighten(s["color"], lit.get("light", 0.12)), "location": 100, "opacity": 100}],
                  "angle": 90, "scale": s.get("scale", lit.get("scale", 15))})
    return e


WHITE = 235  # luma above this counts as a white ring/body: no automatic lighting or edge


def plate_lit(p):
    """Automatic ring lighting: off unless the style asks for it (`"lit": true` or {dark, light, scale})."""
    lit = p.get("lit", False)
    if not lit:
        return None
    return lit if isinstance(lit, dict) else {}


def plate_edge(p):
    """Thin INSIDE stroke on the whole finished sticker (plate + thickness), default on when there is a plate."""
    e = p.get("edge", True)
    if e is False or not p.get("strokes"):
        return None
    if not isinstance(e, dict) and luma(max(p["strokes"], key=lambda s: s["size"])["color"]) >= WHITE:
        return None  # a white outer ring is the sticker edge already
    e = e if isinstance(e, dict) else {}
    darkest = min((s["color"] for s in p["strokes"]), key=luma)
    return {"type": "stroke", "position": "inside", "size": e.get("size", 1.5),
            "color": hexc(e.get("color", darken(darkest, 0.45))), "opacity": e.get("opacity", 100)}


def plate_body(p):
    b = p.get("body")
    if not b or b.get("enabled") is False:
        return b
    b = dict(b)
    if "level" not in b:
        b["level"] = "outer" if p.get("nested") else "inner"
    if b.get("stops"):  # explicit body gradient from the reference
        b["effects"] = [{"type": "gradientOverlay", "stops": stops(b["stops"]), "angle": b.get("angle", 90), "scale": 100}]
    elif b.get("gradient", True) is not False and p.get("strokes"):
        # the body gets a gradient only when the ring round it has one, and then the SAME gradient, stretched so it
        # lines up with the ring's (build_title.jsx sets scale + offset from the real bounds): plate and ring read
        # as one colour. The ring round an "outer" body is the outermost ring, round an "inner" body the innermost.
        pick = max if b["level"] == "outer" else min
        ring = ring_stroke(pick(p["strokes"], key=lambda r: r["size"]), 1, plate_lit(p))
        if ring.get("stops"):
            b["matchRing"] = {"stops": ring["stops"], "scale": ring["scale"], "angle": ring["angle"]}
    return b


def face_copy(style):
    """Face copy above the plate (learned from Ski Summit 2): the visible letters sit in a copy stacked over the plate,
    with a dark contact shadow that falls on the rings. Default on when there is a plate."""
    p = style.get("plate", {})
    fc = style.get("faceCopy", True)
    if fc is False or not p.get("strokes"):
        return None
    if not isinstance(fc, dict) and all(luma(s["color"]) >= WHITE for s in p["strokes"]):
        return None  # all-white sticker plate (offers): no contact shadow in the sources, a grey one looks muddy
    fc = fc if isinstance(fc, dict) else {}
    sh = fc.get("shadow", {})
    if sh is False:
        return {"effects": []}
    outer = max(p["strokes"], key=lambda s: s["size"])["color"]
    return {"effects": [{"type": "dropShadow", "color": hexc(sh.get("color", darken(outer, 0.6))),
                         "opacity": sh.get("opacity", 100), "angle": sh.get("angle", 90),
                         "distance": sh.get("distance", 2.3), "size": sh.get("size", 3.8),
                         "spread": sh.get("spread", 0), "blend": sh.get("blend", "normal")}]}


def plate_rings(p):
    """plate.nested: one outside stroke per nested group, outermost first (TITLE, RING 2, RING 3 ...).
    Stroke sizes in a style are always the total distance from the letters, so each ring gets the difference."""
    strokes = sorted(p.get("strokes", []), key=lambda s: s["size"])
    rings, prev, lit = [], 0.0, plate_lit(p)
    for s in strokes:
        rings.append([ring_stroke(s, max(0.5, s["size"] - prev), lit)])
        prev = s["size"]
    if not rings:
        return None
    rings[-1] += [e for e in plate_effects(p) if e["type"] == "dropShadow"]
    return list(reversed(rings))


def plate_effects(p):
    fx, lit = [], plate_lit(p)
    for s in p.get("strokes", []):
        fx.append(ring_stroke(s, s["size"], lit))
    for sh in ([p["shadow"]] if isinstance(p.get("shadow"), dict) else p.get("shadow", []) or []):
        fx.append({"type": "dropShadow", "color": hexc(sh.get("color", "#000000")), "opacity": sh.get("opacity", 50),
                   "angle": sh.get("angle", 90), "distance": sh.get("distance", 6), "size": sh.get("size", 12),
                   "spread": sh.get("spread", 0)})
    return fx


def sparkles_for(fi, ch, sp, seed):
    """Sparkle dots inside one glyph (learned from Ski Summit 2): small white ellipses in Overlay, away from the edge.
    Only when the reference shows them (style "sparkles"). Returns dots as fractions of the glyph's ink box
    (u, v = centre, w, h = size in cap units) so Photoshop can place them on the rotated letter."""
    if not sp or sp.get("enabled") is False:
        return []
    need("PIL", "pillow")
    import random
    from PIL import Image, ImageDraw, ImageFont, ImageFilter
    px = 300  # render size (font size in px)
    cache = fi.setdefault("_pil", {})
    if px not in cache:
        cache[px] = ImageFont.truetype(fi["path"], px)
    font = cache[px]
    capu = fi["cap"] * px / fi["upm"]          # cap height in this raster, px
    im = Image.new("L", (px * 2, px * 2), 0)
    ImageDraw.Draw(im).text((px // 2, px // 2), ch, font=font, fill=255)
    box = im.getbbox()
    if not box:
        return []
    margin = max(1, int(capu * sp.get("margin", 8) / 100.0))
    inner = im.filter(ImageFilter.MinFilter(2 * margin + 1))
    pts = [(x, y) for y in range(box[1], box[3], 2) for x in range(box[0], box[2], 2) if inner.getpixel((x, y)) > 200]
    if not pts:
        return []
    area = sum(1 for y in range(box[1], box[3], 3) for x in range(box[0], box[2], 3) if im.getpixel((x, y)) > 128) * 9
    n = round(sp.get("density", 16) * area / (capu * capu))
    n = max(sp.get("minCount", 2), min(sp.get("maxCount", 12), n))
    rnd = random.Random(seed)
    lo, hi = sp.get("min", 1.5), sp.get("max", 6.0)
    gap = capu * sp.get("spacing", 14) / 100.0
    dots, tries = [], 0
    while len(dots) < n and tries < 400:
        tries += 1
        x, y = rnd.choice(pts)
        if any((x - a) ** 2 + (y - b) ** 2 < gap * gap for a, b, _, _ in dots):
            continue
        d = lo + (hi - lo) * rnd.random() ** 1.6       # mostly small, a few bigger
        dots.append((x, y, d, d * (0.6 + 0.4 * rnd.random())))
    bw, bh = box[2] - box[0], box[3] - box[1]
    return [{"u": (x - box[0]) / bw, "v": (y - box[1]) / bh, "w": w / 100.0, "h": h / 100.0} for x, y, w, h in dots]


def sparkle_style(sp):
    if not sp or sp.get("enabled") is False:
        return None
    return {"color": hexc(sp.get("color", "#FFFFFF")), "blend": sp.get("blend", "overlay"),
            "opacity": sp.get("opacity", 100), "soft": sp.get("soft", 0.8)}


# ----------------------------------------------------------------------------- layout
def bounce_for(i, n, b):
    """Default per-letter jitter. b: {rotate, lift, scale, pattern, seed}. Returns (rot deg, lift %cap, scale factor)."""
    if not b:
        return 0.0, 0.0, 1.0
    pat = b.get("pattern", "alternate")
    r, l, s = b.get("rotate", 0), b.get("lift", 0), b.get("scale", 0) / 100.0
    if pat == "alternate":
        sign = 1 if i % 2 == 0 else -1
        # vary amplitude a little so it does not look mechanical
        w = (0.6, 1.0, 0.8, 0.5, 0.9)[i % 5]
        return -sign * r * w, sign * l * w, 1 + sign * s * w
    if pat == "wave":
        t = math.sin((i / max(1, n - 1)) * math.pi * 2)
        return -r * t, l * t, 1 + s * t
    if pat == "ends":  # first/last letters bigger, like WONDERS
        e = 1.0 if i in (0, n - 1) else 0.0
        sign = 1 if i == 0 else -1
        return sign * -r * e, l * e, 1 + s * e
    return 0.0, 0.0, 1.0


def layout(fi, title, style):
    lines_txt = [t for t in title.split("|")]
    line_defs = style.get("lines") or [{"style": "main", "size": 100}]
    styles = style.get("styles", {})
    upm, capu = fi["upm"], fi["cap"]
    gap = style.get("lineGap", -6) / 100.0
    out_lines, y_cursor = [], 0.0
    for li, text in enumerate(lines_txt):
        ld = dict(line_defs[min(li, len(line_defs) - 1)])
        st = styles.get(ld.get("style", "main"))
        if st is None:
            raise SystemExit(f"style '{ld.get('style')}' not found in styles")
        c = ld.get("size", 100) / 100.0                    # line cap in main-cap units
        fs = c * upm / capu                                 # font size in main-cap units
        track = (ld.get("tracking", st.get("tracking", style.get("tracking", 0)))) / 100.0 * c
        bounce = ld.get("bounce", st.get("bounce", style.get("bounce")))
        overrides = ld.get("letters", [])
        chars = [ch for ch in text]
        visible = [ch for ch in chars if not ch.isspace()]
        x, letters, vi, wi, prev_space = 0.0, [], 0, 0, False
        top, bot, left, right = 1e9, -1e9, 1e9, -1e9
        for ch in chars:
            if ch.isspace():
                prev_space = bool(letters)
                adv = fi["hmtx"][fi["cmap"][32]][0] if 32 in fi["cmap"] else upm * 0.25
                x += adv * fs / upm * ld.get("spaceScale", 0.6) + track
                continue
            if prev_space:
                wi += 1
                prev_space = False
            adv, b = glyph_metrics(fi, ch)
            rot, lift, sc = bounce_for(vi, len(visible), bounce)
            ov = overrides[vi] if vi < len(overrides) and overrides[vi] else {}
            rot = ov.get("rot", rot); lift = ov.get("lift", lift); sc = ov.get("scale", sc * 100) / 100.0 if "scale" in ov else sc
            fsi = fs * sc
            k = fsi / upm
            base_y = -lift / 100.0 * c                       # y down; lift moves up
            dx = ov.get("dx", 0) / 100.0 * c
            gx = x + dx
            letters.append({"ch": ch, "name": ch, "x": gx, "y": base_y, "size": fsi, "rot": rot, "w": wi})
            left = min(left, gx + b[0] * k); right = max(right, gx + b[2] * k)
            top = min(top, base_y - b[3] * k); bot = max(bot, base_y - b[1] * k)
            x += adv * k + track
            vi += 1
        if not letters:
            continue
        # place line: centre horizontally at 0, stack vertically
        shift_x = -(left + right) / 2
        shift_y = (y_cursor - top) if out_lines else -top
        for L in letters:
            L["x"] += shift_x; L["y"] += shift_y
        y_cursor = bot + shift_y + gap * c if li + 1 < len(lines_txt) else bot + shift_y
        # gap uses the NEXT line's size feel: apply after; good enough with the current line cap
        out_lines.append({"name": text.strip() or f"line {li+1}", "capRel": c, "z": ld.get("z", 100 - li if not ld.get("onTop") else 1000),
                          "letters": letters, "styleName": ld.get("style", "main"),
                          "words": ld.get("words"), "wordNames": text.split(),
                          "ink": [left + shift_x, top + shift_y, right + shift_x, bot + shift_y],
                          "dx": ld.get("dx", 0) / 100.0, "dy": ld.get("dy", 0) / 100.0})
    # optional per-line nudges (in main-cap %)
    for ln in out_lines:
        for L in ln["letters"]:
            L["x"] += ln["dx"]; L["y"] += ln["dy"]
    return out_lines


def make_job(fi, title, style, out_psd, preview, ref, canvas, margin, name):
    cw, ch = canvas if isinstance(canvas, (tuple, list)) else (canvas, canvas)
    lines = layout(fi, title, style)
    styles = style.get("styles", {})
    # total extent in cap units (ink only) -> probe cap size so pass 1 sits inside the canvas
    l = min(L["ink"][0] for L in lines); r = max(L["ink"][2] for L in lines)
    t = min(L["ink"][1] for L in lines); b = max(L["ink"][3] for L in lines)
    w, h = r - l, b - t
    cap0 = min(220.0, (cw * 0.62) / max(w, 0.1), (ch * 0.62) / max(h, 0.1))
    ox, oy = cw / 2 / cap0 - (l + r) / 2, ch / 2 / cap0 - (t + b) / 2
    cx, cy = cw / 2 / cap0, ch / 2 / cap0   # title centre after the shift (main-cap units)
    fc = face_copy(style)
    jl, seed0 = [], int(style.get("seed", 7))
    for li, ln in enumerate(lines):
        st = styles[ln["styleName"]]
        for vi, L in enumerate(ln["letters"]):
            L["x"] += ox; L["y"] += oy
            wst = st
            if ln.get("words"):
                wst = styles.get(ln["words"][min(L["w"], len(ln["words"]) - 1)], st)
            sp = wst.get("sparkles")
            if sp and sp.get("enabled") is not False:
                L["sparkles"] = [dict(d, w=d["w"] * L["size"] * fi["cap"] / fi["upm"] ,
                                      h=d["h"] * L["size"] * fi["cap"] / fi["upm"])
                                 for d in sparkles_for(fi, L["ch"], sp, seed0 * 1000 + li * 100 + vi)]
                L["sparkleStyle"] = sparkle_style(sp)
        entry = {"name": ln["name"], "capRel": ln["capRel"], "z": ln["z"], "letters": ln["letters"],
                 "fill": hexc(st.get("fill", "#ffffff")),
                 "faceEffects": face_effects(st), "faceGroupEffects": depth_effects(st),
                 "lineEffects": line_effects(st), "gloss": st.get("gloss")}
        if fc is not None:
            entry["lineEffectsBase"] = line_effects(st, "base")
            entry["lineEffectsCopy"] = line_effects(st, "copy") + fc["effects"]
        if ln.get("words"):
            # per-word styles on one line: each word gets its own group in FACES with its own face, outline and extrude
            ws_list = []
            for wi, wname in enumerate(ln["wordNames"]):
                wsn = ln["words"][min(wi, len(ln["words"]) - 1)]
                ws = styles.get(wsn)
                if ws is None:
                    raise SystemExit(f"word style '{wsn}' not found in styles")
                outl = [{"type": "stroke", "size": s.get("size", 3), "color": hexc(s["color"]),
                         "opacity": s.get("opacity", 100), "position": s.get("position", "outside")}
                        for s in ws.get("outline", [])]
                ws_list.append({"name": wname, "faceEffects": face_effects(ws),
                                "groupEffects": outl + depth_effects(ws), "fill": hexc(ws.get("fill", "#ffffff"))})
            entry["words"] = ws_list
        pd = perspective_depth(st)
        if pd:
            # one vanishing point for the whole title (in SKI Summit both words share it): the title centre
            # plus an optional offset in % of the main cap
            van = pd.pop("vanish") or {}
            pd["vx"] = cx + van.get("x", 0) / 100.0
            pd["vy"] = cy + van.get("y", 0) / 100.0
            entry["persp"] = pd
        jl.append(entry)
    plate = dict(style.get("plate", {}))
    if "nested" not in plate and plate.get("strokes"):
        # a hard plate thickness (spread 100) must follow the RING, but a drop shadow skips its own group's
        # stroke: on a flat plate it shows as dark "feet" under each letter. Nesting puts the ring on an inner group.
        sh = plate.get("shadow")
        sh = sh if isinstance(sh, list) else [sh] if sh else []
        if any(x.get("spread", 0) >= 100 for x in sh):
            plate["nested"] = True
    job = {"title": title.replace("|", " "), "docName": name, "psFont": fi["ps"], "canvasW": cw, "canvasH": ch,
           "margin": margin, "capPx0": round(cap0, 2), "lines": jl,
           "plate": {"effects": plate_effects(plate), "body": plate_body(plate),
                     "rings": plate_rings(plate) if plate.get("nested") else None,
                     "edge": plate_edge(plate)},
           "faceCopy": fc is not None,
           "outPsd": out_psd.replace("\\", "/"), "previewPng": preview.replace("\\", "/") if preview else None,
           "reference": ref.replace("\\", "/") if ref else None, "closeDoc": False,
           "brand": BRAND}
    if style.get("maxCapPx"):
        job["maxCapPx"] = style["maxCapPx"]
    return job


# ----------------------------------------------------------------------------- image helpers
def load_style(arg):
    p = arg
    if not os.path.exists(p):
        cand = os.path.join(STYLES_DIR, arg if arg.endswith(".json") else arg + ".json")
        if os.path.exists(cand):
            p = cand
        else:
            raise SystemExit(f"style not found: {arg} (looked in {STYLES_DIR})")
    with open(p, encoding="utf-8") as f:
        return json.load(f)


def cmd_sample(a):
    from PIL import Image
    im = Image.open(a.image).convert("RGBA")
    print(json.dumps({"size": im.size}))
    for at in a.at or []:
        x, y = [int(v) for v in at.split(",")]
        r, g, b, al = im.getpixel((x, y))
        print(f"{x},{y}: #{r:02x}{g:02x}{b:02x} a={al}")
    if a.column is not None:
        x = a.column; last = None
        for y in range(im.height):
            r, g, b, al = im.getpixel((x, y))
            c = f"#{r:02x}{g:02x}{b:02x}"
            q = (r // 12, g // 12, b // 12)
            if q != last:
                print(f"y={y}: {c}")
                last = q
    if a.palette:
        small = im.convert("RGB").resize((min(300, im.width), int(im.height * min(300, im.width) / im.width)))
        pal = small.quantize(colors=a.palette, method=Image.Quantize.MEDIANCUT)
        counts = sorted(pal.getcolors(), reverse=True)
        p = pal.getpalette()
        for n, i in counts:
            print(f"#{p[i*3]:02x}{p[i*3+1]:02x}{p[i*3+2]:02x}  {100*n/(small.width*small.height):.1f}%")


def cmd_compare(a):
    from PIL import Image, ImageDraw
    ref = Image.open(a.ref).convert("RGBA")
    pre = Image.open(a.preview).convert("RGBA")
    bg = ref.convert("RGB").getpixel((2, 2))
    H = 512
    def fit(im):
        s = H / im.height
        return im.resize((max(1, int(im.width * s)), H), Image.LANCZOS)
    r2 = fit(ref)
    # trim preview to content for a fair side by side
    bb = pre.getbbox() or (0, 0, pre.width, pre.height)
    pad = 24
    p = pre.crop((max(0, bb[0] - pad), max(0, bb[1] - pad), min(pre.width, bb[2] + pad), min(pre.height, bb[3] + pad)))
    p2 = fit(p)
    W = r2.width + p2.width + 30
    out = Image.new("RGB", (W, H + 28), (40, 40, 40))
    out.paste(r2.convert("RGB"), (10, 24))
    back = Image.new("RGBA", p2.size, bg + (255,))
    back.alpha_composite(p2)
    out.paste(back.convert("RGB"), (20 + r2.width, 24))
    d = ImageDraw.Draw(out)
    d.text((10, 6), "reference", fill=(255, 255, 255)); d.text((20 + r2.width, 6), "TYPORAFT (on ref background colour)", fill=(255, 255, 255))
    o = a.out or os.path.splitext(a.preview)[0] + "_compare.png"
    out.save(o)
    print(json.dumps({"compare": o}))


def cmd_font(a):
    fi = font_info(a.font)
    used, new = install_font(a.font, fi)
    res = {"postscript": fi["ps"], "family": fi["family"], "installedAt": used, "newlyInstalled": new,
           "unitsPerEm": fi["upm"], "capHeight": fi["cap"]}
    if a.check_photoshop:
        res["photoshopSeesFont"] = ps_font_available(fi["ps"])
    print(json.dumps(res, indent=1))


def parse_canvas(v, ref):
    """1024 | 589x321 | ref (the reference image size, for titles made at their in-game size)."""
    v = str(v).lower().strip()
    if v == "ref":
        if not ref:
            raise SystemExit("--canvas ref needs --ref")
        from PIL import Image
        with Image.open(ref) as im:
            return im.size
    if "x" in v:
        w, h = v.split("x")
        return int(w), int(h)
    return int(v), int(v)


def cmd_build(a):
    fi = font_info(a.font)
    used, new = install_font(a.font, fi)
    style = load_style(a.style)
    name = a.name or a.title.replace("|", " ").strip().replace(" ", "_")
    out_dir = os.path.abspath(a.out or (os.path.dirname(os.path.abspath(a.ref)) if a.ref else os.getcwd()))
    os.makedirs(out_dir, exist_ok=True)
    work = os.path.join(out_dir, "_typoraft"); os.makedirs(work, exist_ok=True)
    out_psd = os.path.join(out_dir, name + ".psd")
    preview = os.path.join(work, name + "_preview.png")
    job = make_job(fi, a.title, style, out_psd, preview, os.path.abspath(a.ref) if a.ref else None,
                   parse_canvas(a.canvas or style.get("canvas") or "1024", a.ref), a.margin, name)
    job["closeDoc"] = a.close
    job_path = os.path.join(work, name + "_job.json")
    with open(job_path, "w", encoding="utf-8") as f:
        json.dump(job, f, indent=1)
    if new and not ps_font_available(fi["ps"]):
        raise SystemExit(json.dumps({"ok": False, "error": f"Font '{fi['ps']}' was just installed; Photoshop must be restarted to see it. Save your open work, restart Photoshop, then run the same command again."}))
    jsx = os.path.join(JSX_DIR, "build_title.jsx").replace("\\", "/")
    out = run_photoshop("var TR_JOB = '%s'; $.evalFile('%s');" % (job_path.replace("\\", "/"), jsx))
    try:
        res = json.loads(out.splitlines()[-1])
    except Exception:
        res = {"raw": out}
    res["job"] = job_path
    res["madeWith"] = BRAND
    if res.get("ok") and a.ref and preview and os.path.exists(preview):
        class C: pass
        c = C(); c.ref = a.ref; c.preview = preview; c.out = os.path.join(work, name + "_compare.png")
        import io, contextlib
        with contextlib.redirect_stdout(io.StringIO()):
            cmd_compare(c)
        res["compare"] = c.out
    print(json.dumps(res, indent=1))


def cmd_styles(a):
    for fn in sorted(os.listdir(STYLES_DIR)):
        if fn.endswith(".json"):
            with open(os.path.join(STYLES_DIR, fn), encoding="utf-8") as f:
                s = json.load(f)
            print(f"{fn[:-5]:24s} {s.get('description', '')}")


def cmd_install(a):
    dst = os.path.join(os.path.expanduser("~"), ".claude", "skills", "typoraft")
    if os.path.abspath(dst) == os.path.abspath(SKILL):
        print("already running from the installed copy"); return
    if os.path.exists(dst):
        import stat
        def _force(func, path, *_):  # git objects are read-only on Windows
            os.chmod(path, stat.S_IWRITE)
            func(path)
        shutil.rmtree(dst, onerror=_force)
    shutil.copytree(SKILL, dst, ignore=shutil.ignore_patterns("__pycache__", "_typoraft", "examples", "work", "*.psd", "*.psb",
                                                              ".git", ".gitignore"))
    print(json.dumps({"installed": dst}))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("font"); p.add_argument("--font", required=True); p.add_argument("--check-photoshop", action="store_true")
    p = sub.add_parser("sample"); p.add_argument("--image", required=True); p.add_argument("--at", nargs="*")
    p.add_argument("--column", type=int); p.add_argument("--palette", type=int, default=0)
    sub.add_parser("styles")
    sub.add_parser("install")
    p = sub.add_parser("build")
    p.add_argument("--font", required=True); p.add_argument("--title", required=True); p.add_argument("--style", required=True)
    p.add_argument("--ref"); p.add_argument("--out"); p.add_argument("--name")
    p.add_argument("--canvas", help="1024 (default), WxH e.g. 589x321, or ref = the reference image size")
    p.add_argument("--margin", type=int, default=64)
    p.add_argument("--close", action="store_true", help="close the document in Photoshop after saving")
    p = sub.add_parser("compare"); p.add_argument("--ref", required=True); p.add_argument("--preview", required=True); p.add_argument("--out")
    a = ap.parse_args()
    {"font": cmd_font, "sample": cmd_sample, "styles": cmd_styles, "install": cmd_install,
     "build": cmd_build, "compare": cmd_compare}[a.cmd](a)


if __name__ == "__main__":
    main()
