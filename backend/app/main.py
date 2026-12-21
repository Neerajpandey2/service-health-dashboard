"""PulseOps FastAPI application."""

import logging
import os
from dataclasses import asdict
from datetime import date
from pathlib import Path
from typing import Optional

from fastapi import Depends, FastAPI, Header, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException as StarletteHTTPException

from . import analytics, assistant
from .data_loader import CleanRecord, DataSourceError, Dataset, DatasetStore, normalize_service_key
from .schemas import (
    AppliedFilters,
    AskRequest,
    AskResponse,
    DateRange,
    HealthResponse,
    InsightsResponse,
    MetadataResponse,
    RecordsResponse,
    ServicesResponse,
    SummaryResponse,
    Thresholds,
)

VERSION = "1.0.0"
PROJECT_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_DATA_PATH = PROJECT_ROOT / "service-usage.json"
DEFAULT_ORIGINS = "http://localhost:5173,http://127.0.0.1:5173"
DEFAULT_STATIC_DIR = PROJECT_ROOT / "frontend" / "dist"

logger = logging.getLogger("pulseops")


class ApiError(Exception):
    def __init__(self, status_code: int, code: str, message: str, details=None):
        self.status_code = status_code
        self.code = code
        self.message = message
        self.details = details


def _error(status: int, code: str, message: str, details=None) -> JSONResponse:
    body = {"error": {"code": code, "message": message, "details": details}}
    return JSONResponse(status_code=status, content=body)


def thresholds_model() -> Thresholds:
    return Thresholds(
        critical=analytics.THRESHOLDS["critical"],
        warning=analytics.THRESHOLDS["warning"],
        note=(
            "Dashboard heuristics, not production SLOs. Critical: error rate ≥ 1% or avg p95 ≥ 800 ms. "
            "Warning: error rate ≥ 0.5% or avg p95 ≥ 400 ms. Otherwise healthy."
        ),
    )


