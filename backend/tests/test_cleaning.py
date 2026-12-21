import copy

import pytest

from app.data_loader import DataSourceError, choose_service_label, clean_records, normalize_service_key
from conftest import rec


def test_exact_duplicates_removed_using_all_fields():
    a = rec("2025-01-01")
    near = rec("2025-01-01", errors=2)  # differs in one field -> kept
    result = clean_records([a, dict(a), near, copy.deepcopy(a)])
    assert result.quality.duplicates_removed == 2
    assert result.quality.valid_records == 2
    assert result.quality.same_day_service_rows == 1


def test_duplicate_key_ignores_field_order():
    a = {"date": "2025-01-01", "service": "X", "requests": 10, "errors": 0}
    b = {"errors": 0, "requests": 10, "service": "X", "date": "2025-01-01"}
    assert clean_records([a, b]).quality.duplicates_removed == 1


def test_service_name_normalization_groups_case_and_whitespace():
    rows = [
        rec("2025-01-01", service="Auth API"),
        rec("2025-01-02", service="auth api"),
        rec("2025-01-03", service="  AUTH   API "),
        rec("2025-01-04", service="Auth API"),
    ]
    result = clean_records(rows)
    assert {r.service for r in result.records} == {"auth api"}
    assert {r.service_label for r in result.records} == {"Auth API"}
    variants = result.quality.service_name_variants
    assert len(variants) == 1 and variants[0]["label"] == "Auth API"


def test_label_is_readable_and_consistent_across_variants():
    assert normalize_service_key("  Billing   Worker ") == "billing worker"
    from collections import Counter

    assert choose_service_label(Counter({"billing-worker": 2, "BILLING-WORKER": 1})) == "Billing Worker"
    assert choose_service_label(Counter({"Payments-API": 1, "payments-api": 30})) == "Payments API"


def test_mixed_case_service_rows_merge_into_one_group():
    rows = [rec("2025-01-01", service="payments-api"), rec("2025-01-02", service="Payments-API")]
    result = clean_records(rows)
    assert {r.service for r in result.records} == {"payments-api"}
    assert result.quality.service_name_variants[0]["variants"] == ["Payments-API", "payments-api"]


def test_negative_cost_is_invalid_preserved_and_not_flipped():
    rows = [rec("2025-01-01", cost=-25.5), rec("2025-01-02", cost=10.0)]
    result = clean_records(rows)
    bad = [r for r in result.records if r.cost_status == "invalid_negative"]
    assert len(bad) == 1
    assert bad[0].cost_usd is None
    assert bad[0].raw_cost == -25.5
    assert result.quality.invalid_cost_count == 1
    assert result.quality.invalid_costs[0]["value"] == -25.5
    total = sum(r.cost_usd for r in result.records if r.cost_status == "valid")
    assert total == 10.0


def test_missing_p95_kept_as_none_not_zero():
    rows = [rec("2025-01-01", p95=None), rec("2025-01-02", p95=...), rec("2025-01-03", p95=300)]
    result = clean_records(rows)
    assert [r.p95_ms for r in result.records] == [None, None, 300.0]
    assert result.quality.missing_p95_count == 2


def test_malformed_records_rejected_and_counted():
    rows = [
        "not a dict",
        {"service": "A", "requests": 1, "errors": 0},  # missing date
        rec("not-a-date"),
        rec("2025-01-01", service="   "),
        rec("2025-01-01", requests=-5),
        rec("2025-01-01", requests=10.5),
        rec("2025-01-01", requests=True),
        rec("2025-01-01", requests=10, errors=11),
        rec("2025-01-01", p95="fast"),
        rec("2025-01-01", cost="cheap"),
        rec("2025-01-01"),  # the only valid row
    ]
    result = clean_records(rows)
    assert result.quality.valid_records == 1
    assert result.quality.rejected_records == 10
    reasons = result.quality.rejection_reasons
    assert reasons["not_an_object"] == 1
    assert reasons["missing_date"] == 1
    assert reasons["invalid_requests"] == 3
    assert reasons["errors_exceed_requests"] == 1
    assert result.quality.total_source_rows == 11


def test_source_is_not_mutated():
    rows = [rec("2025-01-01", service=" auth api ", cost=-3), rec("2025-01-01", service=" auth api ", cost=-3)]
    snapshot = copy.deepcopy(rows)
    clean_records(rows)
    assert rows == snapshot


def test_empty_input_is_valid_and_empty():
    result = clean_records([])
    assert result.records == []
    assert result.quality.total_source_rows == 0


@pytest.mark.parametrize("bad", [None, 42, "text", {"foo": []}])
def test_non_list_input_raises(bad):
    with pytest.raises(DataSourceError):
        clean_records(bad)


def test_records_wrapper_object_supported():
    assert clean_records({"records": [rec("2025-01-01")]}).quality.valid_records == 1


def test_same_day_non_identical_rows_kept_and_reported():
    rows = [rec("2025-01-01", service="api", requests=10), rec("2025-01-01", service="API", requests=99)]
    result = clean_records(rows)
    assert result.quality.valid_records == 2
    detail = result.quality.same_day_service_details[0]
    assert {r["raw_service"] for r in detail["rows"]} == {"api", "API"}
