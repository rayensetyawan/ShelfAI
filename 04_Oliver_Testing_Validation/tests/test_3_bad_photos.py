# test_3_bad_photos.py
# The app must keep working (no crash, numbers still add up) when the photo is bad.
# How ACCURATE the AI stays is measured by scripts/check_3_bad_photos.py, not here.

import io

from PIL import Image

import common
import photo_effects


def send_photo(phone, photo):
    # Turn a photo into JPEG bytes and send it to /analyze
    buffer = io.BytesIO()
    photo.save(buffer, format="JPEG", quality=92)
    return phone.post("/analyze", files={"file": ("shelf.jpg", buffer.getvalue(), "image/jpeg")})


def shelf_photo():
    # The Honey Stars + Milo photo
    return common.open_photo(common.list_photos(common.LABELLED_PHOTOS)[0])


def works(response):
    # The app answered (200) and its numbers add up
    if response.status_code != 200:
        return False
    answer = response.json()
    total = answer["summary"]["total_facings"]
    return sum(b["facing_count"] for b in answer["brand_distribution"]) == total


def test_dark_photo(phone):
    assert works(send_photo(phone, photo_effects.dark(shelf_photo())))


def test_blurry_photo(phone):
    assert works(send_photo(phone, photo_effects.strong_blur(shelf_photo())))


def test_noisy_photo(phone):
    assert works(send_photo(phone, photo_effects.noise(shelf_photo())))


def test_low_quality_photo(phone):
    assert works(send_photo(phone, photo_effects.low_resolution(shelf_photo())))


def test_tilted_photo(phone):
    assert works(send_photo(phone, photo_effects.tilted(shelf_photo())))


def test_covered_photo(phone):
    photo = shelf_photo()
    hand = common.read_hand_boxes(common.GROUND_TRUTH / "labels" / "IMG_20261203_194659.txt", photo.width, photo.height)
    assert works(send_photo(phone, photo_effects.covered(photo, hand)))


def test_sideways_phone_photo(phone):
    # Phones often save photos sideways with a "rotate me" tag. The app must turn it upright.
    photo = shelf_photo().resize((1897, 497))
    sideways = photo.rotate(90, expand=True)
    tag = Image.Exif()
    tag[0x0112] = 8  # the "rotate" tag
    buffer = io.BytesIO()
    sideways.save(buffer, format="JPEG", exif=tag)
    answer = phone.post("/analyze", files={"file": ("shelf.jpg", buffer.getvalue(), "image/jpeg")}).json()
    assert (answer["image_width"], answer["image_height"]) == (1897, 497)


def test_tiny_photo(phone):
    assert works(send_photo(phone, Image.new("RGB", (32, 32), (200, 180, 160))))
