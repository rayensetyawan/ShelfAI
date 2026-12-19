"""FastAPI application: /health, /detect, /analyze and /analyze/image."""

from __future__ import annotations

import logging
import time
from contextlib import asynccontextmanager
from dataclasses import dataclass
from pathlib import Path
from typing import Annotated

from fastapi import Depends, FastAPI, File, Query, Request, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from PIL import Image
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.config import Settings, get_settings
from app.schemas import (
    AnalyzeResponse,
    ClassesResponse,
    DetectResponse,
    ErrorResponse,
    HealthResponse,
    InferenceResult,
)
from app.services.analytics_interface import (
    AnalyticsEngine,
    AnalyticsError,
    check_analytics_engine,
    get_analytics_engine,
)
from app.services.inference import InferenceError, ModelNotLoadedError, YoloDetector
from app.utils import annotate
from app.utils.image_utils import (
    EmptyFileError,
    FileTooLargeError,
    ImageTooSmallError,
    ImageValidationError,
    InvalidImageError,
    LoadedImage,
    UnsupportedTypeError,
    load_upload,
)

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
logger = logging.getLogger("shelfai.api")

# Which HTTP status each upload problem returns
STATUS_BY_ERROR: dict[type[ImageValidationError], int] = {
    EmptyFileError: 400,
    InvalidImageError: 400,
    ImageTooSmallError: 400,
    FileTooLargeError: 413,
    UnsupportedTypeError: 415,
}


def error_response(status: int, code: str, message: str) -> JSONResponse:
    """Every error in the API uses this one shape: {"error": ..., "message": ...}."""
    return JSONResponse(status_code=status, content=ErrorResponse(error=code, message=message).model_dump())


# ---------------------------------------------------------------------------
# Startup / shutdown: create the detector ONCE, then warm it up
# ---------------------------------------------------------------------------
@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    app.state.detector = None
    app.state.load_error = None
    app.state.warmup_done = False
    app.state.warmup_ms = None
    try:
        app.state.detector = YoloDetector(settings)
        logger.info("Model loaded: %s", settings.weights_path.name)
    except Exception as exc:  # do not crash the server; /health will report it
        app.state.load_error = str(exc)
        logger.error("Model failed to load: %s", exc)

    if app.state.detector is not None and settings.warmup_on_startup:
        try:
            seconds = app.state.detector.warmup()
            app.state.warmup_done = True
            app.state.warmup_ms = int(seconds * 1000)
            logger.info("Warm-up finished in %d ms", app.state.warmup_ms)
        except Exception as exc:  # warm-up is only an optimisation: keep the server running
            logger.warning("Warm-up failed (server keeps running): %s", exc)

    # Load the shared analytics engine now, so a problem shows in the log before the first request.
    analytics_error = check_analytics_engine(settings)
    if analytics_error is None:
        logger.info("Analytics engine ready: %s", settings.analytics_engine)
    else:  # do not crash the server; /health will report it
        logger.error("Analytics engine is not working: %s", analytics_error)

    yield
    app.state.detector = None  # shutdown: release the model


_openapi_errors = {
    400: {"model": ErrorResponse, "description": "Empty, invalid or too small image"},
    413: {"model": ErrorResponse, "description": "File too large"},
    415: {"model": ErrorResponse, "description": "Unsupported file type"},
    422: {"model": ErrorResponse, "description": "Invalid request parameters"},
    500: {"model": ErrorResponse, "description": "Inference or analytics failure"},
    503: {"model": ErrorResponse, "description": "Model not loaded"},
}

app = FastAPI(
    title="ShelfAI Backend",
    description=(
        "Upload a cereal shelf photo and get real YOLO detections plus an annotated image. "
        "/analyze adds facing counts and Share of Shelf from the configured analytics engine."
    ),
    version="0.3.0",
    lifespan=lifespan,
)

_settings = get_settings()


