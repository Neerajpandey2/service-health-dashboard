import json
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))


def rec(day, service="Auth API", requests=1000, errors=1, p95=200, cost=10.0, **extra):
    row = {"date": day, "service": service, "requests": requests, "errors": errors}
    if p95 is not ...:
        row["p95_ms"] = p95
    if cost is not ...:
        row["cost_usd"] = cost
    row.update(extra)
    return row


@pytest.fixture
def make_record():
    return rec


@pytest.fixture
def write_dataset(tmp_path):
    def _write(rows):
        path = tmp_path / "service-usage.json"
        path.write_text(json.dumps(rows), encoding="utf-8")
        return path

    return _write
