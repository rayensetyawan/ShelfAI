"""Build a runnable snapshot of the four ShelfAI modules in this folder.

Run from any working directory with a Python interpreter. Existing unrelated
files are left alone; only the named source files below are refreshed.
"""

from pathlib import Path
from shutil import copy2


FINAL = Path(__file__).resolve().parent
ROOT = FINAL.parent


def copy_files(source: Path, destination: Path, names: tuple[str, ...]) -> None:
    destination.mkdir(parents=True, exist_ok=True)
    for name in names:
        origin = source / name
        if not origin.is_file():
            raise FileNotFoundError(origin)
        copy2(origin, destination / name)


def copy_python_tree(source: Path, destination: Path) -> None:
    for origin in source.rglob("*.py"):
        if "tests" in origin.relative_to(source).parts:
            continue
        target = destination / origin.relative_to(source)
        target.parent.mkdir(parents=True, exist_ok=True)
        copy2(origin, target)


def main() -> None:
    backend = ROOT / "02_Ryan_Backend"
    analytics = ROOT / "03_Bryan_Analytics_Engine"
    mobile = ROOT / "05_Joshua_Mobile_Application" / "src"

    copy_python_tree(backend / "app", FINAL / "backend" / "app")
    copy_files(backend, FINAL / "backend", ("requirements.txt", ".env.example", "run_server.ps1"))
    copy_files(backend / "models", FINAL / "backend" / "models", ("best.pt", "sku_catalog.json", "model_settings.json"))
    copy_files(backend / "tests" / "assets", FINAL / "backend" / "samples", ("IMG_6422.jpg",))

    copy_python_tree(analytics, FINAL / "analytics")
    copy_files(analytics / "sku_mapping", FINAL / "analytics" / "sku_mapping", ("sku_catalog.json",))

    copy_files(mobile, FINAL / "mobile" / "src", (
        "index.html", "app.js", "logic.js", "styles.css", "motion.bundle.js",
    ))
    print("ShelfAI final snapshot assembled in", FINAL)


if __name__ == "__main__":
    main()
