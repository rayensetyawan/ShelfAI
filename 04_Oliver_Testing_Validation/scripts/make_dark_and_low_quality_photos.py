# make_dark_and_low_quality_photos.py
# We had no real dark or low-quality photos, so this makes them from the normal team photos.
#   low_light/   : 35 % brightness, darker shadows, grain
#   low_quality/ : 800 px on the longest side, JPEG quality 25
#
# Run: python scripts/make_dark_and_low_quality_photos.py

import common
import photo_effects

normal_folder = common.TEAM_PHOTOS / "normal"
low_light_folder = common.TEAM_PHOTOS / "low_light"
low_quality_folder = common.TEAM_PHOTOS / "low_quality"
low_light_folder.mkdir(parents=True, exist_ok=True)
low_quality_folder.mkdir(parents=True, exist_ok=True)

for photo_file in common.list_photos(normal_folder):
    photo = common.open_photo(photo_file)
    photo_effects.team_low_light(photo).save(low_light_folder / (photo_file.stem + ".jpg"), quality=88)
    photo_effects.team_low_quality_size(photo).save(low_quality_folder / (photo_file.stem + ".jpg"), quality=25)
    print("made", photo_file.stem)
