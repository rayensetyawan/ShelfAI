"""Train an isolated candidate with verified-looking new-store crops only."""

import hashlib

from rebuild import OUT, ROOT, SequentialPool, read, signature


TRIAL = OUT / "new_crops_v1"


def main() -> None:
    assert read(OUT / "manifest.json")["annotation_signature"] == signature()
    selected = read(TRIAL / "selected_crops.json")
    assert len(selected) >= 80
    assert all("12.30.24 AM (2)" not in item["image"] for item in selected)
    provenance = read(TRIAL / "augmentation_sources.json")
    assert len(provenance) == 16
    assert {(p["image"], p["proposal_id"]) for r in provenance for p in r["sources"]} == {
        (p["image"], p["proposal_id"]) for p in selected
    }

    import torch
    from ultralytics import YOLO
    from ultralytics.data import dataset

    assert torch.cuda.is_available()
    torch.set_num_threads(4)
    dataset.ThreadPool = SequentialPool
    base = OUT / "runs" / "seed2026_800" / "weights" / "best.pt"
    run = TRIAL / "runs" / "new_store_crops_800"
    assert base.is_file() and not run.exists()
    model = YOLO(str(base))
    model.train(
        data=str(TRIAL / "data" / "data.yaml"),
        epochs=30, patience=10, imgsz=800, batch=2, device=0,
        workers=0, project=str(TRIAL / "runs"), name=run.name,
        seed=20261217, fliplr=0, flipud=0, degrees=3, scale=0.15,
        mosaic=0.1, close_mosaic=5, plots=False, amp=False,
        optimizer="AdamW", lr0=0.0003, cos_lr=True,
        exist_ok=False,
    )
    best = run / "weights" / "best.pt"
    print("Trial checkpoint:", best)
    print("SHA-256:", hashlib.sha256(best.read_bytes()).hexdigest())
    print("Active backend weights were not changed.")


if __name__ == "__main__":
    main()
