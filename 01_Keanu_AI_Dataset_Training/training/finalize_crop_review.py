"""Record the user's explicit acceptance of the 86 provisional crop labels."""

import csv
import hashlib
import json
from datetime import datetime, timezone

from build_new_crop_trial import TRIAL, selected_crops


def main() -> None:
    queue = TRIAL / "human_review_queue.csv"
    confirmation = TRIAL / "human_review_confirmation.json"
    if confirmation.exists():
        raise FileExistsError(f"Review was already finalized: {confirmation}")

    with queue.open(newline="", encoding="utf-8-sig") as file:
        reader = csv.DictReader(file)
        fields = reader.fieldnames
        rows = list(reader)
    crops = selected_crops()
    assert len(rows) == len(crops) == 86
    for number, (row, crop) in enumerate(zip(rows, crops), 1):
        assert row["sheet_index"] == str(number)
        assert row["source_image"] == crop["image"]
        assert row["proposal_id"] == str(crop["proposal_id"])
        assert row["provisional_sku_key"] == crop["sku_key"]
        assert row["human_decision"] == ""
        assert row["corrected_sku_key"] == ""
        assert row["reviewer_note"] == ""
        row["human_decision"] = "accept"

    with queue.open("w", newline="", encoding="utf-8-sig") as file:
        writer = csv.DictWriter(file, fieldnames=fields)
        writer.writeheader()
        writer.writerows(rows)
    record = {
        "review_status": "user_accepted_all_selected_crops",
        "accepted_count": len(rows),
        "source_photo_count": len({row["source_image"] for row in rows}),
        "confirmation_utc": datetime.now(timezone.utc).isoformat(),
        "user_statement": "i already check, accept it and finalized",
        "scope": "Selected crop identities and crop boxes only; not complete shelf annotations or independent model accuracy.",
        "review_queue_sha256": hashlib.sha256(queue.read_bytes()).hexdigest(),
        "contact_sheet_sha256": hashlib.sha256((TRIAL / "crop_review.jpg").read_bytes()).hexdigest(),
    }
    confirmation.write_text(json.dumps(record, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(record, indent=2))


if __name__ == "__main__":
    main()
