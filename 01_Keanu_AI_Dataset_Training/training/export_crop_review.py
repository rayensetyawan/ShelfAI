"""Export a human-review queue for provisional crops without approving labels."""

import csv

from build_new_crop_trial import TRIAL, selected_crops


def main() -> None:
    crops = selected_crops()
    output = TRIAL / "human_review_queue.csv"
    if output.exists():
        raise FileExistsError(f"Refusing to overwrite review decisions: {output}")
    fields = [
        "sheet_index", "source_image", "proposal_id", "x1", "y1", "x2", "y2",
        "provisional_sku_key", "human_decision", "corrected_sku_key", "reviewer_note",
    ]
    with output.open("w", newline="", encoding="utf-8-sig") as file:
        writer = csv.DictWriter(file, fieldnames=fields)
        writer.writeheader()
        for index, crop in enumerate(crops, 1):
            x1, y1, x2, y2 = crop["xyxy"]
            writer.writerow({
                "sheet_index": index,
                "source_image": crop["image"],
                "proposal_id": crop["proposal_id"],
                "x1": x1, "y1": y1, "x2": x2, "y2": y2,
                "provisional_sku_key": crop["sku_key"],
                "human_decision": "", "corrected_sku_key": "", "reviewer_note": "",
            })
    print(f"Exported {len(crops)} provisional crops: {output}")


if __name__ == "__main__":
    main()
