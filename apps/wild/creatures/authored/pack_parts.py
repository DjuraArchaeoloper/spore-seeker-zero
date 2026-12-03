"""Pack reviewed 2×2 RGBA source sheets into the authored pilot's WebP components.

Name each input <family>-a.png, <family>-b.png, or <family>-part.png.
The three torso cells are upper left, upper right, and lower left.
"""
import argparse
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent
SHEETS = {
    "bell-a": ("bell-core-0", "bell-core-1", "bell-core-2", "bell-collar"),
    "bell-b": ("bell-core-3", "bell-core-4", "bell-core-5", "bell-frill"),
    "bell-part": tuple(f"bell-tendril-{i}" for i in range(4)),
    "angler-a": ("angler-core-0", "angler-core-1", "angler-core-2", "angler-dorsal-0"),
    "angler-b": ("angler-core-3", "angler-core-4", "angler-core-5", "angler-dorsal-1"),
    "angler-part": ("angler-lure-0", "angler-lure-1", "angler-tail-0", "angler-tail-1"),
    "walker-a": ("walker-core-0", "walker-core-1", "walker-core-2", "walker-feeler-0"),
    "walker-b": ("walker-core-3", "walker-core-4", "walker-core-5", "walker-feeler-1"),
    "walker-part": ("walker-upper-0", "walker-claw-0", "walker-upper-1", "walker-claw-1"),
}


def pack(image, name, cell):
    alpha = image.getchannel("A")
    bounds = alpha.point(lambda value: 255 if value >= 36 else 0).getbbox()
    if not bounds or bounds[2] - bounds[0] < 18 or bounds[3] - bounds[1] < 22:
        raise ValueError(f"{name} has no usable artwork in cell {cell + 1}")
    left, top, right, bottom = bounds
    image.putalpha(alpha.point(lambda value: 0 if value < 12 else value))
    image = image.crop((max(0, left - 4), max(0, top - 4),
                        min(image.width, right + 4), min(image.height, bottom + 4)))
    image.thumbnail((572, 572), Image.Resampling.LANCZOS)
    padded = Image.new("RGBA", (image.width + 8, image.height + 8))
    padded.alpha_composite(image, (4, 4))
    target = ROOT / "assets" / f"{name}.webp"
    temporary = target.with_suffix(".tmp")
    padded.save(temporary, "WEBP", quality=91, method=5)
    temporary.replace(target)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, help="directory of the nine reviewed RGBA sheets")
    args = parser.parse_args()
    (ROOT / "assets").mkdir(exist_ok=True)

    imports = []
    entries = []
    for sheet, names in SHEETS.items():
        with Image.open(args.source / f"{sheet}.png") as source:
            image = source.convert("RGBA")
        if image.getchannel("A").getextrema()[0] != 0:
            raise ValueError(f"{sheet} must have transparent gutters")
        for i, name in enumerate(names):
            row, column = divmod(i, 2)
            bounds = (column * image.width // 2, row * image.height // 2,
                      (column + 1) * image.width // 2, (row + 1) * image.height // 2)
            pack(image.crop(bounds), name, i)
            alias = name.replace("-", "_")
            imports.append(f'import {alias} from "./assets/{name}.webp";')
            entries.append(f'  "{name}": {alias},')

    registry = "\n".join(imports) + "\n\nexport const components = {\n" + "\n".join(entries) + "\n};\n"
    (ROOT / "components.ts").write_text(registry, encoding="utf-8")


if __name__ == "__main__":
    main()
