"""Build local, offline exercise previews and animations from Workout Guide PNG frames.

Usage: PYTHONPATH=<Pillow directory> python scripts/build-workout-guide-assets.py <cloned repo>
The upstream visual assets are CC BY-SA 4.0; see THIRD_PARTY_NOTICES.md.
"""

import json
import sys
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parents[1]
source = Path(sys.argv[1]) / "packages" / "workout-guide"
manifest = json.loads((source / "manifest.json").read_text(encoding="utf-8"))
output = root / "assets" / "images" / "exercises"
output.mkdir(parents=True, exist_ok=True)

for exercise in manifest:
    slug = exercise["slug"]
    frames = []
    for index in (1, 2, 3):
        path = source / "assets" / slug / f"frame-{index}.png"
        with Image.open(path) as image:
            frame = image.convert("RGBA")
            frame.thumbnail((320, 320), Image.Resampling.LANCZOS)
            frames.append(frame.copy())
    frames[0].save(output / f"{slug}.webp", "WEBP", lossless=True, method=6)
    sequence = [frames[0], frames[1], frames[2], frames[1]]
    sequence[0].save(
        output / f"{slug}.gif", "GIF", save_all=True,
        append_images=sequence[1:], duration=[300, 240, 300, 240],
        loop=0, disposal=2, optimize=True, transparency=0,
    )

print(f"Generated {len(manifest)} previews and {len(manifest)} GIFs in {output}")
