"""Loading and cleaning of the raw service-usage dataset.

Cleaning rules (all documented in README "Data-quality decisions"):

1. Rows that are not JSON objects are rejected.
2. Exact duplicate rows (identical on *every* field) are removed; the first
   occurrence is kept.
3. Required fields (date, service, requests, errors) are validated. Rows with
   missing / malformed required values are rejected and counted by reason.
4. Service names are grouped by their trimmed, whitespace-collapsed,
   lowercase form. A readable display label is chosen per group.
5. Negative costs are kept on the record (``raw_cost``) but marked invalid
   and excluded from cost aggregation. They are never flipped to positive.
6. Missing p95 latency stays ``None``; it is never replaced by zero.

The source data is never mutated: every function works on copies or builds
new objects.
"""

from __future__ import annotations

import json
import math
import re
import threading
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any, Iterable, Optional

# Accepted field names, in order of preference. The canonical name is first.
FIELD_ALIASES: dict[str, tuple[str, ...]] = {
    "date": ("date", "day", "timestamp"),
    "service": ("service", "service_name"),
    "requests": ("requests", "request_count", "total_requests"),
    "errors": ("errors", "error_count", "total_errors"),
    "p95_ms": ("p95_ms", "p95_latency_ms", "latency_p95_ms", "p95"),
    "cost_usd": ("cost_usd", "cost", "infra_cost_usd"),
}

MAX_REPORTED_ITEMS = 100


class DataSourceError(Exception):
    """Raised when the dataset file cannot be read or parsed."""

    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code
        self.message = message


@dataclass(frozen=True)
class CleanRecord:
    date: date
    service: str  # normalized key: trimmed, collapsed whitespace, lowercase
    service_label: str
    requests: int
    errors: int
    p95_ms: Optional[float]
    cost_usd: Optional[float]  # None when missing or invalid
    cost_status: str  # "valid" | "invalid_negative" | "missing"
    raw_cost: Any
    source_index: int


@dataclass
class DataQuality:
    total_source_rows: int = 0
    valid_records: int = 0
    duplicates_removed: int = 0
    rejected_records: int = 0
    rejection_reasons: dict[str, int] = field(default_factory=dict)
    rejected_examples: list[dict[str, Any]] = field(default_factory=list)
    invalid_cost_count: int = 0
    invalid_costs: list[dict[str, Any]] = field(default_factory=list)
    missing_cost_count: int = 0
    missing_p95_count: int = 0
    service_name_variants: list[dict[str, Any]] = field(default_factory=list)
    same_day_service_rows: int = 0
    same_day_service_details: list[dict[str, Any]] = field(default_factory=list)


@dataclass
class CleanResult:
    records: list[CleanRecord]
    quality: DataQuality


# --------------------------------------------------------------------------- #
# Field helpers
# --------------------------------------------------------------------------- #
_MISSING = object()


def _get_field(row: dict, name: str) -> Any:
    for alias in FIELD_ALIASES[name]:
        if alias in row:
            return row[alias]
    return _MISSING


def normalize_service_key(name: str) -> str:
    """Trimmed, whitespace-collapsed, lowercase grouping key."""
    return " ".join(name.split()).lower()


ACRONYMS = {"api", "cdn", "db", "dns", "sql", "ui", "id", "ml", "sms", "s3", "iam", "sso"}


def service_label_from_key(key: str) -> str:
    """Readable label derived from the normalized key, so every variant of a
    service gets the same label: "payments-api" -> "Payments API"."""
    words = [w for w in re.split(r"[\s_\-]+", key) if w]
    return " ".join(w.upper() if w in ACRONYMS else w.capitalize() for w in words) or key


def choose_service_label(variants: Counter) -> str:
    """Display label for a group of raw name variants (all share one key)."""
    any_variant = next(iter(variants))
    return service_label_from_key(normalize_service_key(any_variant))


def _parse_number(value: Any) -> Optional[float]:
    """Return a finite float, or None if the value is not a clean number."""
    if isinstance(value, bool) or value is None:
        return None
    if isinstance(value, (int, float)):
        number = float(value)
    elif isinstance(value, str):
        try:
            number = float(value.strip())
        except ValueError:
            return None
    else:
        return None
    return number if math.isfinite(number) else None


