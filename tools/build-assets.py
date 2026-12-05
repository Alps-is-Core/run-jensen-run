#!/usr/bin/env python3
"""Shrink the ChatGPT originals in art/ into small game assets in assets/.
Sprites: 384 px tall WebP (alpha). Fronts: 420 px tall. Run: python3 tools/build-assets.py"""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
def shrink(src, dst, h, q=82):
    im = Image.open(src).convert("RGBA")
    bbox = im.getchannel("A").point(lambda a: 255 if a > 8 else 0).getbbox()
    if bbox and "frames" not in str(src):   # keep frame canvases identical so feet stay aligned
        im = im.crop(bbox)
    w = round(im.width * h / im.height)
    dst.parent.mkdir(parents=True, exist_ok=True)
    im.resize((w, h), Image.LANCZOS).save(dst, "WEBP", quality=q, method=6)
    return dst.stat().st_size

total = 0
for f in sorted((ROOT / "art/frames").glob("*.webp")):
    total += shrink(f, ROOT / "assets/sprites" / f.name, 384)
for f in sorted((ROOT / "art/fronts").glob("*.webp")):
    total += shrink(f, ROOT / "assets/fronts" / f.name, 420)
for f in sorted((ROOT / "art/anim").glob("*.webp")):
    total += shrink(f, ROOT / "assets/anim" / f.name, 400)
for f in sorted((ROOT / "art/scenes").glob("*.webp")):
    im = Image.open(f).convert("RGB")
    im.thumbnail((960, 960))
    dst = ROOT / "assets/scenes" / f.name
    dst.parent.mkdir(parents=True, exist_ok=True)
    im.save(dst, "WEBP", quality=78, method=6)
    total += dst.stat().st_size
for f in sorted((ROOT / "art/sky").glob("*.webp")):
    im = Image.open(f).convert("RGB")
    im.thumbnail((2048, 2048))
    dst = ROOT / "assets/sky" / f.name
    dst.parent.mkdir(parents=True, exist_ok=True)
    im.save(dst, "WEBP", quality=74, method=6)
    total += dst.stat().st_size
# ChatGPT's second run step is nearly identical to the first, so mirror step A
# (swaps the legs) for everyone whose outfit is symmetric. Liz keeps her pair so
# the gavel stays in her right hand.
from PIL import ImageOps
for n in ["jensen", "trump", "elon", "ace", "boss"]:
    if not (ROOT / f"assets/sprites/{n}-runA.webp").exists(): continue
    a = Image.open(ROOT / f"assets/sprites/{n}-runA.webp")
    ImageOps.mirror(a).save(ROOT / f"assets/sprites/{n}-runB.webp", "WEBP", quality=82, method=6)
print(f"assets: {total/1024:.0f} KB")
