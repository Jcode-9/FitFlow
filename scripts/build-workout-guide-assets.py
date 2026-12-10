"""Build local exercise previews and crisp animations from all three source frames.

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
            frames.append(image.convert("RGBA"))
    frames[0].save(output / f"{slug}-poster.webp", "WEBP", lossless=True, method=6)

    # GIF supports only one transparent palette entry. Compositing the PNGs onto
    # the modal background preserves their antialiased edges without white halos.
    background = (19, 26, 22)  # palette.surface in src/constants/app-theme.ts
    sequence = []
    for frame in (frames[0], frames[1], frames[2], frames[1]):
        canvas = Image.new("RGBA", frame.size, background + (255,))
        canvas.alpha_composite(frame)
        sequence.append(canvas.convert("RGB").quantize(colors=256))
    sequence[0].save(
        output / f"{slug}.gif", "GIF", save_all=True,
        append_images=sequence[1:], duration=[300, 240, 300, 240],
        loop=0, disposal=2, optimize=False,
    )

print(f"Generated {len(manifest)} previews and {len(manifest)} GIFs in {output}")
