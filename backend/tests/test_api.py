import json

import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from conftest import rec

ROWS = [
    rec("2025-01-01", service="Auth API", requests=1000, errors=20, p95=300, cost=10),
    rec("2025-01-01", service="Auth API", requests=1000, errors=20, p95=300, cost=10),  # duplicate
    rec("2025-01-02", service="auth api", requests=1000, errors=0, p95=None, cost=-4),
    rec("2025-01-02", service="Search", requests=500, errors=0, p95=900, cost=5),
    {"date": "bad", "service": "Search", "requests": 1, "errors": 0},
]


@pytest.fixture
def client(write_dataset):
    return TestClient(create_app(data_path=write_dataset(ROWS), allowed_origins=["http://localhost:5173"]))


def test_health(client):
    body = client.get("/api/health").json()
    assert body["status"] == "ok" and body["data_loaded"] and body["record_count"] == 3


def test_metadata_reports_quality(client):
    body = client.get("/api/metadata").json()
    q = body["data_quality"]
    assert q["duplicates_removed"] == 1
    assert q["rejected_records"] == 1
    assert q["invalid_cost_count"] == 1
    assert q["missing_p95_count"] == 1
    assert [s["service_label"] for s in body["services"]] == ["Auth API", "Search"]
    assert body["data_range"] == {"start": "2025-01-01", "end": "2025-01-02"}


def test_summary_filters(client):
    s = client.get("/api/summary").json()["summary"]
    assert s["total_requests"] == 2500
    assert s["error_rate_pct"] == pytest.approx(0.8)
    assert s["total_valid_cost_usd"] == 15
    one = client.get("/api/summary", params={"service": "AUTH API", "end_date": "2025-01-01"}).json()
    assert one["filters"]["service"] == "auth api"
    assert one["summary"]["total_requests"] == 1000


def test_services_health(client):
    rows = {s["service"]: s for s in client.get("/api/services").json()["services"]}
    assert rows["auth api"]["health"] == "critical"  # 1% error rate
    assert rows["search"]["health"] == "critical"  # 900 ms p95
    assert rows["auth api"]["avg_p95_ms"] == 300  # missing p95 not counted as 0


def test_records_and_daily(client):
    body = client.get("/api/records").json()
    assert body["count"] == 3
    neg = [r for r in body["records"] if r["cost_status"] == "invalid_negative"][0]
    assert neg["raw_cost"] == -4 and neg["cost_usd"] is None
    assert len(body["daily"]) == 2


def test_out_of_range_returns_empty_not_error(client):
    body = client.get("/api/summary", params={"start_date": "2030-01-01"}).json()
    assert body["summary"]["record_count"] == 0
    assert body["summary"]["error_rate_pct"] is None


@pytest.mark.parametrize(
    "params,status,code",
    [
        ({"start_date": "2025-13-01"}, 422, "invalid_parameters"),
        ({"start_date": "2025-01-02", "end_date": "2025-01-01"}, 422, "invalid_date_range"),
        ({"service": "nope"}, 404, "unknown_service"),
    ],
)
def test_invalid_params(client, params, status, code):
    resp = client.get("/api/insights", params=params)
    assert resp.status_code == status
    assert resp.json()["error"]["code"] == code


def test_missing_and_malformed_files(tmp_path):
    missing = TestClient(create_app(data_path=tmp_path / "nope.json", allowed_origins=[]))
    assert missing.get("/api/health").json()["data_loaded"] is False
    resp = missing.get("/api/summary")
    assert resp.status_code == 503 and resp.json()["error"]["code"] == "data_unavailable"

    bad = tmp_path / "bad.json"
    bad.write_text("{not json", encoding="utf-8")
    resp = TestClient(create_app(data_path=bad, allowed_origins=[])).get("/api/summary")
    assert resp.status_code == 503 and resp.json()["error"]["code"] == "invalid_json"


def test_empty_dataset(write_dataset):
    c = TestClient(create_app(data_path=write_dataset([]), allowed_origins=[]))
    assert c.get("/api/summary").json()["summary"]["total_requests"] == 0
    assert c.get("/api/insights").json()["insights"] == []


def test_cors_only_for_configured_origin(client):
    ok = client.get("/api/health", headers={"Origin": "http://localhost:5173"})
    assert ok.headers.get("access-control-allow-origin") == "http://localhost:5173"
    other = client.get("/api/health", headers={"Origin": "http://evil.example"})
    assert "access-control-allow-origin" not in other.headers


def test_source_file_not_modified(write_dataset):
    path = write_dataset(ROWS)
    before = path.read_text(encoding="utf-8")
    TestClient(create_app(data_path=path, allowed_origins=[])).get("/api/records")
    assert path.read_text(encoding="utf-8") == before
    assert json.loads(before) == ROWS


def test_serves_built_dashboard_when_present(write_dataset, tmp_path):
    dist = tmp_path / "dist"
    (dist / "assets").mkdir(parents=True)
    (dist / "index.html").write_text("<!doctype html><title>PulseOps</title>", encoding="utf-8")
    (dist / "assets" / "app.js").write_text("console.log(1)", encoding="utf-8")
    c = TestClient(create_app(data_path=write_dataset(ROWS), allowed_origins=[], static_dir=dist))
    assert "PulseOps" in c.get("/").text
    assert c.get("/assets/app.js").status_code == 200
    assert c.get("/api/health").json()["status"] == "ok"  # API still wins
    missing = c.get("/api/nope")
    assert missing.status_code == 404 and missing.json()["error"]["code"] == "not_found"


def test_no_dashboard_mount_without_build(write_dataset, tmp_path):
    c = TestClient(create_app(data_path=write_dataset(ROWS), allowed_origins=[], static_dir=tmp_path / "missing"))
    assert c.get("/").status_code == 404


def test_origin_regex_allows_only_matching_site(write_dataset):
    rx = r"^https://pulseops-site(-[a-z0-9]+)?\.onrender\.com$"
    c = TestClient(create_app(data_path=write_dataset(ROWS), allowed_origins=[], allowed_origin_regex=rx))
    ok = c.get("/api/health", headers={"Origin": "https://pulseops-site-ab12.onrender.com"})
    assert ok.headers.get("access-control-allow-origin") == "https://pulseops-site-ab12.onrender.com"
    for bad in ("https://evil.onrender.com", "https://pulseops-site.onrender.com.evil.com", "http://pulseops-site.onrender.com"):
        assert "access-control-allow-origin" not in c.get("/api/health", headers={"Origin": bad}).headers
