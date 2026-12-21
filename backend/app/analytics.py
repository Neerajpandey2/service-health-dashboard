"""Aggregations, health classification, trends and insights.

All functions take already-cleaned records (see data_loader) and are pure.
"""

from __future__ import annotations

from collections import defaultdict
from datetime import date, timedelta
from statistics import mean
from typing import Any, Iterable, Optional, Sequence

from .data_loader import CleanRecord

# Dashboard heuristics — NOT universal production SLOs.
THRESHOLDS = {
    "critical": {"error_rate_pct": 1.0, "p95_ms": 800.0},
    "warning": {"error_rate_pct": 0.5, "p95_ms": 400.0},
}
# Latency trend: each half of the selected range needs at least this many
# valid p95 observations, and the second-half mean must be at least this
# many percent above the first-half mean to count as "increasing".
MIN_TREND_OBSERVATIONS = 3
MIN_TREND_INCREASE_PCT = 10.0

HEALTH_ORDER = {"critical": 0, "warning": 1, "healthy": 2, "no_data": 3}


# --------------------------------------------------------------------------- #
# Basics
# --------------------------------------------------------------------------- #
def filter_records(
    records: Iterable[CleanRecord],
    service: Optional[str] = None,
    start: Optional[date] = None,
    end: Optional[date] = None,
) -> list[CleanRecord]:
    return [
        r
        for r in records
        if (service is None or r.service == service)
        and (start is None or r.date >= start)
        and (end is None or r.date <= end)
    ]


def error_rate_pct(requests: int, errors: int) -> Optional[float]:
    """errors / requests * 100; None when there are no requests."""
    if requests <= 0:
        return None
    return errors / requests * 100.0


def classify_health(
    err_pct: Optional[float], avg_p95: Optional[float]
) -> tuple[str, list[str]]:
    """Return (status, reasons). Missing metrics are simply not evaluated."""
    if err_pct is None and avg_p95 is None:
        return "no_data", ["No requests or latency observations in range"]
    for level in ("critical", "warning"):
        t = THRESHOLDS[level]
        reasons = []
        if err_pct is not None and err_pct >= t["error_rate_pct"]:
            reasons.append(f"Error rate {err_pct:.2f}% ≥ {t['error_rate_pct']}%")
        if avg_p95 is not None and avg_p95 >= t["p95_ms"]:
            reasons.append(f"Avg p95 {avg_p95:.0f} ms ≥ {t['p95_ms']:.0f} ms")
        if reasons:
            return level, reasons
    return "healthy", ["Within warning thresholds"]


def effective_range(
    records: Sequence[CleanRecord], start: Optional[date], end: Optional[date]
) -> tuple[Optional[date], Optional[date]]:
    """The part of the requested range that actually has data."""
    if not records:
        return None, None
    lo = min(r.date for r in records)
    hi = max(r.date for r in records)
    return max(lo, start) if start else lo, min(hi, end) if end else hi


# --------------------------------------------------------------------------- #
# Service aggregates
# --------------------------------------------------------------------------- #
def aggregate_services(records: Iterable[CleanRecord]) -> list[dict[str, Any]]:
    groups: dict[str, list[CleanRecord]] = defaultdict(list)
    for r in records:
        groups[r.service].append(r)

    rows = []
    for key, items in groups.items():
        requests = sum(r.requests for r in items)
        errors = sum(r.errors for r in items)
        p95s = [r.p95_ms for r in items if r.p95_ms is not None]
        costs = [r.cost_usd for r in items if r.cost_status == "valid"]
        err = error_rate_pct(requests, errors)
        avg_p95 = mean(p95s) if p95s else None
        status, reasons = classify_health(err, avg_p95)
        rows.append(
            {
                "service": key,
                "service_label": items[0].service_label,
                "health": status,
                "health_reasons": reasons,
                "total_requests": requests,
                "total_errors": errors,
                "error_rate_pct": err,
                "avg_p95_ms": avg_p95,
                "p95_observations": len(p95s),
                "missing_p95_count": len(items) - len(p95s),
                "valid_cost_usd": round(sum(costs), 2),
                "invalid_cost_count": sum(1 for r in items if r.cost_status == "invalid_negative"),
                "missing_cost_count": sum(1 for r in items if r.cost_status == "missing"),
                "record_count": len(items),
            }
        )
    rows.sort(key=lambda s: (HEALTH_ORDER[s["health"]], s["service_label"].lower()))
    return rows


def summarize(records: Sequence[CleanRecord]) -> dict[str, Any]:
    services = aggregate_services(records)
    requests = sum(r.requests for r in records)
    errors = sum(r.errors for r in records)
    critical = sum(1 for s in services if s["health"] == "critical")
    warning = sum(1 for s in services if s["health"] == "warning")
    return {
        "total_requests": requests,
        "total_errors": errors,
        "error_rate_pct": error_rate_pct(requests, errors),
        "total_valid_cost_usd": round(sum(r.cost_usd for r in records if r.cost_status == "valid"), 2),
        "valid_cost_records": sum(1 for r in records if r.cost_status == "valid"),
        "invalid_cost_records": sum(1 for r in records if r.cost_status == "invalid_negative"),
        "missing_cost_records": sum(1 for r in records if r.cost_status == "missing"),
        "services_needing_attention": critical + warning,
        "services_critical": critical,
        "services_warning": warning,
        "services_total": len(services),
        "record_count": len(records),
        "days_with_data": len({r.date for r in records}),
    }


