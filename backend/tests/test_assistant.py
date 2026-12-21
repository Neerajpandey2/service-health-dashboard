import json

import pytest
from fastapi.testclient import TestClient

from app import assistant
from app.main import create_app
from conftest import rec

ROWS = [
    rec("2025-01-01", service="Auth API", requests=1000, errors=20, p95=300, cost=10),
    rec("2025-01-02", service="Search", requests=500, errors=0, p95=900, cost=-5),
]


@pytest.fixture
def client(write_dataset, monkeypatch):
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    return TestClient(create_app(data_path=write_dataset(ROWS), allowed_origins=["http://localhost:5173"]))


def test_missing_key_returns_clear_error(client):
    resp = client.post("/api/ask", json={"question": "What needs attention?"})
    assert resp.status_code == 400
    assert resp.json()["error"]["code"] == "missing_api_key"


def test_server_env_key_is_never_used(client, monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "env-key-should-not-be-used")
    monkeypatch.setattr(assistant, "_ask_openai", lambda *a: pytest.fail("provider must not be called"))
    resp = client.post("/api/ask", json={"question": "hi"})
    assert resp.status_code == 400 and resp.json()["error"]["code"] == "missing_api_key"


def test_ask_sends_filtered_snapshot_and_header_key(client, monkeypatch):
    seen = {}

    def fake_openai(key, model, user_content):
        seen.update(key=key, model=model, content=user_content)
        return "Search is critical."

    monkeypatch.setattr(assistant, "_ask_openai", fake_openai)
    resp = client.post(
        "/api/ask",
        json={"question": "Which service is worst?", "service": "search", "model": "my-model"},
        headers={"X-AI-Api-Key": "test-key-123"},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["answer"] == "Search is critical."
    assert body["filters"]["service"] == "search"
    assert seen["key"] == "test-key-123" and seen["model"] == "my-model"

    snapshot = json.loads(seen["content"].split("JSON):\n", 1)[1].split("\n\nQuestion:", 1)[0])
    assert snapshot["view"]["service"] == "Search"
    assert [s["service"] for s in snapshot["services"]] == ["search"]
    assert snapshot["summary"]["invalid_cost_records"] == 1  # negative cost excluded, not hidden
    assert snapshot["data_quality"]["invalid_costs"][0]["value"] == -5


def test_default_models_and_anthropic_route(client, monkeypatch):
    calls = []
    monkeypatch.setattr(assistant, "_ask_anthropic", lambda k, m, c: calls.append(m) or "ok")
    resp = client.post("/api/ask", json={"question": "hi", "provider": "anthropic"}, headers={"X-AI-Api-Key": "k"})
    assert resp.status_code == 200 and calls == ["claude-opus-5-5"]


def test_provider_errors_are_mapped_without_leaking_key(client, monkeypatch):
    def boom(key, model, content):
        raise assistant.AssistantError(401, "invalid_api_key", "OpenAI rejected the API key. Check it in Settings.")

    monkeypatch.setattr(assistant, "_ask_openai", boom)
    resp = client.post("/api/ask", json={"question": "hi"}, headers={"X-AI-Api-Key": "secret-abc"})
    assert resp.status_code == 401
    assert "secret-abc" not in resp.text


@pytest.mark.parametrize(
    "payload,code",
    [
        ({"question": ""}, "invalid_parameters"),
        ({"question": "x" * 1001}, "invalid_parameters"),
        ({"question": "hi", "provider": "other"}, "invalid_parameters"),
        ({"question": "hi", "service": "nope"}, "unknown_service"),
        ({"question": "hi", "start_date": "2025-02-01", "end_date": "2025-01-01"}, "invalid_date_range"),
    ],
)
def test_ask_validation(client, payload, code):
    resp = client.post("/api/ask", json=payload, headers={"X-AI-Api-Key": "k"})
    assert resp.json()["error"]["code"] == code


def test_cors_allows_key_header_for_frontend(client):
    resp = client.options(
        "/api/ask",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "content-type,x-ai-api-key",
        },
    )
    assert resp.status_code == 200
    assert "x-ai-api-key" in resp.headers["access-control-allow-headers"].lower()