def _parse_count(value: Any) -> Optional[int]:
    number = _parse_number(value)
    if number is None or number < 0 or not number.is_integer():
        return None
    return int(number)


def _parse_date(value: Any) -> Optional[date]:
    if not isinstance(value, str):
        return None
    text = value.strip()
    try:
        return date.fromisoformat(text[:10]) if len(text) >= 10 else None
    except ValueError:
        return None


def _dedupe_key(row: dict) -> str:
    return json.dumps(row, sort_keys=True, default=str)


# --------------------------------------------------------------------------- #
# Cleaning
# --------------------------------------------------------------------------- #
def clean_records(raw: Any) -> CleanResult:
    """Clean a raw dataset (list of dicts, or {"records": [...]}).

    Never mutates ``raw``.
    """
    quality = DataQuality()

    if isinstance(raw, dict) and isinstance(raw.get("records"), list):
        rows = raw["records"]
    elif isinstance(raw, list):
        rows = raw
    else:
        raise DataSourceError(
            "invalid_format",
            "Dataset must be a JSON array of records or an object with a 'records' array.",
        )

    quality.total_source_rows = len(rows)
    reasons: Counter = Counter()

    def reject(index: int, reason: str) -> None:
        reasons[reason] += 1
        if len(quality.rejected_examples) < MAX_REPORTED_ITEMS:
            quality.rejected_examples.append({"source_index": index, "reason": reason})

    # Pass 1: exact-duplicate removal (on all fields) and object check.
    seen: set[str] = set()
    unique: list[tuple[int, dict]] = []
    for index, row in enumerate(rows):
        if not isinstance(row, dict):
            reject(index, "not_an_object")
            continue
        key = _dedupe_key(row)
        if key in seen:
            quality.duplicates_removed += 1
            continue
        seen.add(key)
        unique.append((index, row))

    # Pass 2: validation.
    parsed: list[dict[str, Any]] = []
    name_variants: dict[str, Counter] = defaultdict(Counter)
    for index, row in unique:
        raw_date = _get_field(row, "date")
        raw_service = _get_field(row, "service")
        raw_requests = _get_field(row, "requests")
        raw_errors = _get_field(row, "errors")

        missing = [
            n
            for n, v in (
                ("date", raw_date),
                ("service", raw_service),
                ("requests", raw_requests),
                ("errors", raw_errors),
            )
            if v is _MISSING or v is None
        ]
        if missing:
            reject(index, f"missing_{missing[0]}")
            continue

        day = _parse_date(raw_date)
        if day is None:
            reject(index, "invalid_date")
            continue
        if not isinstance(raw_service, str) or not raw_service.strip():
            reject(index, "invalid_service")
            continue
        requests = _parse_count(raw_requests)
        if requests is None:
            reject(index, "invalid_requests")
            continue
        errors = _parse_count(raw_errors)
        if errors is None:
            reject(index, "invalid_errors")
            continue
        if errors > requests:
            reject(index, "errors_exceed_requests")
            continue

        raw_p95 = _get_field(row, "p95_ms")
        if raw_p95 is _MISSING or raw_p95 is None:
            p95 = None
        else:
            p95 = _parse_number(raw_p95)
            if p95 is None or p95 < 0:
                reject(index, "invalid_p95_ms")
                continue

        raw_cost = _get_field(row, "cost_usd")
        if raw_cost is _MISSING or raw_cost is None:
            cost, cost_status, raw_cost_out = None, "missing", None
        else:
            number = _parse_number(raw_cost)
            if number is None:
                reject(index, "invalid_cost_usd")
                continue
            raw_cost_out = raw_cost
            if number < 0:
                cost, cost_status = None, "invalid_negative"
            else:
                cost, cost_status = number, "valid"

        key = normalize_service_key(raw_service)
        name_variants[key][raw_service.strip()] += 1
        parsed.append(
            {
                "date": day,
                "service": key,
                "requests": requests,
                "errors": errors,
                "p95_ms": p95,
                "cost_usd": cost,
                "cost_status": cost_status,
                "raw_cost": raw_cost_out,
                "source_index": index,
            }
        )

    labels = {key: choose_service_label(v) for key, v in name_variants.items()}
    records = [CleanRecord(service_label=labels[p["service"]], **p) for p in parsed]
    records.sort(key=lambda r: (r.date, r.service, r.source_index))

    # Quality summary.
    quality.rejected_records = sum(reasons.values())
    quality.rejection_reasons = dict(sorted(reasons.items()))
    quality.valid_records = len(records)
    quality.missing_p95_count = sum(1 for r in records if r.p95_ms is None)
    quality.missing_cost_count = sum(1 for r in records if r.cost_status == "missing")
    invalid = [r for r in records if r.cost_status == "invalid_negative"]
    quality.invalid_cost_count = len(invalid)
    quality.invalid_costs = [
        {
            "source_index": r.source_index,
            "date": r.date.isoformat(),
            "service": r.service,
            "service_label": r.service_label,
            "value": r.raw_cost,
        }
        for r in invalid[:MAX_REPORTED_ITEMS]
    ]
    quality.service_name_variants = [
        {"service": key, "label": labels[key], "variants": sorted(v)}
        for key, v in sorted(name_variants.items())
        if len(v) > 1
    ]
    per_day = Counter((r.date, r.service) for r in records)
    quality.same_day_service_rows = sum(c - 1 for c in per_day.values() if c > 1)
    # Non-identical rows for the same service and day are kept (only exact
    # duplicates are removed) but listed so they can be reviewed.
    raw_names = {i: row.get("service") for i, row in unique}
    for (day, key), count in sorted(per_day.items()):
        if count > 1 and len(quality.same_day_service_details) < MAX_REPORTED_ITEMS:
            rows_ = [r for r in records if r.date == day and r.service == key]
            quality.same_day_service_details.append(
                {
                    "date": day.isoformat(),
                    "service": key,
                    "service_label": labels[key],
                    "rows": [
                        {
                            "source_index": r.source_index,
                            "raw_service": raw_names.get(r.source_index),
                            "requests": r.requests,
                            "errors": r.errors,
                            "p95_ms": r.p95_ms,
                        }
                        for r in rows_
                    ],
                }
            )

    return CleanResult(records=records, quality=quality)