@app.middleware("http")
async def reject_oversized_requests(request: Request, call_next):
    """First line of defence: if the Content-Length header already says the request is too big,
    answer 413 at once, before reading the body. (A client can lie or leave the header out, so
    the chunked size check in image_utils.read_limited is the second line of defence.)
    Added BEFORE the CORS middleware so that CORS stays the outermost layer."""
    if request.method in ("POST", "PUT", "PATCH"):
        header = request.headers.get("content-length")
        if header and header.isdigit():
            settings = get_settings()
            if int(header) > settings.max_request_bytes:
                logger.warning("Rejected early: Content-Length=%s > %d", header, settings.max_request_bytes)
                return error_response(
                    413,
                    "file_too_large",
                    f"The request is larger than the {settings.max_upload_mb} MB upload limit.",
                )
    return await call_next(request)

app.add_middleware(
    CORSMiddleware,
    allow_origins=_settings.cors_allow_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------------------------------------------------------------------------
# Error handlers (all return the same ErrorResponse shape)
# ---------------------------------------------------------------------------
@app.exception_handler(ImageValidationError)
async def handle_image_error(request: Request, exc: ImageValidationError) -> JSONResponse:
    return error_response(STATUS_BY_ERROR.get(type(exc), 400), exc.code, exc.message)


@app.exception_handler(ModelNotLoadedError)
async def handle_model_not_loaded(request: Request, exc: ModelNotLoadedError) -> JSONResponse:
    return error_response(503, "model_not_loaded", "The detection model is not available.")


@app.exception_handler(InferenceError)
async def handle_inference_error(request: Request, exc: InferenceError) -> JSONResponse:
    return error_response(500, "inference_failed", "Detection failed while processing the image.")


@app.exception_handler(AnalyticsError)
async def handle_analytics_error(request: Request, exc: AnalyticsError) -> JSONResponse:
    logger.error("Analytics engine failed: %s", exc)
    return error_response(500, "analytics_failure", "The analytics engine failed to process the detections.")


@app.exception_handler(RequestValidationError)
async def handle_validation_error(request: Request, exc: RequestValidationError) -> JSONResponse:
    first = exc.errors()[0] if exc.errors() else {}
    where = ".".join(str(p) for p in first.get("loc", []) if p != "body")
    message = f"Invalid request: {where}: {first.get('msg', 'invalid value')}" if where else "Invalid request."
    return error_response(422, "invalid_request", message)


@app.exception_handler(StarletteHTTPException)
async def handle_http_error(request: Request, exc: StarletteHTTPException) -> JSONResponse:
    return error_response(exc.status_code, f"http_{exc.status_code}", str(exc.detail))


@app.exception_handler(Exception)
async def handle_unexpected(request: Request, exc: Exception) -> JSONResponse:
    logger.exception("Unexpected error")  # the traceback goes to the log, never to the client
    return error_response(500, "internal_error", "An unexpected error happened on the server.")


# ---------------------------------------------------------------------------
# Dependencies
# ---------------------------------------------------------------------------
def analytics_engine_dep(settings: Annotated[Settings, Depends(get_settings)]) -> AnalyticsEngine:
    """Gives the endpoint its analytics engine. Tests can replace this with a fake engine
    (app.dependency_overrides) to prove that a different engine can be plugged in."""
    return get_analytics_engine(settings)


# ---------------------------------------------------------------------------
# Shared pipeline: validate upload -> run model -> draw annotated image
# ---------------------------------------------------------------------------
@dataclass
class PipelineOutput:
    loaded: LoadedImage
    result: InferenceResult
    conf_used: float
    iou_used: float
    annotated: Image.Image


def run_pipeline(
    request: Request, file: UploadFile, settings: Settings, conf: float | None, iou: float | None
) -> PipelineOutput:
    """The steps that /detect, /analyze and /analyze/image all share."""
    detector: YoloDetector | None = request.app.state.detector
    if detector is None:
        raise ModelNotLoadedError(request.app.state.load_error or "model not loaded")

    loaded = load_upload(file.file, file.content_type, settings)
    conf_used = detector.default_conf if conf is None else conf
    iou_used = detector.default_iou if iou is None else iou

    result = detector.detect(loaded.image, conf=conf_used, iou=iou_used)
    annotated = annotate.draw_detections(loaded.image, result.detections)
    return PipelineOutput(loaded, result, conf_used, iou_used, annotated)


def log_request(path: str, file: UploadFile, out: PipelineOutput, started: float) -> int:
    elapsed_ms = int((time.perf_counter() - started) * 1000)
    logger.info(
        "POST %s file=%s bytes=%d image=%dx%d detections=%d conf=%.2f iou=%.2f time=%dms",
        path, file.filename, out.loaded.size_bytes, out.loaded.width, out.loaded.height,
        len(out.result.detections), out.conf_used, out.iou_used, elapsed_ms,
    )
    return elapsed_ms


# ---------------------------------------------------------------------------
# Endpoints (plain `def`, so FastAPI runs them in a worker thread and the heavy
# model call does not block the server)
# ---------------------------------------------------------------------------
PROJECT_DIR = Path(__file__).parents[2]
WEB_DIR = next(
    (path for path in (PROJECT_DIR / "mobile" / "src", PROJECT_DIR / "05_Joshua_Mobile_Application" / "src") if path.is_dir()),
    PROJECT_DIR / "mobile" / "src",
)
if WEB_DIR.is_dir():  # without the folder, /web/... is a normal 404
    app.mount("/web", StaticFiles(directory=WEB_DIR), name="web")


@app.get("/", include_in_schema=False)
def web_app() -> FileResponse:
    index = WEB_DIR / "index.html"
    if not index.is_file():
        raise StarletteHTTPException(404, "The web app is not installed on this server (index.html is missing).")
    return FileResponse(index)


@app.get("/health", response_model=HealthResponse, tags=["system"])
def health(request: Request, settings: Annotated[Settings, Depends(get_settings)]) -> HealthResponse:
    """Is the server up, do the model and the analytics engine work, and do the classes match the catalog?"""
    analytics_error = check_analytics_engine(settings)
    detector: YoloDetector | None = request.app.state.detector
    if detector is None:
        return HealthResponse(
            status="degraded",
            model_loaded=False,
            class_check_ok=False,
            model_class_count=0,
            catalog_class_count=0,
            warnings=[],
            model_info=None,
            load_error=request.app.state.load_error,
            analytics_engine=settings.analytics_engine,
            analytics_loaded=analytics_error is None,
            analytics_error=analytics_error,
            warmup_done=False,
            warmup_ms=None,
        )
    check = detector.class_check
    return HealthResponse(
        status="ok" if analytics_error is None else "degraded",
        model_loaded=True,
        class_check_ok=check.class_check_ok,
        model_class_count=check.model_class_count,
        catalog_class_count=check.catalog_class_count,
        warnings=check.warnings,
        model_info=detector.model_info,
        analytics_engine=settings.analytics_engine,
        analytics_loaded=analytics_error is None,
        analytics_error=analytics_error,
        warmup_done=request.app.state.warmup_done,
        warmup_ms=request.app.state.warmup_ms,
    )


@app.get("/classes", response_model=ClassesResponse, responses={503: _openapi_errors[503]}, tags=["system"])
def classes(request: Request) -> ClassesResponse:
    """The SKU list for the app. `in_model` says whether the loaded model can really output that id."""
    detector: YoloDetector | None = request.app.state.detector
    if detector is None:
        raise ModelNotLoadedError(request.app.state.load_error or "model not loaded")
    check = detector.class_check
    return ClassesResponse(
        model_class_count=check.model_class_count,
        catalog_class_count=check.catalog_class_count,
        class_check_ok=check.class_check_ok,
        warnings=check.warnings,
        classes=detector.list_classes(),
    )


@app.post("/detect", response_model=DetectResponse, responses=_openapi_errors, tags=["detection"])
def detect(
    request: Request,
    file: Annotated[UploadFile, File(description="Shelf photo (JPEG or PNG).")],
    settings: Annotated[Settings, Depends(get_settings)],
    conf: Annotated[float | None, Query(ge=0, le=1, description="Confidence threshold (0-1).")] = None,
    iou: Annotated[float | None, Query(ge=0, le=1, description="NMS IoU threshold (0-1).")] = None,
) -> DetectResponse:
    """Run YOLO on an uploaded shelf photo. Returns real raw detections and an annotated image."""
    started = time.perf_counter()
    out = run_pipeline(request, file, settings, conf, iou)
    elapsed_ms = log_request("/detect", file, out, started)
    return DetectResponse(
        image_width=out.result.width,
        image_height=out.result.height,
        detection_count=len(out.result.detections),
        detections=out.result.detections,
        confidence_threshold_used=out.conf_used,
        iou_threshold_used=out.iou_used,
        annotated_image=annotate.encode_jpeg_base64(out.annotated),
        annotated_image_media_type=annotate.MEDIA_TYPE,
        processing_time_ms=elapsed_ms,
    )


@app.post("/analyze", response_model=AnalyzeResponse, responses=_openapi_errors, tags=["analysis"])
def analyze(
    request: Request,
    file: Annotated[UploadFile, File(description="Shelf photo (JPEG or PNG).")],
    settings: Annotated[Settings, Depends(get_settings)],
    engine: Annotated[AnalyticsEngine, Depends(analytics_engine_dep)],
    conf: Annotated[float | None, Query(ge=0, le=1, description="Confidence threshold (0-1).")] = None,
    iou: Annotated[float | None, Query(ge=0, le=1, description="NMS IoU threshold (0-1).")] = None,
) -> AnalyzeResponse:
    """Detect cereal boxes, then count facings and Share of Shelf.
    The `analytics_source` field identifies the configured analytics engine."""
    started = time.perf_counter()
    out = run_pipeline(request, file, settings, conf, iou)

    try:
        report = engine.analyze(out.result, settings, out.conf_used)
    except AnalyticsError:
        raise
    except Exception as exc:
        raise AnalyticsError(f"{type(exc).__name__}: {exc}") from exc

    elapsed_ms = log_request("/analyze", file, out, started)
    return AnalyzeResponse(
        image_width=out.result.width,
        image_height=out.result.height,
        summary=report.summary,
        sku_counts=report.sku_counts,
        brand_distribution=report.brand_distribution,
        detections=report.detections,
        annotated_image=annotate.encode_jpeg_base64(out.annotated),
        annotated_image_media_type=annotate.MEDIA_TYPE,
        model=request.app.state.detector.model_info,
        analytics_source=engine.name,
        processing_time_ms=elapsed_ms,
    )


@app.post(
    "/analyze/image",
    tags=["analysis"],
    summary="(Optional) Annotated image as a JPEG file",
    responses={
        200: {"content": {"image/jpeg": {}}, "description": "The annotated JPEG image"},
        **_openapi_errors,
    },
    response_class=Response,
)
def analyze_image(
    request: Request,
    file: Annotated[UploadFile, File(description="Shelf photo (JPEG or PNG).")],
    settings: Annotated[Settings, Depends(get_settings)],
    conf: Annotated[float | None, Query(ge=0, le=1, description="Confidence threshold (0-1).")] = None,
    iou: Annotated[float | None, Query(ge=0, le=1, description="NMS IoU threshold (0-1).")] = None,
) -> Response:
    """Optional: same upload as /analyze, but returns only the annotated image (image/jpeg, not JSON)."""
    started = time.perf_counter()
    out = run_pipeline(request, file, settings, conf, iou)
    log_request("/analyze/image", file, out, started)
    return Response(
        content=annotate.encode_jpeg_bytes(out.annotated),
        media_type=annotate.MEDIA_TYPE,
        headers={"X-Detection-Count": str(len(out.result.detections))},
    )
