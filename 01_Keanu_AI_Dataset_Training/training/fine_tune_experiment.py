"""Isolated low-learning-rate trial on the frozen, previously reviewed train split."""

import argparse
import hashlib
from pathlib import Path

from rebuild import OUT, ROOT, read, signature


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--epochs", type=int, default=20)
    args = parser.parse_args()
    manifest = read(OUT / "manifest.json")
    assert manifest["annotation_signature"] == signature(), "Frozen annotations changed"

    import torch
    from ultralytics import YOLO
    from ultralytics.data import dataset
    from rebuild import SequentialPool

    assert torch.cuda.is_available(), "CUDA is required for this trial"
    torch.set_num_threads(4)
    dataset.ThreadPool = SequentialPool
    base = OUT / "runs" / "seed2026_800" / "weights" / "best.pt"
    assert base.is_file(), "Selected checkpoint is missing"
    run_name = "finetune_low_lr_800"
    run = OUT / "runs" / run_name
    if (run / "weights" / "last.pt").exists():
        raise RuntimeError(f"Existing trial at {run}; inspect it before starting a new one")
    model = YOLO(str(base))
    model.train(
        data=str(OUT / "data" / "data.yaml"),
        epochs=args.epochs, patience=8, imgsz=800, batch=2, device=0,
        workers=0, project=str(OUT / "runs"), name=run_name,
        seed=123, fliplr=0, flipud=0, degrees=3, scale=0.15,
        mosaic=0.1, close_mosaic=5, plots=False, amp=False,
        optimizer="AdamW", lr0=0.0001, cos_lr=True,
        exist_ok=False,
    )
    best = run / "weights" / "best.pt"
    print("Trial checkpoint:", best)
    print("SHA-256:", hashlib.sha256(best.read_bytes()).hexdigest())
    print("Active backend weights were not changed.")


if __name__ == "__main__":
    main()
