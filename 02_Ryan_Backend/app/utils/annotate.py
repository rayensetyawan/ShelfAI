"""Draw the real detection boxes on a COPY of the image and encode it as base64 JPEG."""

from __future__ import annotations

import base64
import colorsys
import io

from PIL import Image, ImageDraw, ImageFont

from app.schemas import RawDetection

MEDIA_TYPE = "image/jpeg"
MAX_SIDE = 1600  # the annotated copy is shrunk to this longest side (coordinates are NOT changed)
JPEG_QUALITY = 85


def color_for_class(class_id: int) -> tuple[int, int, int]:
    """A stable, bright colour for each class id (same id -> same colour every time)."""
    hue = (class_id * 0.618033988749895) % 1.0  # golden-ratio steps spread colours out
    r, g, b = colorsys.hsv_to_rgb(hue, 0.85, 0.95)
    return int(r * 255), int(g * 255), int(b * 255)


def _load_font(size: int) -> ImageFont.ImageFont | ImageFont.FreeTypeFont:
    for name in ("arial.ttf", "DejaVuSans.ttf"):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    return ImageFont.load_default(size=size)


def draw_detections(image: Image.Image, detections: list[RawDetection]) -> Image.Image:
    """Return a new image with boxes and labels. The input image is not changed."""
    width, height = image.size
    scale = min(1.0, MAX_SIDE / max(width, height))
    canvas = image.convert("RGB")
    if scale < 1.0:
        canvas = canvas.resize((round(width * scale), round(height * scale)), Image.LANCZOS)
    else:
        canvas = canvas.copy()

    draw = ImageDraw.Draw(canvas)
    line_width = max(2, round(max(canvas.size) / 400))
    font = _load_font(max(12, round(max(canvas.size) / 70)))

    for det in detections:
        color = color_for_class(det.class_id)
        # Scale the box only for drawing; the detection data itself stays in original pixels.
        x1, y1, x2, y2 = (v * scale for v in (det.bbox.x1, det.bbox.y1, det.bbox.x2, det.bbox.y2))
        draw.rectangle([x1, y1, x2, y2], outline=color, width=line_width)

        label = f"{det.class_name} {det.confidence:.2f}"
        left, top, right, bottom = draw.textbbox((0, 0), label, font=font)
        text_w, text_h = right - left, bottom - top
        pad = max(2, line_width)
        # Put the label above the box; if there is no room, put it inside at the top.
        label_top = y1 - text_h - 2 * pad
        if label_top < 0:
            label_top = y1
        draw.rectangle([x1, label_top, x1 + text_w + 2 * pad, label_top + text_h + 2 * pad], fill=color)
        # Choose black or white text depending on how bright the colour is.
        brightness = 0.299 * color[0] + 0.587 * color[1] + 0.114 * color[2]
        text_color = (0, 0, 0) if brightness > 140 else (255, 255, 255)
        draw.text((x1 + pad - left, label_top + pad - top), label, fill=text_color, font=font)

    return canvas


def encode_jpeg_bytes(image: Image.Image) -> bytes:
    """JPEG-encode an image and return the raw bytes."""
    buffer = io.BytesIO()
    image.save(buffer, format="JPEG", quality=JPEG_QUALITY)
    return buffer.getvalue()


def encode_jpeg_base64(image: Image.Image) -> str:
    """JPEG-encode and return base64 text WITHOUT any 'data:' prefix."""
    return base64.b64encode(encode_jpeg_bytes(image)).decode("ascii")


def annotate_to_base64(image: Image.Image, detections: list[RawDetection]) -> str:
    """Draw the detections and return the base64 JPEG string."""
    return encode_jpeg_base64(draw_detections(image, detections))
