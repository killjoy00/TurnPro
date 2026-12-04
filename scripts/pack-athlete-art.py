"""Pack transparent illustrated sprite templates. Requires Pillow, NumPy and SciPy."""

import argparse
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import binary_dilation, find_objects, label


FORMATS = {
    "backs": (3, 4, 144, .37),
    "keepers": (2, 4, 192, .295),
    "football-contact": (3, 2, 144, .32),
}
CELL_HEIGHT = 144
FEET = 132


def pack(source, output, spec):
    rows, columns, cell_width, scale = spec
    pixels = np.array(Image.open(source).convert("RGBA"))
    height, width, _ = pixels.shape
    labels, _ = label(pixels[:, :, 3] > 80)
    sizes = np.bincount(labels.ravel())
    figures = [(index, box) for index, box in enumerate(find_objects(labels), start=1)
               if box and sizes[index] > 2000]
    if len(figures) != rows * columns:
        raise ValueError(f"Expected {rows * columns} separated athletes, found {len(figures)}")
    figures.sort(key=lambda item: (item[1][0].start + item[1][0].stop) / 2)
    atlas = Image.new("RGBA", (cell_width * columns, CELL_HEIGHT * rows))

    for row in range(rows):
        group = figures[row * columns:(row + 1) * columns]
        group.sort(key=lambda item: item[1][1].start)
        for col, (index, (ys, xs)) in enumerate(group):
            top = max(0, ys.start - 3)
            left = max(0, xs.start - 3)
            crop = np.s_[top:min(height, ys.stop + 3), left:min(width, xs.stop + 3)]
            raw = pixels[crop].copy()
            main = labels[crop] == index
            raw[~binary_dilation(main, iterations=2), 3] = 0

            # Anchor on the torso rather than an extended limb or stick.
            low, high = (round(raw.shape[0] * fraction) for fraction in (.45, .67))
            center = np.median(np.nonzero(main[low:high])[1])
            sprite = Image.fromarray(raw).resize((round(raw.shape[1] * scale), round(raw.shape[0] * scale)),
                                                  Image.Resampling.LANCZOS)
            x = round(cell_width / 2 - center * scale)
            y = FEET - round((ys.stop - top) * scale)
            a, b, c, d = sprite.getchannel("A").getbbox()
            if x + a < 0 or x + c > cell_width or y + b < 0 or y + d > CELL_HEIGHT:
                raise ValueError(f"Athlete in row {row + 1}, column {col + 1} exceeds its cell")
            atlas.alpha_composite(sprite, (col * cell_width + x, row * CELL_HEIGHT + y))

    atlas.save(output, "WEBP", quality=86, alpha_quality=91, method=6)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("atlas", choices=FORMATS)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    pack(args.source, args.output, FORMATS[args.atlas])
