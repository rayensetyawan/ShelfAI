# photo_effects.py
# Functions that make a photo worse on purpose: darker, blurry, noisy, covered, tilted...
# Used by check_3_bad_photos.py, make_dark_and_low_quality_photos.py and the tests.
#
# Every effect takes a photo and returns the changed photo.
# Every value (45 % brightness, 4 px blur, ...) is written next to the effect.

import io
import math

import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter


def dark(photo):              # dim aisle: 45 % brightness
    return ImageEnhance.Brightness(photo).enhance(0.45)


def overexposed(photo):       # flash or strong light: 170 % brightness
    return ImageEnhance.Brightness(photo).enhance(1.7)


def low_contrast(photo):      # glare / haze: 45 % contrast
    return ImageEnhance.Contrast(photo).enhance(0.45)


def warm_light(photo):        # yellow supermarket light: more red, less blue
    pixels = np.asarray(photo).astype(np.float32) * np.array([1.08, 1.0, 0.72], dtype=np.float32)
    return Image.fromarray(np.clip(pixels, 0, 255).astype(np.uint8))


def small_blur(photo):        # slightly out of focus: blur of 0.1 % of the photo size (4 px on a 4000 px photo)
    return photo.filter(ImageFilter.GaussianBlur(radius=max(1, round(max(photo.size) * 0.001))))


def strong_blur(photo):       # shaky hand: blur of 0.4 % of the photo size (16 px on a 4000 px photo)
    return photo.filter(ImageFilter.GaussianBlur(radius=max(2, round(max(photo.size) * 0.004))))


def noise(photo):             # grainy phone photo
    random = np.random.default_rng(0)  # fixed seed, so the result is the same every run
    pixels = np.asarray(photo).astype(np.int16) + random.normal(0, 25, (photo.height, photo.width, 1)).astype(np.int16)
    return Image.fromarray(np.clip(pixels, 0, 255).astype(np.uint8))


def low_resolution(photo):    # small photo: 640 px on the longest side
    scale = 640 / max(photo.size)
    return photo.resize((round(photo.width * scale), round(photo.height * scale)), Image.BILINEAR)


def heavy_jpeg(photo):        # very compressed photo: JPEG quality 15
    return jpeg(photo, 15)


def resized_2000px(photo):    # what we suggest Joshua's app does: 2000 px, JPEG quality 85
    if max(photo.size) > 2000:
        scale = 2000 / max(photo.size)
        photo = photo.resize((round(photo.width * scale), round(photo.height * scale)), Image.LANCZOS)
    return jpeg(photo, 85)


def tilted(photo):            # phone not held straight: 5 degrees
    return photo.rotate(5, resample=Image.BILINEAR, expand=False, fillcolor=(128, 128, 128))


def covered(photo, hand_boxes):
    # Something in front of the shelf: a grey block over the right 40 % of every 2nd product
    photo = photo.copy()
    pen = ImageDraw.Draw(photo)
    for box in hand_boxes[::2]:
        width = box["x2"] - box["x1"]
        pen.rectangle([box["x2"] - 0.4 * width, box["y1"], box["x2"], box["y2"]], fill=(128, 128, 128))
    return photo


def jpeg(photo, quality):
    # Save as JPEG in memory and open it again (this is how compression damage happens)
    buffer = io.BytesIO()
    photo.save(buffer, format="JPEG", quality=quality)
    return Image.open(io.BytesIO(buffer.getvalue())).convert("RGB")


# The effects used for the team photo sets (make_dark_and_low_quality_photos.py)
def team_low_light(photo):    # 35 % brightness, darker shadows, sensor grain
    pixels = np.asarray(photo).astype(np.float32) / 255.0
    pixels = (pixels ** 1.4) * 0.35
    random = np.random.default_rng(1)
    pixels = pixels * 255.0 + random.normal(0, 8, (photo.height, photo.width, 1))
    return Image.fromarray(np.clip(pixels, 0, 255).astype(np.uint8))


def team_low_quality_size(photo):  # 800 px on the longest side (then saved as JPEG quality 25)
    scale = min(1.0, 800 / max(photo.size))
    return photo.resize((round(photo.width * scale), round(photo.height * scale)), Image.BILINEAR)


# ---------------------------------------------------------------
# Moving the hand-drawn boxes so they still fit the changed photo
# ---------------------------------------------------------------
def move_boxes(boxes, old_photo, new_photo, effect_name):
    # Most effects keep every pixel in place, so the boxes stay the same.
    # Effects that change the size scale the boxes. "tilted" rotates them.
    moved = []
    scale_x = new_photo.width / old_photo.width
    scale_y = new_photo.height / old_photo.height
    for box in boxes:
        if effect_name == "tilted":
            moved.append(rotate_box(box, old_photo, 5))
        else:
            moved.append({"name": box["name"], "conf": 1.0, "x1": box["x1"] * scale_x, "y1": box["y1"] * scale_y,
                          "x2": box["x2"] * scale_x, "y2": box["y2"] * scale_y})
    return moved


def rotate_box(box, photo, degrees):
    # Turn the 4 corners of the box around the middle of the photo, then take the
    # smallest straight box that holds all 4 corners
    cx, cy = photo.width / 2, photo.height / 2
    angle = math.radians(degrees)
    xs, ys = [], []
    for x, y in ((box["x1"], box["y1"]), (box["x2"], box["y1"]), (box["x1"], box["y2"]), (box["x2"], box["y2"])):
        dx, dy = x - cx, y - cy
        xs.append(cx + dx * math.cos(angle) + dy * math.sin(angle))
        ys.append(cy - dx * math.sin(angle) + dy * math.cos(angle))
    return {"name": box["name"], "conf": 1.0, "x1": max(0, min(xs)), "y1": max(0, min(ys)),
            "x2": min(photo.width, max(xs)), "y2": min(photo.height, max(ys))}


# All effects in one list, in the order they appear in the results
EFFECTS = {
    "original": lambda photo: photo.copy(),
    "warm_light": warm_light,
    "heavy_jpeg": heavy_jpeg,
    "resized_2000px": resized_2000px,
    "tilted": tilted,
    "overexposed": overexposed,
    "low_resolution": low_resolution,
    "low_contrast": low_contrast,
    "noise": noise,
    "dark": dark,
    "small_blur": small_blur,
    "strong_blur": strong_blur,
}
