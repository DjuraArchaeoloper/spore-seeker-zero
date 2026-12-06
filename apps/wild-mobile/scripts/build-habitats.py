"""Bakes the four habitat scenes for the app from the web prototype's painted plates (apps/wild/public/habitats).

For each habitat: the 720x960 mobile plate is extended upward to 720x1600 (the Seeker's ~9:20) with a hazy fade
built from its own top band, colour-graded per habitat, and saved as WebP. The matching foreground cutout
(*-mobile-front.webp, 480x640) is scaled to the plate, graded the same way and saved with alpha.

Grades (docs/design/POLISH.md): Hatchery bright and warm, Fossil Reef golden and ancient (the source is crimson),
Storm Belt electric and moody, Quiet Deep cool and hushed.

Run from apps/wild-mobile:  python scripts/build-habitats.py
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

SOURCE = Path("../wild/public/habitats")
TARGET = Path("assets/habitats")
W, H, PLATE_H = 720, 1600, 960

GRADES = {
    # hue shift (degrees), saturation, brightness, contrast, (r, g, b) multipliers; haze = the top colour, after grading
    "shoals": dict(hue=-4, sat=1.08, bright=1.10, contrast=1.04, tint=(1.04, 1.02, 0.94), haze=(190, 240, 228)),
    "reef": dict(hue=38, sat=0.84, bright=1.22, contrast=1.02, tint=(1.04, 1.02, 0.76), haze=(214, 178, 112)),
    "storm": dict(hue=-6, sat=1.18, bright=0.92, contrast=1.14, tint=(0.98, 0.92, 1.12), haze=(46, 26, 88)),
    "deep": dict(hue=4, sat=0.95, bright=0.86, contrast=1.08, tint=(0.88, 0.98, 1.10), haze=(8, 24, 52)),
}


def grade(img: Image.Image, g: dict) -> Image.Image:
    rgba = np.asarray(img.convert("RGBA")).astype(np.float32) / 255.0
    rgb, alpha = rgba[..., :3], rgba[..., 3:]
    hsv = np.asarray(Image.fromarray((rgb * 255).astype(np.uint8)).convert("HSV")).astype(np.float32)
    hsv[..., 0] = (hsv[..., 0] + g["hue"] * 255 / 360) % 255
    hsv[..., 1] = np.clip(hsv[..., 1] * g["sat"], 0, 255)
    rgb = np.asarray(Image.fromarray(hsv.astype(np.uint8), "HSV").convert("RGB")).astype(np.float32) / 255.0
    rgb = (rgb - 0.5) * g["contrast"] + 0.5
    rgb = rgb * g["bright"] * np.array(g["tint"], dtype=np.float32)
    out = np.concatenate([np.clip(rgb, 0, 1), alpha], axis=-1)
    return Image.fromarray((out * 255).astype(np.uint8), "RGBA")


TARGET.mkdir(parents=True, exist_ok=True)
for name, g in GRADES.items():
    plate = grade(Image.open(SOURCE / f"{name}-mobile.webp"), g).convert("RGB")
    canvas = Image.new("RGB", (W, H))
    top = H - PLATE_H
    # The upper extension: a smooth vertical ramp from the haze colour (final colour space) down to the graded plate's
    # top colour, taken from its brighter pixels so a dark rock at the edge doesn't grey the water.
    px = np.asarray(plate.crop((0, 0, W, 24))).reshape(-1, 3).astype(np.float32)
    luma = px @ np.array([0.3, 0.59, 0.11], dtype=np.float32)
    rows = px[luma >= np.percentile(luma, 45)].mean(axis=0)
    t = np.clip(np.arange(top + 160, dtype=np.float32) / top, 0, 1)[:, None, None] ** 1.4
    ramp = np.array(g["haze"], dtype=np.float32)[None, None, :] * (1 - t) + rows[None, None, :] * t
    # A little grain so the ramp doesn't band on an 8-bit display.
    ramp = np.repeat(ramp, W, axis=1) + np.random.default_rng(7).normal(0, 1.6, (top + 160, W, 1))
    band = Image.fromarray(ramp.clip(0, 255).astype(np.uint8), "RGB")
    canvas.paste(band, (0, 0))
    blend = Image.linear_gradient("L").resize((W, 200))
    canvas.paste(Image.composite(plate.crop((0, 0, W, 200)), band.crop((0, top - 40, W, top + 160)), blend), (0, top))
    canvas.paste(plate.crop((0, 200, W, PLATE_H)), (0, top + 200))
    canvas.save(TARGET / f"{name}.webp", "WEBP", quality=86, method=6)

    front = Image.open(SOURCE / f"{name}-mobile-front.webp").convert("RGBA").resize((W, PLATE_H), Image.LANCZOS)
    full = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    full.paste(front, (0, top), front)
    # Keep only the bottom part that has content, to save memory.
    bbox = full.getbbox()
    cropped = grade(full.crop((0, bbox[1], W, H)), g)
    cropped.save(TARGET / f"{name}-front.webp", "WEBP", quality=88, method=6)
    print(name, "front from y", bbox[1])

sizes = sum(p.stat().st_size for p in TARGET.glob("*.webp"))
print(f"{len(list(TARGET.glob('*.webp')))} files, {sizes / 1e3:.0f} kB")
