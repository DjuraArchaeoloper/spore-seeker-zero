"""Builds the app icon set and splash from a real WILD creature (docs/parity/*-web.png, the web renderer at 900 px)
and the habitat plates (assets/habitats). Outputs into assets/images/.

  icon.png                     1024, full square icon (legacy / store)
  android-icon-foreground.png  1024, the creature sticker inside the adaptive-icon safe zone, transparent
  android-icon-background.png  1024, the habitat plate crop
  android-icon-monochrome.png  1024, white creature silhouette (themed icons)
  splash-icon.png              1024, the creature sticker + SPØR WILD wordmark inside the Android 12 splash circle
  favicon.png                  64

Run from apps/wild-mobile:  python scripts/make-icon.py [creature] [habitat]   (defaults: ZEC storm, the most readable at 48 px)
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

CREATURE = sys.argv[1] if len(sys.argv) > 1 else "ZEC"
HABITAT = sys.argv[2] if len(sys.argv) > 2 else "storm"
OUT = Path(sys.argv[3]) if len(sys.argv) > 3 else Path("assets/images")
OUT.mkdir(parents=True, exist_ok=True)
S = 1024


def cutout(path: Path) -> Image.Image:
    """The creature with the white page removed: flood-fill near-white from the borders (so white parts inside the
    creature, like teeth, stay), then a soft edge."""
    img = Image.open(path).convert("RGB")
    rgb = np.asarray(img).astype(np.int16)
    whiteish = (rgb.min(axis=2) > 236).astype(np.uint8) * 255
    mask = Image.fromarray(whiteish, "L").copy()  # fromarray shares a read-only buffer: flood fill needs its own
    seeds = [(0, 0), (img.width - 1, 0), (0, img.height - 1), (img.width - 1, img.height - 1)]
    for seed in seeds:
        ImageDraw.floodfill(mask, seed, 128)
    background = (np.asarray(mask) == 128)
    alpha = Image.fromarray(np.where(background, 0, 255).astype(np.uint8), "L").filter(ImageFilter.GaussianBlur(0.8))
    out = img.convert("RGBA")
    out.putalpha(alpha)
    return out.crop(out.getbbox())


def sticker(creature: Image.Image, size: int, border: int) -> Image.Image:
    """Scale into a size x size box and add the album's white die-cut edge plus a soft shadow."""
    c = creature.copy()
    c.thumbnail((size - 4 * border, size - 4 * border), Image.LANCZOS)
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    x, y = (size - c.width) // 2, (size - c.height) // 2
    a = Image.new("L", (size, size), 0)
    a.paste(c.getchannel("A"), (x, y))
    edge = a.filter(ImageFilter.MaxFilter(border * 2 + 1)).filter(ImageFilter.GaussianBlur(1.2))
    shadow = edge.filter(ImageFilter.GaussianBlur(border * 1.4)).point(lambda v: int(v * 0.45))
    canvas.paste((20, 12, 4, 255), (0, int(border * 0.9)), shadow)
    canvas.paste((255, 255, 255, 255), (0, 0), edge)
    canvas.alpha_composite(c, (x, y))
    return canvas


def plate(habitat: str) -> Image.Image:
    p = Image.open(f"assets/habitats/{habitat}.webp").convert("RGB")
    box = (0, 760, 720, 1480)  # the lit middle of the plate
    bg = p.crop(box).resize((S, S), Image.LANCZOS).filter(ImageFilter.GaussianBlur(3))
    # Vignette + a soft key light from the upper left.
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32) / S
    vignette = np.clip(1.15 - ((xx - 0.5) ** 2 + (yy - 0.5) ** 2) * 1.8, 0.35, 1.0)
    light = 1 + 0.35 * np.exp(-(((xx - 0.25) ** 2 + (yy - 0.2) ** 2) / 0.08))
    arr = np.asarray(bg).astype(np.float32) * (vignette * light)[..., None]
    return Image.fromarray(arr.clip(0, 255).astype(np.uint8), "RGB")


creature = cutout(Path(f"docs/parity/{CREATURE}-web.png"))
background = plate(HABITAT)

# Adaptive icon: the foreground's safe zone is the centre 66% (676 px); keep the sticker inside ~620 px.
fg = Image.new("RGBA", (S, S), (0, 0, 0, 0))
st = sticker(creature, 640, 14)
fg.alpha_composite(st, ((S - 640) // 2, (S - 640) // 2 + 10))
fg.save(OUT / "android-icon-foreground.png")
background.save(OUT / "android-icon-background.png")

mono = Image.new("RGBA", (S, S), (0, 0, 0, 0))
silhouette = Image.new("RGBA", st.size, (255, 255, 255, 255))
silhouette.putalpha(st.getchannel("A").point(lambda v: 255 if v > 40 else 0))
mono.alpha_composite(silhouette, ((S - 640) // 2, (S - 640) // 2 + 10))
mono.save(OUT / "android-icon-monochrome.png")

# Full square icon: a bigger sticker (legacy launchers show the whole square, rounded).
full = background.convert("RGBA")
big = sticker(creature, 860, 18)
full.alpha_composite(big, ((S - 860) // 2, (S - 860) // 2 + 14))
full.convert("RGB").save(OUT / "icon.png")
full.convert("RGB").resize((64, 64), Image.LANCZOS).save(OUT / "favicon.png")

# Splash: Android 12+ shows the image masked to a circle of ~2/3 the image; keep everything inside it.
splash = Image.new("RGBA", (S, S), (0, 0, 0, 0))
sp = sticker(creature, 470, 12)
splash.alpha_composite(sp, ((S - 470) // 2, 250))
draw = ImageDraw.Draw(splash)
font = ImageFont.truetype("assets/fonts/Baloo2_800ExtraBold.ttf", 96)
draw.text((S / 2 + 3, 742 + 5), "SPØR WILD", font=font, fill=(0, 0, 0, 120), anchor="mm")
draw.text((S / 2, 742), "SPØR WILD", font=font, fill=(255, 255, 255, 255), anchor="mm")
splash.save(OUT / "splash-icon.png")
print("icon set written for", CREATURE, "on", HABITAT, "->", OUT)
