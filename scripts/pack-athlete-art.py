"""Pack transparent illustrated sprite templates. Requires Pillow, NumPy and SciPy."""

import argparse
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import binary_dilation, find_objects, label


FORMATS = {
    "backs": (3, 4, 144, .37),
    "keepers": (2, 4, 192, .295),
    "keeper-stance": (2, 4, 192, .402),
    "football-contact": (3, 2, 144, .32),
    "reception-sequences": (4, 4, 192, (.41, .51, .49, .47)),
    "contact-sequences": (4, 4, 192, (.41, .43, .43, .38)),
    "defense-sequences": (4, 4, 192, (.43, .43, .45, .42)),
    "movement-sequences": (4, 4, 192, (.43, .43, .44, .46)),
}
CELL_HEIGHT = 144
FEET = 132


def pack(source, output, spec, reception=False):
    rows, columns, cell_width, scales = spec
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
        scale = scales[row] if isinstance(scales, tuple) else scales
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
            # In the rebound sequence the raised hands and both feet leave the floor together.
            lift = (0, 8, 9, 0)[col] if reception and row == 0 else 5 if reception and row == 1 and col == 2 else 0
            y = FEET - round((ys.stop - top) * scale) - lift
            a, b, c, d = sprite.getchannel("A").getbbox()
            if x + a < 0 or x + c > cell_width or y + b < 0 or y + d > CELL_HEIGHT:
                raise ValueError(f"Athlete in row {row + 1}, column {col + 1} exceeds its cell")
            atlas.alpha_composite(sprite, (col * cell_width + x, row * CELL_HEIGHT + y))

    atlas.save(output, "WEBP", quality=86, alpha_quality=91, method=6)


def pack_portraits(source, output, rows=3, columns=3):
    sheet = Image.open(source).convert("RGBA")
    atlas = Image.new("RGBA", (128 * columns, 128 * rows))
    for row in range(rows):
        for col in range(columns):
            cell = sheet.crop((col * sheet.width // columns, row * sheet.height // rows,
                               (col + 1) * sheet.width // columns, (row + 1) * sheet.height // rows))
            pixels = np.array(cell)
            labels, _ = label(pixels[:, :, 3] > 92)
            sizes = np.bincount(labels.ravel())
            sizes[0] = 0
            main = labels == sizes.argmax()
            if max(sizes) < 2000:
                raise ValueError(f"Missing portrait in row {row + 1}, column {col + 1}")
            pixels[~binary_dilation(main, iterations=2), 3] = 0
            cell = Image.fromarray(pixels)
            bounds = cell.getbbox()
            if not bounds or bounds[0] == 0 or bounds[1] == 0 or bounds[2] == cell.width or bounds[3] == cell.height:
                raise ValueError(f"Portrait in row {row + 1}, column {col + 1} exceeds its cell")
            sprite = cell.crop(bounds)
            sprite.thumbnail((124, 123), Image.Resampling.LANCZOS)
            atlas.alpha_composite(sprite, (col * 128 + (128 - sprite.width) // 2, (row + 1) * 128 - sprite.height))
    atlas.save(output, "WEBP", quality=87, alpha_quality=94, method=6)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("atlas", choices=[*FORMATS, "portraits", "career-portraits"])
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    if args.atlas == "portraits":
        pack_portraits(args.source, args.output)
    elif args.atlas == "career-portraits":
        pack_portraits(args.source, args.output, rows=3, columns=4)
    else:
        pack(args.source, args.output, FORMATS[args.atlas], reception=args.atlas == "reception-sequences")
