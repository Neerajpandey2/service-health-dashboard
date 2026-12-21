from datetime import date

import pytest

from app import analytics
from app.data_loader import clean_records
from conftest import rec


def records(rows):
    return clean_records(rows).records


def test_error_rate_calculation():
    assert analytics.error_rate_pct(2000, 10) == pytest.approx(0.5)
    assert analytics.error_rate_pct(0, 0) is None


def test_summary_error_rate_is_total_errors_over_total_requests():
    rs = records([rec("2025-01-01", requests=1000, errors=20), rec("2025-01-02", requests=3000, errors=0)])
    s = analytics.summarize(rs)
    assert s["total_requests"] == 4000
    assert s["total_errors"] == 20
    assert s["error_rate_pct"] == pytest.approx(0.5)  # not mean of daily rates (1.0)


def test_summary_cost_excludes_negative_and_missing():
    rs = records([rec("2025-01-01", cost=5.0), rec("2025-01-02", cost=-2.0), rec("2025-01-03", cost=None)])
    s = analytics.summarize(rs)
    assert s["total_valid_cost_usd"] == 5.0
    assert s["invalid_cost_records"] == 1
    assert s["missing_cost_records"] == 1


@pytest.mark.parametrize(
    "err,p95,expected",
    [
        (1.0, 100, "critical"),
        (0.1, 800, "critical"),
        (0.5, 100, "warning"),
        (0.1, 400, "warning"),
        (0.49, 399, "healthy"),
        (0.1, None, "healthy"),
        (None, None, "no_data"),
    ],
)
def test_health_thresholds(err, p95, expected):
    assert analytics.classify_health(err, p95)[0] == expected


def test_avg_p95_excludes_missing_values():
    rs = records([rec("2025-01-01", p95=100), rec("2025-01-02", p95=None), rec("2025-01-03", p95=300)])
    svc = analytics.aggregate_services(rs)[0]
    assert svc["avg_p95_ms"] == 200
    assert svc["p95_observations"] == 2
    assert svc["missing_p95_count"] == 1


def test_service_and_date_filters():
    rs = records(
        [
            rec("2025-01-01", service="A"),
            rec("2025-01-02", service="a"),
            rec("2025-01-03", service="B"),
            rec("2025-01-04", service="A"),
        ]
    )
    assert len(analytics.filter_records(rs, service="a")) == 3
    assert len(analytics.filter_records(rs, start=date(2025, 1, 2), end=date(2025, 1, 3))) == 2
    assert len(analytics.filter_records(rs, service="a", start=date(2025, 1, 2))) == 2
    assert analytics.filter_records(rs, start=date(2030, 1, 1)) == []


def test_daily_series_gaps_are_null_not_zero():
    rs = records([rec("2025-01-01", p95=None), rec("2025-01-03", p95=250)])
    series = analytics.daily_series(rs, None, None)
    assert [p["date"] for p in series] == ["2025-01-01", "2025-01-02", "2025-01-03"]
    assert series[0]["p95_ms"] is None
    assert series[1]["requests"] is None
    assert series[2]["p95_ms"] == 250


def _ramp(service, values, start_day=1):
    return [rec(f"2025-01-{start_day + i:02d}", service=service, p95=v) for i, v in enumerate(values)]


def test_latency_trend_detects_increase_with_enough_data():
    rs = records(_ramp("Slow", [100, 100, 100, 100, 200, 200, 200, 200]))
    trends = analytics.latency_trends(rs, None, None)
    t = trends["services"][0]
    assert t["sufficient_data"] and t["increasing"]
    assert t["change_pct"] == 100.0
    ids = [i["id"] for i in analytics.build_insights(rs, None, None)]
    assert "p95_increasing" in ids


def test_latency_trend_not_claimed_when_insufficient():
    # Second half has only two valid p95 observations.
    rs = records(_ramp("Slow", [100, 100, 100, 100, None, 900, None, 900]))
    t = analytics.latency_trends(rs, None, None)["services"][0]
    assert not t["sufficient_data"] and not t["increasing"]
    ids = [i["id"] for i in analytics.build_insights(rs, None, None)]
    assert "p95_increasing" not in ids
    assert "p95_trend_insufficient" in ids


def test_insights_pick_highest_error_rate_and_cost():
    rs = records(
        [
            rec("2025-01-01", service="A", requests=1000, errors=20, cost=1.0),
            rec("2025-01-01", service="B", requests=1000, errors=1, cost=99.0),
        ]
    )
    by_id = {i["id"]: i for i in analytics.build_insights(rs, None, None)}
    assert by_id["highest_error_rate"]["service"] == "a"
    assert by_id["highest_error_rate"]["severity"] == "critical"
    assert by_id["largest_cost"]["service"] == "b"


def test_insights_empty_for_no_records():
    assert analytics.build_insights([], None, None) == []
    assert analytics.summarize([])["error_rate_pct"] is None
