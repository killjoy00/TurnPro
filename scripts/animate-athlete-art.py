"""Bake articulated strides from the checked-in Turn Pro illustration atlases."""

from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates

ART = Path(__file__).resolve().parents[1] / "src" / "art"
CELL = 144
FEET = 131
OUTPUT_HEIGHT = 108
PHASES = 12
# Width of the source action cell, then profile stride, free-foot lift, and hip bounce.
SPORTS = {
    "basketball": (144, 9, 10, 3.8),
    "soccer": (144, 11, 11, 3.2),
    "hockey": (240, 14, 5, 2.6),
    "football": (144, 12, 9, 3.3),
}


def ease(start, end, value):
    t = np.clip((value - start) / (end - start), 0, 1)
    return t * t * (3 - 2 * t)


def warp(source, cycle, profile, depth):
    """Move each leg against the other, with a planted contact and a quieter head."""
    pixels = np.asarray(source, dtype=np.float32) / 255
    width, height = source.size
    y, x = np.mgrid[:height, :width]
    alpha = pixels[:, :, 3]
    # Estimate the two-foot axis from the source silhouette, outside the stick area.
    foot_x = np.where((alpha > .55) & (y >= 112) & (abs(x - width / 2) <= 42))[1]
    split = (foot_x.min() + foot_x.max()) / 2 if foot_x.size else width / 2
    leg = np.tanh((x - split) / (8 if depth else 13))
    stride, lift, bounce = profile
    flex = np.sin(cycle)
    contact = np.cos(cycle)
    phase = np.sin(2 * cycle)
    lower = ease(74, 127, y)
    knees = ease(69, 95, y) * (1 - ease(101, 131, y))
    arms = ease(25, 48, y) * (1 - ease(61, 86, y))
    hips = ease(16, 70, y) * (1 - ease(80, 114, y))
    # Near the switch between authored keys the two feet pass closer to the hips.
    # The hit point is fixed. All deformation happens inside the illustration.
    dx = stride * (.48 if depth else 1) * (leg * contact * lower + .38 * flex * knees)
    dx -= stride * .31 * flex * arms * leg
    dx += flex * (1.8 if depth else 1.2) * hips
    airborne = np.maximum(0, leg * flex)
    dy = -lift * (.83 if depth else 1) * airborne * lower
    dy -= bounce * (abs(contact) - .35) * (1 - ease(74, FEET, y))
    dy += phase * arms * 2.0 * leg
    if depth:
        dx -= 6 * airborne * leg * lower
        dy -= 3 * airborne * lower
        # Alternate the arm swing in the depth views, against the lifted foot.
        dy -= 4.5 * np.maximum(0, -leg * flex) * arms
    if width > CELL:
        # Put the extra-width stick under the hands, rather than under the leg rig.
        stick = ease(34, 57, x - width / 2)
        dx = dx * (1 - stick) + stick * flex * 2.3
        dy = dy * (1 - stick) + stick * phase * 1.8
    premultiplied = pixels.copy()
    premultiplied[:, :, :3] *= alpha[:, :, None]
    result = np.stack([map_coordinates(layer, (y - dy, x - dx), order=1, mode="constant")
                       for layer in premultiplied.transpose(2, 0, 1)], axis=2)
    result[:, :, :3] /= np.maximum(result[:, :, 3:4], 1e-5)
    return Image.fromarray(np.uint8(np.clip(result * 255, 0, 255)))


def tile(image, width, col, row):
    return image.crop((col * width, row * CELL, (col + 1) * width, (row + 1) * CELL))


def generate(sport, column, spec, ready, backs):
    width, *profile = spec
    actions = Image.open(ART / f"{sport}.webp").convert("RGBA")
    # Use equal-width cells within an atlas. Depth poses retain the same ground origin
    # as the wider side illustration for hockey.
    output_width = width * OUTPUT_HEIGHT // CELL
    result = Image.new("RGBA", (output_width * PHASES, OUTPUT_HEIGHT * 9))
    for view in range(3):
        for row in range(3):
            for phase in range(PHASES):
                cycle = 2 * np.pi * phase / PHASES
                if view == 0:
                    # Exchange the keys while the legs cross, during the short contact transition.
                    source = tile(actions, width, int(3 <= phase < 9), row)
                else:
                    stance = tile(ready if view == 1 else backs, CELL, column, row)
                    source = Image.new("RGBA", (width, CELL))
                    source.paste(stance, ((width - CELL) // 2, 0))
                frame = warp(source, cycle, profile, view != 0)
                result.paste(frame.resize((output_width, OUTPUT_HEIGHT), Image.Resampling.LANCZOS),
                             (phase * output_width, (view * 3 + row) * OUTPUT_HEIGHT))
    result.save(ART / f"{sport}-motion.webp", quality=80, alpha_quality=91, method=6, exact=True)


def generate_keepers():
    source = Image.open(ART / "keepers.webp").convert("RGBA")
    width = 192
    output_width = width * OUTPUT_HEIGHT // CELL
    result = Image.new("RGBA", (output_width * PHASES, OUTPUT_HEIGHT * 4))
    for row in range(2):
        for view, col in enumerate((0, 3)):
            stance = tile(source, width, col, row)
            for phase in range(PHASES):
                frame = warp(stance, 2 * np.pi * phase / PHASES, (7, 5 if row == 0 else 3, 2), True)
                result.paste(frame.resize((output_width, OUTPUT_HEIGHT), Image.Resampling.LANCZOS),
                             (phase * output_width, (view * 2 + row) * OUTPUT_HEIGHT))
    result.save(ART / "keepers-motion.webp", quality=80, alpha_quality=91, method=6, exact=True)


if __name__ == "__main__":
    front = Image.open(ART / "ready.webp").convert("RGBA")
    rear = Image.open(ART / "backs.webp").convert("RGBA")
    for column, (sport, spec) in enumerate(SPORTS.items()):
        generate(sport, column, spec, front, rear)
    generate_keepers()