# --------------------------------------------------------------------------- #
# File loading with mtime-based cache
# --------------------------------------------------------------------------- #
@dataclass
class Dataset:
    records: list[CleanRecord]
    quality: DataQuality
    loaded_at: datetime
    source_modified_at: datetime

    @property
    def services(self) -> dict[str, str]:
        return {r.service: r.service_label for r in self.records}

    @property
    def date_range(self) -> tuple[Optional[date], Optional[date]]:
        if not self.records:
            return None, None
        return self.records[0].date, self.records[-1].date


def load_raw(path: Path) -> Any:
    if not path.is_file():
        raise DataSourceError(
            "data_unavailable",
            "Dataset file 'service-usage.json' was not found. Place it in the project root "
            "or set PULSEOPS_DATA_PATH.",
        )
    try:
        with path.open("r", encoding="utf-8-sig") as fh:
            return json.load(fh)
    except json.JSONDecodeError as exc:
        raise DataSourceError(
            "invalid_json", f"Dataset file is not valid JSON (line {exc.lineno})."
        ) from exc
    except OSError as exc:
        raise DataSourceError("data_unavailable", "Dataset file could not be read.") from exc


class DatasetStore:
    """Loads the dataset once and reloads it only when the file changes."""

    def __init__(self, path: Path):
        self.path = Path(path)
        self._lock = threading.Lock()
        self._cached: Optional[Dataset] = None
        self._mtime: Optional[float] = None

    def get(self) -> Dataset:
        with self._lock:
            try:
                mtime = self.path.stat().st_mtime
            except OSError:
                mtime = None
            if self._cached is not None and mtime == self._mtime:
                return self._cached
            raw = load_raw(self.path)
            result = clean_records(raw)
            self._cached = Dataset(
                records=result.records,
                quality=result.quality,
                loaded_at=datetime.now(timezone.utc),
                source_modified_at=datetime.fromtimestamp(mtime or 0, tz=timezone.utc),
            )
            self._mtime = mtime
            return self._cached


def iter_services(records: Iterable[CleanRecord]) -> dict[str, str]:
    return {r.service: r.service_label for r in records}
