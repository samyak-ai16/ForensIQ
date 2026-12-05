"""Webhook notifier service that posts signed forensic events to n8n."""

import enum
import hashlib
import hmac
import json
import logging
from datetime import UTC, datetime
from typing import Any

import httpx

from app.core.config import settings

logger = logging.getLogger("forensiq.n8n")


class ForensicEventType(enum.StrEnum):
    """Supported forensic automation events emitted to n8n."""

    CUSTODY_TRANSFER = "custody_transfer"
    INTEGRITY_VERIFICATION_FAILED = "integrity_verification_failed"
    LEDGER_VERIFICATION_FAILED = "ledger_verification_failed"
    CRITICAL_CASE_CREATED = "critical_case_created"


def sign_payload(body: bytes, secret: str) -> str:
    """Compute HMAC-SHA256 signature header value for a JSON payload."""
    digest = hmac.new(secret.encode("utf-8"), body, hashlib.sha256).hexdigest()
    return f"sha256={digest}"


class N8nNotifier:
    """HTTP webhook client for dispatching signed forensic event notifications to n8n."""

    def __init__(
        self,
        webhook_url: str | None = None,
        secret: str | None = None,
        timeout_seconds: float | None = None,
        max_retries: int | None = None,
        frontend_base_url: str | None = None,
        http_client: httpx.Client | None = None,
    ) -> None:
        self.webhook_url = (
            settings.N8N_WEBHOOK_URL if webhook_url is None else webhook_url
        ).strip()
        self.secret = settings.N8N_WEBHOOK_SECRET if secret is None else secret
        self.timeout_seconds = (
            settings.N8N_TIMEOUT_SECONDS
            if timeout_seconds is None
            else timeout_seconds
        )
        self.max_retries = (
            settings.N8N_MAX_RETRIES if max_retries is None else max_retries
        )
        self.frontend_base_url = (
            settings.FRONTEND_BASE_URL
            if frontend_base_url is None
            else frontend_base_url
        ).rstrip("/")
        self._http_client = http_client

    def notify(
        self,
        event_type: ForensicEventType | str,
        *,
        case_id: str | None = None,
        case_number: str | None = None,
        evidence_id: str | None = None,
        evidence_filename: str | None = None,
        details: dict[str, Any] | None = None,
    ) -> bool:
        """Send a signed event payload to n8n; fails silently when unset or unreachable."""
        if not self.webhook_url:
            return False

        event_name = str(event_type)
        case_url = f"{self.frontend_base_url}/cases/{case_id}" if case_id else None
        payload: dict[str, Any] = {
            "event_type": event_name,
            "timestamp": datetime.now(UTC).isoformat(),
            "case_id": case_id,
            "case_number": case_number,
            "evidence_id": evidence_id,
            "evidence_filename": evidence_filename,
            "details": details or {},
            "case_url": case_url,
        }
        body = json.dumps(payload, sort_keys=True, separators=(",", ":")).encode("utf-8")

        headers: dict[str, str] = {
            "Content-Type": "application/json",
            "X-ForensIQ-Event": event_name,
        }
        if self.secret:
            headers["X-ForensIQ-Secret"] = self.secret
            headers["X-ForensIQ-Signature"] = sign_payload(body, self.secret)

        attempts = max(1, 1 + self.max_retries)
        for attempt in range(1, attempts + 1):
            try:
                response = self._post(body, headers)
                if 200 <= response.status_code < 300:
                    return True
                logger.warning(
                    "n8n webhook attempt %s/%s returned HTTP %s for event=%s",
                    attempt,
                    attempts,
                    response.status_code,
                    event_name,
                )
                if response.status_code < 500:
                    return False
            except httpx.HTTPError as exc:
                logger.warning(
                    "n8n webhook attempt %s/%s failed (%s) for event=%s",
                    attempt,
                    attempts,
                    type(exc).__name__,
                    event_name,
                )

        return False

    def _post(self, body: bytes, headers: dict[str, str]) -> httpx.Response:
        if self._http_client is not None:
            return self._http_client.post(
                self.webhook_url,
                content=body,
                headers=headers,
                timeout=self.timeout_seconds,
            )
        with httpx.Client(timeout=self.timeout_seconds) as client:
            return client.post(self.webhook_url, content=body, headers=headers)


def get_n8n_notifier() -> N8nNotifier:
    """Return a default N8nNotifier configured from application settings."""
    return N8nNotifier()