# --------------------------------------------------------------------------- #
# Time series
# --------------------------------------------------------------------------- #
def daily_series(
    records: Sequence[CleanRecord], start: Optional[date], end: Optional[date]
) -> list[dict[str, Any]]:
    """One point per calendar day in the effective range.

    Days with no records get null metrics (so charts show gaps, not zeros).
    p95 is the mean of the p95 values reported that day (missing excluded);
    across several services this is an unweighted mean of service p95s,
    not a true combined percentile.
    """
    lo, hi = effective_range(records, start, end)
    if lo is None or hi is None or lo > hi:
        return []
    by_day: dict[date, list[CleanRecord]] = defaultdict(list)
    for r in records:
        by_day[r.date].append(r)

    points = []
    day = lo
    while day <= hi:
        items = by_day.get(day, [])
        if items:
            req = sum(r.requests for r in items)
            err = sum(r.errors for r in items)
            p95s = [r.p95_ms for r in items if r.p95_ms is not None]
            costs = [r.cost_usd for r in items if r.cost_status == "valid"]
            points.append(
                {
                    "date": day.isoformat(),
                    "requests": req,
                    "errors": err,
                    "error_rate_pct": error_rate_pct(req, err),
                    "p95_ms": round(mean(p95s), 1) if p95s else None,
                    "p95_observations": len(p95s),
                    "valid_cost_usd": round(sum(costs), 2) if costs else None,
                }
            )
        else:
            points.append(
                {
                    "date": day.isoformat(),
                    "requests": None,
                    "errors": None,
                    "error_rate_pct": None,
                    "p95_ms": None,
                    "p95_observations": 0,
                    "valid_cost_usd": None,
                }
            )
        day += timedelta(days=1)
    return points


# --------------------------------------------------------------------------- #
# Latency trend
# --------------------------------------------------------------------------- #
def split_halves(lo: date, hi: date) -> Optional[tuple[tuple[date, date], tuple[date, date]]]:
    """First and second half of [lo, hi]. With an odd day count the middle
    day is excluded so both halves have equal length."""
    days = (hi - lo).days + 1
    half = days // 2
    if half < 1:
        return None
    return (lo, lo + timedelta(days=half - 1)), (hi - timedelta(days=half - 1), hi)


def latency_trends(
    records: Sequence[CleanRecord], start: Optional[date], end: Optional[date]
) -> dict[str, Any]:
    lo, hi = effective_range(records, start, end)
    result: dict[str, Any] = {
        "method": (
            "Compares mean p95 latency in the first half of the selected range with the "
            f"second half. Each half needs ≥ {MIN_TREND_OBSERVATIONS} valid p95 observations "
            f"per service; an increase of ≥ {MIN_TREND_INCREASE_PCT:.0f}% is flagged. "
            "Missing p95 values are excluded."
        ),
        "first_half": None,
        "second_half": None,
        "services": [],
    }
    halves = split_halves(lo, hi) if lo and hi else None
    if not halves:
        return result
    (a0, a1), (b0, b1) = halves
    result["first_half"] = {"start": a0.isoformat(), "end": a1.isoformat()}
    result["second_half"] = {"start": b0.isoformat(), "end": b1.isoformat()}

    groups: dict[str, list[CleanRecord]] = defaultdict(list)
    for r in records:
        groups[r.service].append(r)
    for key, items in sorted(groups.items()):
        first = [r.p95_ms for r in items if a0 <= r.date <= a1 and r.p95_ms is not None]
        second = [r.p95_ms for r in items if b0 <= r.date <= b1 and r.p95_ms is not None]
        sufficient = len(first) >= MIN_TREND_OBSERVATIONS and len(second) >= MIN_TREND_OBSERVATIONS
        entry = {
            "service": key,
            "service_label": items[0].service_label,
            "first_half_observations": len(first),
            "second_half_observations": len(second),
            "sufficient_data": sufficient,
            "first_half_avg_p95_ms": round(mean(first), 1) if first else None,
            "second_half_avg_p95_ms": round(mean(second), 1) if second else None,
            "change_pct": None,
            "increasing": False,
        }
        if sufficient and entry["first_half_avg_p95_ms"]:
            change = (mean(second) - mean(first)) / mean(first) * 100.0
            entry["change_pct"] = round(change, 1)
            entry["increasing"] = change >= MIN_TREND_INCREASE_PCT
        result["services"].append(entry)
    return result


# --------------------------------------------------------------------------- #
# Insights
# --------------------------------------------------------------------------- #
def _severity_for(value: Optional[float], metric: str) -> str:
    if value is None:
        return "info"
    if value >= THRESHOLDS["critical"][metric]:
        return "critical"
    if value >= THRESHOLDS["warning"][metric]:
        return "warning"
    return "healthy"