def create_app(
    data_path: Optional[Path] = None,
    allowed_origins: Optional[list[str]] = None,
    static_dir: Optional[Path] = None,
    allowed_origin_regex: Optional[str] = None,
) -> FastAPI:
    data_path = Path(data_path or os.getenv("PULSEOPS_DATA_PATH") or DEFAULT_DATA_PATH)
    if allowed_origins is None:
        raw = os.getenv("PULSEOPS_ALLOWED_ORIGINS", DEFAULT_ORIGINS)
        allowed_origins = [o.strip() for o in raw.split(",") if o.strip() and o.strip() != "*"]
    # Optional exact pattern for hosts with generated subdomains (e.g. a Render static site).
    if allowed_origin_regex is None:
        allowed_origin_regex = os.getenv("PULSEOPS_ALLOWED_ORIGIN_REGEX") or None

    app = FastAPI(
        title="PulseOps API",
        version=VERSION,
        description="Service Health & Cost Command Center — cleaned usage analytics.",
    )
    app.state.store = DatasetStore(data_path)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=allowed_origins,
        allow_origin_regex=allowed_origin_regex,
        allow_methods=["GET", "POST"],
        allow_headers=["Content-Type", "X-AI-Api-Key"],
    )

    # ---------------------------- error handlers ---------------------------- #
    @app.exception_handler(ApiError)
    async def _api_error(_: Request, exc: ApiError):
        return _error(exc.status_code, exc.code, exc.message, exc.details)

    @app.exception_handler(assistant.AssistantError)
    async def _assistant_error(_: Request, exc: assistant.AssistantError):
        return _error(exc.status, exc.code, exc.message)

    @app.exception_handler(DataSourceError)
    async def _data_error(_: Request, exc: DataSourceError):
        return _error(503, exc.code, exc.message)

    @app.exception_handler(RequestValidationError)
    async def _validation_error(_: Request, exc: RequestValidationError):
        details = [
            {"field": ".".join(str(p) for p in e.get("loc", [])[1:]), "message": e.get("msg")}
            for e in exc.errors()
        ]
        return _error(422, "invalid_parameters", "One or more query parameters are invalid.", details)

    @app.exception_handler(StarletteHTTPException)
    async def _http_error(_: Request, exc: StarletteHTTPException):
        code = "not_found" if exc.status_code == 404 else "http_error"
        return _error(exc.status_code, code, str(exc.detail))

    @app.exception_handler(Exception)
    async def _unhandled(_: Request, exc: Exception):
        logger.exception("Unhandled error", exc_info=exc)
        return _error(500, "internal_error", "An unexpected error occurred.")

    # ------------------------------ dependencies ---------------------------- #
    def get_dataset() -> Dataset:
        return app.state.store.get()

    class Filters:
        def __init__(
            self,
            service: Optional[str] = Query(None, description="Service name (case-insensitive)."),
            start_date: Optional[date] = Query(None, description="Inclusive start, YYYY-MM-DD."),
            end_date: Optional[date] = Query(None, description="Inclusive end, YYYY-MM-DD."),
        ):
            self.service = service
            self.start = start_date
            self.end = end_date

    def resolve(filters: Filters, dataset: Dataset, use_service: bool = True) -> tuple[list[CleanRecord], AppliedFilters]:
        if filters.start and filters.end and filters.start > filters.end:
            raise ApiError(
                422,
                "invalid_date_range",
                "start_date must be on or before end_date.",
                {"start_date": filters.start.isoformat(), "end_date": filters.end.isoformat()},
            )
        service_key = None
        if use_service and filters.service is not None and filters.service.strip():
            service_key = normalize_service_key(filters.service)
            if service_key not in dataset.services:
                raise ApiError(
                    404,
                    "unknown_service",
                    f"Unknown service '{filters.service.strip()}'.",
                    {"available": sorted(dataset.services)},
                )
        records = analytics.filter_records(dataset.records, service_key, filters.start, filters.end)
        applied = AppliedFilters(
            service=service_key,
            start_date=filters.start.isoformat() if filters.start else None,
            end_date=filters.end.isoformat() if filters.end else None,
        )
        return records, applied

    def data_range(dataset: Dataset) -> DateRange:
        lo, hi = dataset.date_range
        return DateRange(start=lo.isoformat() if lo else None, end=hi.isoformat() if hi else None)

    # -------------------------------- routes -------------------------------- #
    @app.get("/api/health", response_model=HealthResponse)
    def health():
        try:
            ds = app.state.store.get()
            return HealthResponse(status="ok", version=VERSION, data_loaded=True, record_count=len(ds.records))
        except DataSourceError as exc:
            return HealthResponse(
                status="ok", version=VERSION, data_loaded=False, record_count=0, message=exc.message
            )

    @app.get("/api/summary", response_model=SummaryResponse)
    def summary(filters: Filters = Depends(), ds: Dataset = Depends(get_dataset)):
        records, applied = resolve(filters, ds)
        return SummaryResponse(filters=applied, data_range=data_range(ds), summary=analytics.summarize(records))

    @app.get("/api/services", response_model=ServicesResponse)
    def services(filters: Filters = Depends(), ds: Dataset = Depends(get_dataset)):
        records, applied = resolve(filters, ds)
        return ServicesResponse(
            filters=applied, data_range=data_range(ds), services=analytics.aggregate_services(records)
        )

    @app.get("/api/records", response_model=RecordsResponse)
    def records(filters: Filters = Depends(), ds: Dataset = Depends(get_dataset)):
        rows, applied = resolve(filters, ds)
        out = [
            {
                "date": r.date.isoformat(),
                "service": r.service,
                "service_label": r.service_label,
                "requests": r.requests,
                "errors": r.errors,
                "error_rate_pct": analytics.error_rate_pct(r.requests, r.errors),
                "p95_ms": r.p95_ms,
                "cost_usd": r.cost_usd,
                "cost_status": r.cost_status,
                "raw_cost": r.raw_cost,
                "source_index": r.source_index,
            }
            for r in rows
        ]
        return RecordsResponse(
            filters=applied,
            data_range=data_range(ds),
            count=len(out),
            records=out,
            daily=analytics.daily_series(rows, filters.start, filters.end),
        )

    @app.get("/api/insights", response_model=InsightsResponse)
    def insights(filters: Filters = Depends(), ds: Dataset = Depends(get_dataset)):
        rows, applied = resolve(filters, ds)
        return InsightsResponse(
            filters=applied,
            data_range=data_range(ds),
            insights=analytics.build_insights(rows, filters.start, filters.end),
            latency_trend=analytics.latency_trends(rows, filters.start, filters.end),
            thresholds=thresholds_model(),
        )

    @app.get("/api/metadata", response_model=MetadataResponse)
    def metadata(ds: Dataset = Depends(get_dataset)):
        options = sorted(
            ({"service": k, "service_label": v} for k, v in ds.services.items()),
            key=lambda o: o["service_label"].lower(),
        )
        return MetadataResponse(
            services=options,
            data_range=data_range(ds),
            data_quality=asdict(ds.quality),
            thresholds=thresholds_model(),
            loaded_at=ds.loaded_at,
            source_modified_at=ds.source_modified_at,
        )

    @app.post("/api/ask", response_model=AskResponse)
    def ask(
        body: AskRequest,
        x_ai_api_key: Optional[str] = Header(default=None, alias="X-AI-Api-Key"),
        ds: Dataset = Depends(get_dataset),
    ):
        """Answer a question about the current dashboard view with the chosen LLM.

        The key is read only from the X-AI-Api-Key header (set in the UI's
        Settings); it is never stored or logged.
        """
        filters = Filters(service=body.service, start_date=body.start_date, end_date=body.end_date)
        rows, applied = resolve(filters, ds)
        label = ds.services.get(applied.service) if applied.service else None
        snapshot = assistant.build_snapshot(rows, ds.quality, label, body.start_date, body.end_date)
        result = assistant.ask(body.provider, body.question.strip(), snapshot, x_ai_api_key, body.model)
        return AskResponse(filters=applied, **result)

    # Single-service deployment: if the dashboard has been built (frontend/dist),
    # serve it from the same origin so one URL hosts both UI and API. Mounted last,
    # so every /api route above wins. In local dev (no build) nothing changes.
    static_dir = Path(static_dir or os.getenv("PULSEOPS_STATIC_DIR") or DEFAULT_STATIC_DIR)
    if (static_dir / "index.html").is_file():
        app.mount("/", StaticFiles(directory=static_dir, html=True), name="dashboard")

    return app


app = create_app()
