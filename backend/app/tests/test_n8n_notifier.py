"""Unit tests for the n8n webhook notifier service (HTTP mocked)."""

import json

import httpx

from app.services.n8n_notifier import ForensicEventType, N8nNotifier, sign_payload


def test_notifier_skips_silently_when_url_unset() -> None:
    called = False

    def handler(_request: httpx.Request) -> httpx.Response:
        nonlocal called
        called = True
        return httpx.Response(200)

    client = httpx.Client(transport=httpx.MockTransport(handler))
    notifier = N8nNotifier(webhook_url="", http_client=client)

    sent = notifier.notify(
        ForensicEventType.CRITICAL_CASE_CREATED,
        case_id="case-1",
        case_number="FIQ-2026-001",
    )

    assert sent is False
    assert called is False


def test_notifier_sends_signed_json_and_headers() -> None:
    captured: dict[str, object] = {}

    def handler(request: httpx.Request) -> httpx.Response:
        captured["headers"] = dict(request.headers)
        captured["body"] = request.content
        return httpx.Response(200, json={"status": "accepted"})

    secret = "super-secret-token"
    client = httpx.Client(transport=httpx.MockTransport(handler))
    notifier = N8nNotifier(
        webhook_url="https://n8n.local/webhook/forensiq-events",
        secret=secret,
        frontend_base_url="http://localhost:5173",
        http_client=client,
    )

    sent = notifier.notify(
        ForensicEventType.INTEGRITY_VERIFICATION_FAILED,
        case_id="c-123",
        case_number="FIQ-2026-014",
        evidence_id="ev-45",
        evidence_filename="disk_image.dd",
        details={"expected": "abc", "computed": "def"},
    )

    assert sent is True
    headers = captured["headers"]
    body = captured["body"]
    assert isinstance(headers, dict)
    assert isinstance(body, bytes)
    assert headers["x-forensiq-secret"] == secret
    assert headers["x-forensiq-signature"] == sign_payload(body, secret)
    assert headers["x-forensiq-event"] == "integrity_verification_failed"

    parsed = json.loads(body.decode("utf-8"))
    assert parsed["case_number"] == "FIQ-2026-014"
    assert parsed["evidence_filename"] == "disk_image.dd"
    assert parsed["case_url"] == "http://localhost:5173/cases/c-123"


def test_notifier_retries_on_transient_failure() -> None:
    attempts = 0

    def handler(_request: httpx.Request) -> httpx.Response:
        nonlocal attempts
        attempts += 1
        if attempts < 2:
            return httpx.Response(503, text="Service Unavailable")
        return httpx.Response(202, json={"ok": True})

    client = httpx.Client(transport=httpx.MockTransport(handler))
    notifier = N8nNotifier(
        webhook_url="https://n8n.local/webhook/forensiq-events",
        secret="sec",
        max_retries=2,
        http_client=client,
    )

    sent = notifier.notify(
        ForensicEventType.CUSTODY_TRANSFER,
        case_id="c-1",
        evidence_id="e-2",
    )

    assert sent is True
    assert attempts == 2


def test_notifier_fails_silently_when_retries_exhausted() -> None:
    attempts = 0

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal attempts
        attempts += 1
        raise httpx.ConnectTimeout("timed out", request=request)

    client = httpx.Client(transport=httpx.MockTransport(handler))
    notifier = N8nNotifier(
        webhook_url="https://n8n.local/webhook/forensiq-events",
        max_retries=2,
        http_client=client,
    )

    sent = notifier.notify(ForensicEventType.LEDGER_VERIFICATION_FAILED)

    assert sent is False
    assert attempts == 3
