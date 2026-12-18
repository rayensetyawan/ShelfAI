# test_2_app.py
# Tests the whole app: a photo goes in through the API (like from Joshua's phone app),
# the YOLO model finds products, Bryan's engine counts them, and the answer comes back.
#
# "phone" is set up in conftest.py. phone.post("/analyze", ...) sends a photo to the app.

import io
import time

from PIL import Image

import common


def send(phone, photo_bytes, file_type="image/jpeg", threshold=None):
    # Send a photo to /analyze and return the response
    params = {"conf": threshold} if threshold is not None else None
    return phone.post("/analyze", files={"file": ("shelf.jpg", photo_bytes, file_type)}, params=params)


def grey_photo(width=1280, height=720):
    # An empty grey photo (no products), as JPEG bytes
    buffer = io.BytesIO()
    Image.new("RGB", (width, height), (230, 230, 230)).save(buffer, format="JPEG")
    return buffer.getvalue()


def counts_add_up(answer):
    # The numbers in an answer must agree with each other
    total = answer["summary"]["total_facings"]
    product_total = sum(p["count"] for p in answer["sku_counts"])
    brand_total = sum(b["facing_count"] for b in answer["brand_distribution"])
    return product_total == total and brand_total == total


def test_app_is_running_with_bryans_engine(phone):
    health = phone.get("/health").json()
    assert health["status"] == "ok"
    assert health["model_loaded"] is True
    assert health["analytics_engine"] == "bryan"


def test_model_and_catalog_have_the_same_43_products(phone):
    # If these didn't match, products would get the wrong brand
    classes = phone.get("/classes").json()
    assert classes["class_check_ok"] is True
    assert classes["model_class_count"] == 43
    assert classes["catalog_class_count"] == 43


def test_real_photos_give_a_correct_answer(phone):
    for photo in common.list_photos(common.LABELLED_PHOTOS):
        response = send(phone, photo.read_bytes())
        assert response.status_code == 200
        answer = response.json()
        assert answer["analytics_source"] == "bryan"
        assert counts_add_up(answer)


def test_same_photo_twice_gives_same_answer(phone):
    photo = common.list_photos(common.LABELLED_PHOTOS)[0].read_bytes()
    first = send(phone, photo).json()
    second = send(phone, photo).json()
    assert first["summary"] == second["summary"]
    assert first["brand_distribution"] == second["brand_distribution"]


def test_higher_threshold_never_finds_more_products(phone):
    # A stricter threshold can only remove boxes, never add them
    photo = common.list_photos(common.LABELLED_PHOTOS)[0].read_bytes()
    totals = []
    for threshold in [0.25, 0.35, 0.5, 0.7, 0.9]:
        totals.append(send(phone, photo, threshold=threshold).json()["summary"]["total_facings"])
    assert totals == sorted(totals, reverse=True)


def test_empty_shelf_gives_zero(phone):
    answer = send(phone, grey_photo()).json()
    assert answer["summary"]["total_facings"] == 0


def test_answer_comes_back_in_under_5_seconds(phone):
    for photo in common.list_photos(common.LABELLED_PHOTOS):
        start = time.time()
        send(phone, photo.read_bytes())
        assert time.time() - start < 5


def test_empty_file_is_rejected(phone):
    assert send(phone, b"").status_code == 400


def test_file_that_is_not_a_photo_is_rejected(phone):
    assert send(phone, b"this is just text").status_code == 400


def test_iphone_heic_photo_is_rejected(phone):
    # One of the team's own iPhone photos. The backend only takes JPEG and PNG,
    # so Joshua's app must convert photos to JPEG first (ISSUE-12)
    heic = common.TEAM_PHOTOS / "heic_originals" / "003.HEIC"
    assert send(phone, heic.read_bytes(), file_type="image/heic").status_code == 415


def test_photo_over_10mb_is_rejected(phone):
    too_big = b"0" * (10 * 1024 * 1024 + 1)
    assert send(phone, too_big).status_code == 413