def build_insights(
    records: Sequence[CleanRecord], start: Optional[date], end: Optional[date]
) -> list[dict[str, Any]]:
    services = aggregate_services(records)
    if not services:
        return []
    multi = len(services) > 1
    insights: list[dict[str, Any]] = []

    with_err = [s for s in services if s["error_rate_pct"] is not None]
    if with_err:
        top = max(with_err, key=lambda s: s["error_rate_pct"])
        insights.append(
            {
                "id": "highest_error_rate",
                "severity": _severity_for(top["error_rate_pct"], "error_rate_pct"),
                "title": ("Highest error rate" if multi else "Error rate") + f": {top['service_label']}",
                "detail": (
                    f"{top['error_rate_pct']:.2f}% of {top['total_requests']:,} requests failed "
                    f"({top['total_errors']:,} errors)."
                ),
                "service": top["service"],
                "service_label": top["service_label"],
                "value": round(top["error_rate_pct"], 3),
                "unit": "%",
            }
        )

    with_p95 = [s for s in services if s["avg_p95_ms"] is not None]
    if with_p95:
        top = max(with_p95, key=lambda s: s["avg_p95_ms"])
        missing_note = (
            f" {top['missing_p95_count']} day(s) without p95 data were excluded."
            if top["missing_p95_count"]
            else ""
        )
        insights.append(
            {
                "id": "highest_p95",
                "severity": _severity_for(top["avg_p95_ms"], "p95_ms"),
                "title": ("Slowest service" if multi else "Average p95 latency") + f": {top['service_label']}",
                "detail": (
                    f"Average p95 latency of {top['avg_p95_ms']:.0f} ms across "
                    f"{top['p95_observations']} daily observations.{missing_note}"
                ),
                "service": top["service"],
                "service_label": top["service_label"],
                "value": round(top["avg_p95_ms"], 1),
                "unit": "ms",
            }
        )

    total_cost = sum(s["valid_cost_usd"] for s in services)
    if total_cost > 0:
        top = max(services, key=lambda s: s["valid_cost_usd"])
        share = top["valid_cost_usd"] / total_cost * 100
        detail = f"${top['valid_cost_usd']:,.2f} in valid infrastructure cost"
        detail += f" ({share:.0f}% of the selected total)." if multi else "."
        if top["invalid_cost_count"]:
            detail += f" {top['invalid_cost_count']} invalid (negative) cost value(s) excluded."
        insights.append(
            {
                "id": "largest_cost",
                "severity": "info",
                "title": ("Largest cost" if multi else "Infrastructure cost") + f": {top['service_label']}",
                "detail": detail,
                "service": top["service"],
                "service_label": top["service_label"],
                "value": top["valid_cost_usd"],
                "unit": "USD",
            }
        )

    trends = latency_trends(records, start, end)
    sufficient = [t for t in trends["services"] if t["sufficient_data"]]
    rising = sorted(
        (t for t in sufficient if t["increasing"]), key=lambda t: -t["change_pct"]
    )
    if rising:
        t = rising[0]
        others = f" {len(rising) - 1} other service(s) also rising." if len(rising) > 1 else ""
        insights.append(
            {
                "id": "p95_increasing",
                "severity": "warning",
                "title": f"p95 latency rising: {t['service_label']}",
                "detail": (
                    f"Mean p95 went from {t['first_half_avg_p95_ms']:.0f} ms "
                    f"({trends['first_half']['start']} → {trends['first_half']['end']}) to "
                    f"{t['second_half_avg_p95_ms']:.0f} ms "
                    f"({trends['second_half']['start']} → {trends['second_half']['end']}), "
                    f"+{t['change_pct']:.1f}%.{others}"
                ),
                "service": t["service"],
                "service_label": t["service_label"],
                "value": t["change_pct"],
                "unit": "%",
            }
        )
    elif sufficient:
        insights.append(
            {
                "id": "p95_trend_stable",
                "severity": "healthy",
                "title": "No rising p95 trend detected",
                "detail": (
                    f"None of the {len(sufficient)} service(s) with enough data show a "
                    f"≥ {MIN_TREND_INCREASE_PCT:.0f}% p95 increase between the two halves of the range."
                ),
                "service": None,
                "service_label": None,
                "value": None,
                "unit": None,
            }
        )
    else:
        insights.append(
            {
                "id": "p95_trend_insufficient",
                "severity": "info",
                "title": "Not enough data for a latency trend",
                "detail": (
                    f"Trend detection needs ≥ {MIN_TREND_OBSERVATIONS} valid p95 observations in each "
                    "half of the selected range. Widen the date range to evaluate trends."
                ),
                "service": None,
                "service_label": None,
                "value": None,
                "unit": None,
            }
        )

    invalid = sum(s["invalid_cost_count"] for s in services)
    if invalid:
        insights.append(
            {
                "id": "invalid_costs",
                "severity": "info",
                "title": f"{invalid} cost value(s) excluded",
                "detail": "Negative cost values are treated as invalid and left out of cost totals.",
                "service": None,
                "service_label": None,
                "value": invalid,
                "unit": "records",
            }
        )
    return insights
