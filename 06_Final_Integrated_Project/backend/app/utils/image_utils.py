"""Upload validation: turn an uploaded file into a clean RGB Pillow image.

Every kind of failure has its own small exception class, so main.py can map each one
to the right HTTP status code.
"""

from __future__ import annotations

import io
import warnings
from dataclasses import dataclass
from typing import BinaryIO

from PIL import Image, ImageOps, UnidentifiedImageError

from app.config import Settings

# Pillow format names we accept (matches the allowed content types JPEG and PNG).
_ALLOWED_PILLOW_FORMATS = {"JPEG", "PNG"}
_CHUNK_SIZE = 1024 * 1024  # read uploads 1 MB at a time


# ---------------------------------------------------------------------------
# Exceptions (one per failure type)
# ---------------------------------------------------------------------------
class ImageValidationError(Exception):
    """Base class for all upload problems. `code` is the short error code for the API."""

    code = "invalid_image"

    def __init__(self, message: str) -> None:
        super().__init__(message)
        self.message = message


class EmptyFileError(ImageValidationError):
    code = "empty_file"


class FileTooLargeError(ImageValidationError):
    code = "file_too_large"


class UnsupportedTypeError(ImageValidationError):
    code = "unsupported_media_type"


class InvalidImageError(ImageValidationError):
    code = "invalid_image"


class ImageTooSmallError(ImageValidationError):
    code = "image_too_small"


@dataclass
class LoadedImage:
    """A validated image ready for inference."""

    image: Image.Image  # RGB, EXIF orientation already applied
    width: int  # width AFTER the orientation fix
    height: int  # height AFTER the orientation fix
    size_bytes: int  # size of the uploaded file


# ---------------------------------------------------------------------------
# Steps
# ---------------------------------------------------------------------------
def read_limited(stream: BinaryIO, max_bytes: int) -> bytes:
    """Read a stream safely. Stops as soon as the data is bigger than `max_bytes`,
    so a huge upload never fills memory (we do not trust the Content-Length header)."""
    buffer = bytearray()
    while True:
        chunk = stream.read(_CHUNK_SIZE)
        if not chunk:
            break
        buffer.extend(chunk)
        if len(buffer) > max_bytes:
            raise FileTooLargeError(f"The file is larger than the {max_bytes // (1024 * 1024)} MB limit.")
    return bytes(buffer)


def validate_image_bytes(data: bytes, content_type: str | None, settings: Settings) -> LoadedImage:
    """Check the bytes and return a clean RGB image. Order of checks:
    1 empty, 2 size, 3 content type, 4 real image, 5 EXIF fix, 6 minimum size, 7 RGB."""
    # 1. Not empty
    if not data:
        raise EmptyFileError("The uploaded file is empty (0 bytes).")

    # 2. Size limit
    if len(data) > settings.max_upload_bytes:
        raise FileTooLargeError(f"The file is larger than the {settings.max_upload_mb} MB limit.")

    # 3. Declared content type (ignore parameters like "; charset=...")
    declared = (content_type or "").split(";")[0].strip().lower()
    if declared not in settings.allowed_content_types:
        allowed = ", ".join(settings.allowed_content_types)
        raise UnsupportedTypeError(f"Unsupported file type '{declared or 'unknown'}'. Allowed: {allowed}.")

    # 4. The bytes must really be an image. verify() checks the file but leaves the
    #    image unusable, so we open it a second time to actually load the pixels.
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            with Image.open(io.BytesIO(data)) as probe:
                probe.verify()
            image = Image.open(io.BytesIO(data))
            image.load()
    except UnidentifiedImageError:
        raise InvalidImageError("The file is not a valid image.") from None
    except (Image.DecompressionBombError, Image.DecompressionBombWarning):
        raise InvalidImageError("The image has too many pixels to process safely.") from None
    except Exception:  # corrupt/truncated data raises many different errors
        raise InvalidImageError("The image file is corrupt or cannot be read.") from None

    if image.format not in _ALLOWED_PILLOW_FORMATS:
        raise UnsupportedTypeError(f"Unsupported image format '{image.format}'. Only JPEG and PNG are allowed.")

    # 5. Phones often store photos rotated and add an EXIF "orientation" tag.
    #    exif_transpose rotates the pixels so the picture looks upright. We do this
    #    BEFORE detection, so the boxes match the image the user sees.
    image = ImageOps.exif_transpose(image)

    # 6. Minimum size (checked after the fix, because the fix can swap width/height)
    width, height = image.size
    if width < settings.min_image_width or height < settings.min_image_height:
        raise ImageTooSmallError(
            f"The image is too small ({width}x{height}). Minimum is "
            f"{settings.min_image_width}x{settings.min_image_height} pixels."
        )

    # 7. Convert to plain RGB. Transparent PNGs are placed on a white background
    #    (a plain convert would turn transparent areas black).
    if image.mode in ("RGBA", "LA") or (image.mode == "P" and "transparency" in image.info):
        rgba = image.convert("RGBA")
        background = Image.new("RGB", rgba.size, (255, 255, 255))
        background.paste(rgba, mask=rgba.getchannel("A"))
        image = background
    else:
        image = image.convert("RGB")

    return LoadedImage(image=image, width=width, height=height, size_bytes=len(data))


def load_upload(stream: BinaryIO, content_type: str | None, settings: Settings) -> LoadedImage:
    """Read an uploaded file safely and validate it. This is what main.py calls."""
    data = read_limited(stream, settings.max_upload_bytes)
    return validate_image_bytes(data, content_type, settings)
