"""Pydantic response models. Every endpoint response is validated against one."""

from __future__ import annotations

from datetime import date, datetime
from typing import Any, Literal, Optional

from pydantic import BaseModel, Field

Health = Literal["critical", "warning", "healthy", "no_data"]
Severity = Literal["critical", "warning", "healthy", "info"]


class DateRange(BaseModel):
    start: Optional[str] = None
    end: Optional[str] = None


class AppliedFilters(BaseModel):
    service: Optional[str] = None
    start_date: Optional[str] = None
    end_date: Optional[str] = None


class HealthResponse(BaseModel):
    status: Literal["ok"]
    version: str
    data_loaded: bool
    record_count: int
    message: Optional[str] = None


class SummaryData(BaseModel):
    total_requests: int
    total_errors: int
    error_rate_pct: Optional[float]
    total_valid_cost_usd: float
    valid_cost_records: int
    invalid_cost_records: int
    missing_cost_records: int
    services_needing_attention: int
    services_critical: int
    services_warning: int
    services_total: int
    record_count: int
    days_with_data: int


class SummaryResponse(BaseModel):
    filters: AppliedFilters
    data_range: DateRange
    summary: SummaryData


class ServiceAggregate(BaseModel):
    service: str
    service_label: str
    health: Health
    health_reasons: list[str]
    total_requests: int
    total_errors: int
    error_rate_pct: Optional[float]
    avg_p95_ms: Optional[float]
    p95_observations: int
    missing_p95_count: int
    valid_cost_usd: float
    invalid_cost_count: int
    missing_cost_count: int
    record_count: int


class ServicesResponse(BaseModel):
    filters: AppliedFilters
    data_range: DateRange
    services: list[ServiceAggregate]


class RecordOut(BaseModel):
    date: str
    service: str
    service_label: str
    requests: int
    errors: int
    error_rate_pct: Optional[float]
    p95_ms: Optional[float]
    cost_usd: Optional[float]
    cost_status: Literal["valid", "invalid_negative", "missing"]
    raw_cost: Any = None
    source_index: int


class DailyPoint(BaseModel):
    date: str
    requests: Optional[int]
    errors: Optional[int]
    error_rate_pct: Optional[float]
    p95_ms: Optional[float]
    p95_observations: int
    valid_cost_usd: Optional[float]


class RecordsResponse(BaseModel):
    filters: AppliedFilters
    data_range: DateRange
    count: int
    records: list[RecordOut]
    daily: list[DailyPoint]


class Insight(BaseModel):
    id: str
    severity: Severity
    title: str
    detail: str
    service: Optional[str] = None
    service_label: Optional[str] = None
    value: Optional[float] = None
    unit: Optional[str] = None


class TrendService(BaseModel):
    service: str
    service_label: str
    first_half_observations: int
    second_half_observations: int
    sufficient_data: bool
    first_half_avg_p95_ms: Optional[float]
    second_half_avg_p95_ms: Optional[float]
    change_pct: Optional[float]
    increasing: bool


class TrendInfo(BaseModel):
    method: str
    first_half: Optional[DateRange]
    second_half: Optional[DateRange]
    services: list[TrendService]


class ThresholdLevel(BaseModel):
    error_rate_pct: float
    p95_ms: float


class Thresholds(BaseModel):
    critical: ThresholdLevel
    warning: ThresholdLevel
    note: str


class InsightsResponse(BaseModel):
    filters: AppliedFilters
    data_range: DateRange
    insights: list[Insight]
    latency_trend: TrendInfo
    thresholds: Thresholds


class ServiceOption(BaseModel):
    service: str
    service_label: str


class RejectedExample(BaseModel):
    source_index: int
    reason: str


class InvalidCost(BaseModel):
    source_index: int
    date: str
    service: str
    service_label: str
    value: Any


class NameVariant(BaseModel):
    service: str
    label: str
    variants: list[str]


class CollisionRow(BaseModel):
    source_index: int
    raw_service: Optional[str] = None
    requests: int
    errors: int
    p95_ms: Optional[float] = None


class SameDayCollision(BaseModel):
    date: str
    service: str
    service_label: str
    rows: list[CollisionRow]


class DataQualityOut(BaseModel):
    total_source_rows: int
    valid_records: int
    duplicates_removed: int
    rejected_records: int
    rejection_reasons: dict[str, int]
    rejected_examples: list[RejectedExample]
    invalid_cost_count: int
    invalid_costs: list[InvalidCost]
    missing_cost_count: int
    missing_p95_count: int
    service_name_variants: list[NameVariant]
    same_day_service_rows: int
    same_day_service_details: list[SameDayCollision]


class MetadataResponse(BaseModel):
    services: list[ServiceOption]
    data_range: DateRange
    data_quality: DataQualityOut
    thresholds: Thresholds
    loaded_at: datetime
    source_modified_at: datetime


class ErrorBody(BaseModel):
    code: str
    message: str
    details: Optional[Any] = None


class ErrorResponse(BaseModel):
    error: ErrorBody


class AskRequest(BaseModel):
    question: str = Field(min_length=1, max_length=1000)
    provider: Literal["openai", "anthropic"] = "openai"
    model: Optional[str] = Field(default=None, max_length=100)
    service: Optional[str] = None
    start_date: Optional[date] = None
    end_date: Optional[date] = None


class AskResponse(BaseModel):
    answer: str
    provider: str
    model: str
    filters: AppliedFilters
