"""'Ask AI' — answers questions about the dashboard using an LLM the user picks.

The model only sees a compact JSON snapshot of the *cleaned, filtered* data
(the same numbers the dashboard shows), so answers stay grounded in it.
The API key comes only from the request (the key the user saved in Settings).
Server environment variables are deliberately NOT used, so a machine's own key is
never spent silently. The backend never logs or stores the key.
"""

from __future__ import annotations

import json
from datetime import date
from typing import Optional, Sequence

from . import analytics
from .data_loader import CleanRecord, DataQuality

PROVIDERS = {
    "openai": {"label": "OpenAI (ChatGPT)", "default_model": "gpt-4o-mini"},
    "anthropic": {"label": "Anthropic (Claude)", "default_model": "claude-opus-5-5"},
}

SYSTEM_PROMPT = """You are PulseOps Assistant, helping an operations lead review service health and cost.
Answer ONLY from the dashboard snapshot JSON provided in the user message. It contains already-cleaned data:
KPI summary, per-service aggregates with health labels, auto-generated insights, the latency trend comparison,
a daily series, and a data-quality report.

Rules:
- Use exact numbers from the snapshot; do not invent data, dates or services that are not in it.
- If the snapshot cannot answer the question, say so and suggest which filter or view would help.
- Health thresholds are dashboard heuristics (critical: error rate >= 1% or avg p95 >= 800 ms; warning: >= 0.5% or >= 400 ms).
- Mention relevant data-quality caveats (excluded negative costs, missing p95, flagged rows) when they affect the answer.
- Be concise and practical: lead with the answer, then 2-5 short bullet points. Plain text or simple markdown."""


class AssistantError(Exception):
    def __init__(self, status: int, code: str, message: str):
        super().__init__(message)
        self.status = status
        self.code = code
        self.message = message


def build_snapshot(
    records: Sequence[CleanRecord],
    quality: DataQuality,
    service_label: Optional[str],
    start: Optional[date],
    end: Optional[date],
) -> str:
    lo, hi = analytics.effective_range(records, start, end)
    snapshot = {
        "view": {
            "service": service_label or "All services",
            "date_range": [lo.isoformat() if lo else None, hi.isoformat() if hi else None],
        },
        "summary": analytics.summarize(records),
        "services": analytics.aggregate_services(records),
        "insights": [
            {k: i[k] for k in ("severity", "title", "detail")} for i in analytics.build_insights(records, start, end)
        ],
        "latency_trend": analytics.latency_trends(records, start, end),
        "daily": analytics.daily_series(records, start, end),
        "data_quality": {
            "total_source_rows": quality.total_source_rows,
            "valid_records": quality.valid_records,
            "duplicates_removed": quality.duplicates_removed,
            "rejected_records": quality.rejected_records,
            "invalid_costs": quality.invalid_costs,
            "missing_p95_count": quality.missing_p95_count,
            "service_names_merged": quality.service_name_variants,
            "same_day_service_rows_flagged_for_review": quality.same_day_service_details,
        },
        "thresholds": analytics.THRESHOLDS,
    }
    return json.dumps(snapshot, default=str, separators=(",", ":"))


def _resolve_key(api_key: Optional[str]) -> Optional[str]:
    key = (api_key or "").strip()
    return key or None


def ask(provider: str, question: str, snapshot: str, api_key: Optional[str], model: Optional[str]) -> dict:
    if provider not in PROVIDERS:
        raise AssistantError(422, "invalid_provider", f"Unknown provider '{provider}'.")
    key = _resolve_key(api_key)
    if not key:
        raise AssistantError(
            400,
            "missing_api_key",
            f"No API key set. Open Settings and add your {PROVIDERS[provider]['label']} API key.",
        )
    model = (model or "").strip() or PROVIDERS[provider]["default_model"]
    user_content = f"Dashboard snapshot (JSON):\n{snapshot}\n\nQuestion: {question}"
    if provider == "openai":
        answer = _ask_openai(key, model, user_content)
    else:
        answer = _ask_anthropic(key, model, user_content)
    return {"answer": answer, "provider": provider, "model": model}


def _ask_openai(key: str, model: str, user_content: str) -> str:
    import openai

    client = openai.OpenAI(api_key=key, timeout=90.0, max_retries=1)
    try:
        response = client.responses.create(model=model, instructions=SYSTEM_PROMPT, input=user_content)
    except openai.AuthenticationError as exc:
        raise AssistantError(401, "invalid_api_key", "OpenAI rejected the API key. Check it in Settings.") from exc
    except openai.PermissionDeniedError as exc:
        raise AssistantError(403, "permission_denied", "This OpenAI key cannot use that model.") from exc
    except openai.NotFoundError as exc:
        raise AssistantError(400, "unknown_model", f"OpenAI model '{model}' was not found. Change it in Settings.") from exc
    except openai.RateLimitError as exc:
        raise AssistantError(429, "rate_limited", "OpenAI rate limit or quota reached. Try again later.") from exc
    except openai.BadRequestError as exc:
        raise AssistantError(400, "provider_bad_request", f"OpenAI rejected the request: {_short(exc)}") from exc
    except openai.APIConnectionError as exc:
        raise AssistantError(502, "provider_unreachable", "Could not reach OpenAI.") from exc
    except openai.APIStatusError as exc:
        raise AssistantError(502, "provider_error", f"OpenAI returned an error ({exc.status_code}).") from exc
    text = (response.output_text or "").strip()
    if not text:
        raise AssistantError(502, "empty_answer", "The model returned an empty answer.")
    return text


def _ask_anthropic(key: str, model: str, user_content: str) -> str:
    import anthropic

    client = anthropic.Anthropic(api_key=key, timeout=120.0, max_retries=1)
    try:
        response = client.beta.messages.create(
            model=model,
            max_tokens=16000,
            system=SYSTEM_PROMPT,
            output_config={"effort": "low"},  # short data Q&A; thinking stays adaptive
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",  # retry on a fallback model if the request is declined
            messages=[{"role": "user", "content": user_content}],
        )
    except anthropic.AuthenticationError as exc:
        raise AssistantError(401, "invalid_api_key", "Anthropic rejected the API key. Check it in Settings.") from exc
    except anthropic.PermissionDeniedError as exc:
        raise AssistantError(403, "permission_denied", "This Anthropic key cannot use that model.") from exc
    except anthropic.NotFoundError as exc:
        raise AssistantError(400, "unknown_model", f"Claude model '{model}' was not found. Change it in Settings.") from exc
    except anthropic.RateLimitError as exc:
        raise AssistantError(429, "rate_limited", "Anthropic rate limit reached. Try again later.") from exc
    except anthropic.BadRequestError as exc:
        raise AssistantError(400, "provider_bad_request", f"Anthropic rejected the request: {_short(exc)}") from exc
    except anthropic.APIConnectionError as exc:
        raise AssistantError(502, "provider_unreachable", "Could not reach Anthropic.") from exc
    except anthropic.APIStatusError as exc:
        raise AssistantError(502, "provider_error", f"Anthropic returned an error ({exc.status_code}).") from exc
    if response.stop_reason == "refusal":
        raise AssistantError(422, "refused", "The model declined to answer this question.")
    text = "".join(b.text for b in response.content if b.type == "text").strip()
    if not text:
        raise AssistantError(502, "empty_answer", "The model returned an empty answer.")
    return text


def _short(exc: Exception) -> str:
    message = getattr(exc, "message", None) or str(exc)
    return message[:200]
