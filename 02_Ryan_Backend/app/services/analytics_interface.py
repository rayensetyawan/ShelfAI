"""The contract between the backend and an analytics engine.

What goes IN  : `inference` (Contract B) = image width, height and the list of REAL raw detections
                (class_id, class_name, confidence, pixel bbox), the `settings`, and the confidence
                threshold that was used for this request.
What comes OUT: an `AuditReport` = summary (total facings, unique SKUs, threshold used), sku_counts,
                brand_distribution (SOS) and the enriched `detections` list (Contract C analytics part).
"""

from __future__ import annotations

from pathlib import Path
from threading import Lock
from typing import Protocol, runtime_checkable

from app.config import Settings
from app.schemas import AuditReport, InferenceResult


class AnalyticsError(Exception):
    """The analytics engine failed (or is configured wrongly)."""


@runtime_checkable
class AnalyticsEngine(Protocol):
    """Any analytics engine must look like this (a `name` and one `analyze` method)."""

    name: str  # short label shown in the API as `analytics_source`, e.g. "bryan"

    def analyze(
        self, inference: InferenceResult, settings: Settings, confidence_threshold: float
    ) -> AuditReport:
        """Turn raw detections into facings, SKU counts and brand SOS.

        Must handle empty detections without crashing (total_facings 0, empty lists).
        """
        ...


# Bryan's engine is created once and then shared by every request. BryanEngine remembers the first
# catalog it reads, so the key is the catalog path: a different catalog gets its own engine.
_shared_engines: dict[Path, AnalyticsEngine] = {}
_engine_lock = Lock()  # requests run in worker threads


def _get_bryan_engine(settings: Settings) -> AnalyticsEngine:
    key = Path(settings.sku_catalog_path)
    with _engine_lock:
        if key not in _shared_engines:
            import sys

            project_dir = Path(__file__).resolve().parents[3]
            bryan_dir = next(
                (path for path in (project_dir / "analytics", project_dir / "03_Bryan_Analytics_Engine") if path.is_dir()),
                project_dir / "analytics",
            )
            if str(bryan_dir) not in sys.path:
                sys.path.insert(0, str(bryan_dir))

            try:
                from analytics_engine import BryanEngine  # type: ignore[import-not-found]

                _shared_engines[key] = BryanEngine()
            except Exception as exc:  # a failure is not remembered, so the next call tries again
                raise AnalyticsError(f"Could not load Bryan's analytics engine: {type(exc).__name__}: {exc}") from exc
        return _shared_engines[key]


def check_analytics_engine(settings: Settings) -> str | None:
    """Return None if the configured engine works, otherwise the reason it does not.

    It loads the engine and analyses an empty shelf, which also reads the SKU catalog."""
    try:
        engine = get_analytics_engine(settings)
        engine.analyze(InferenceResult(width=1, height=1, detections=[]), settings, settings.conf)
    except AnalyticsError as exc:
        return str(exc)
    except Exception as exc:
        return f"{type(exc).__name__}: {exc}"
    return None


def get_analytics_engine(settings: Settings) -> AnalyticsEngine:
    """Return the configured analytics engine.

    The choice comes from the setting `analytics_engine` (env var SHELFAI_ANALYTICS_ENGINE).
    """
    name = settings.analytics_engine
    if name == "temporary_standin":
        from app.services.analytics_standin import get_standin_engine

        return get_standin_engine()

    if name == "bryan":
        return _get_bryan_engine(settings)

    raise AnalyticsError(f"Unknown analytics engine '{name}'.")
