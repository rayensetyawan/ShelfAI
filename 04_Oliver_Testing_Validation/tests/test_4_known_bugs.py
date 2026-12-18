# test_4_known_bugs.py
# One test for each main bug in validation_report/bug_log.md.
#
# Only the still failing identity target is marked xfail. The resolved integration,
# analytics-default, blur, and portable-YAML checks are ordinary regression tests.

import re

import pytest

import common
import photo_effects
from check_6_final_folder import try_layout


@pytest.mark.xfail(reason="BUG-01: the model gives most products the wrong name")
def test_bug01_at_least_80_percent_right_names(model):
    for photo_file in common.list_photos(common.LABELLED_PHOTOS):
        photo = common.open_photo(photo_file)
        hand = common.read_hand_boxes(common.GROUND_TRUTH / "labels" / (photo_file.stem + ".txt"), photo.width, photo.height)
        ai = common.run_model(model, photo)
        correct = len(common.match(ai, hand, same_name_needed=True)[0])
        assert correct / len(hand) >= 0.8, photo_file.name + ": only " + str(correct) + " of " + str(len(hand))


def test_bug10_small_blur_keeps_80_percent(model):
    found = total = 0
    for photo_file in common.list_photos(common.LABELLED_PHOTOS):
        photo = common.open_photo(photo_file)
        hand = common.read_hand_boxes(common.GROUND_TRUTH / "labels" / (photo_file.stem + ".txt"), photo.width, photo.height)
        ai = common.run_model(model, photo_effects.small_blur(photo))
        found += len(common.match(ai, hand, same_name_needed=False)[0])
        total += len(hand)
    assert found / total >= 0.8, "found " + str(found) + " of " + str(total)


def test_bug02_final_folder_works():
    assert try_layout(final_layout=True)["analyze_status"] == 200


def test_bug04_bryans_engine_is_the_default():
    from app.config import Settings
    assert Settings.model_fields["analytics_engine"].default == "bryan"


def test_bug05_data_yaml_has_no_laptop_path():
    yaml_files = list((common.SHELFAI_FOLDER / "01_Keanu_AI_Dataset_Training").rglob("data.yaml"))
    if not yaml_files:
        pytest.skip("Keanu's folder is not here")
    for file in yaml_files:
        text = file.read_text(encoding="utf-8")
        assert not re.search(r"^path:\s*[A-Za-z]:\\", text, re.MULTILINE), str(file)
