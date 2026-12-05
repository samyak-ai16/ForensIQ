"""Authenticated HTTP client for calling the ForensIQ REST API from MCP tools."""

import os
import re
from typing import Any

import httpx

_SAFE_ID_PATTERN = re.compile(r"^[A-Za-z0-9_-]{1,64}$")


def validate_resource_id(value: str, label: str = "id") -> str:
    """Validate an evidence or case identifier to prevent empty or path-traversal inputs."""
    if not isinstance(value, str):
        raise ValueError(f"{label} must be a string")
    cleaned = value.strip()
    if not cleaned or not _SAFE_ID_PATTERN.fullmatch(cleaned):
        raise ValueError(
            f"Invalid {label}: expected 1-64 alphanumeric, hyphen, or underscore characters"
        )
    return cleaned


def validate_query(query: str) -> str:
    """Validate a natural-language RAG search question."""
    if not isinstance(query, str):
        raise ValueError("query must be a string")
    cleaned = query.strip()
    if not cleaned:
        raise ValueError("query must not be empty")
    if len(cleaned) > 2000:
        raise ValueError("query must not exceed 2000 characters")
    return cleaned


class ForensIQApiClient:
    """Thin HTTP client wrapping ForensIQ read-only / verification API endpoints."""

    def __init__(
        self,
        base_url: str | None = None,
        service_token: str | None = None,
        timeout_seconds: float | None = None,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        resolved_base = (
            base_url
            if base_url is not None
            else os.getenv("FORENSIQ_API_BASE_URL", "http://localhost:8000/api/v1")
        ).rstrip("/")
        resolved_token = (
            service_token
            if service_token is not None
            else os.getenv("FORENSIQ_SERVICE_TOKEN", "")
        ).strip()
        resolved_timeout = (
            timeout_seconds
            if timeout_seconds is not None
            else float(os.getenv("FORENSIQ_HTTP_TIMEOUT", "10.0"))
        )

        self.base_url = resolved_base
        self.service_token = resolved_token
        self.timeout_seconds = resolved_timeout
        self._transport = transport

    def _headers(self) -> dict[str, str]:
        headers = {"Accept": "application/json"}
        if self.service_token:
            headers["Authorization"] = f"Bearer {self.service_token}"
        return headers

    async def _request(
        self,
        method: str,
        path: str,
        *,
        json_body: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        if not self.service_token:
            return {
                "ok": False,
                "error": "FORENSIQ_SERVICE_TOKEN is not configured",
                "status_code": None,
            }

        try:
            async with httpx.AsyncClient(
                base_url=self.base_url,
                headers=self._headers(),
                timeout=self.timeout_seconds,
                transport=self._transport,
            ) as client:
                response = await client.request(method, path, json=json_body)
        except httpx.HTTPError as exc:
            return {
                "ok": False,
                "error": f"Backend request failed: {type(exc).__name__}",
                "status_code": None,
            }

        if response.status_code >= 400:
            detail: Any
            try:
                payload = response.json()
                detail = payload.get("error", {}).get("message") or payload.get("detail") or payload
            except ValueError:
                detail = response.text or response.reason_phrase
            return {
                "ok": False,
                "error": str(detail),
                "status_code": response.status_code,
            }

        data = response.json()
        if isinstance(data, dict):
            return {"ok": True, "data": data}
        return {"ok": True, "data": {"items": data}}

    async def verify_evidence(self, evidence_id: str) -> dict[str, Any]:
        eid = validate_resource_id(evidence_id, "evidence_id")
        return await self._request("POST", f"/evidence/{eid}/verify")

    async def get_custody_trail(self, evidence_id: str) -> dict[str, Any]:
        eid = validate_resource_id(evidence_id, "evidence_id")
        return await self._request("GET", f"/evidence/{eid}/custody")

    async def verify_ledger_chain(self) -> dict[str, Any]:
        return await self._request("GET", "/ledger/verify")

    async def get_case_summary(self, case_id: str) -> dict[str, Any]:
        cid = validate_resource_id(case_id, "case_id")
        return await self._request("POST", f"/cases/{cid}/summarize")

    async def search_case_context(self, case_id: str, query: str) -> dict[str, Any]:
        cid = validate_resource_id(case_id, "case_id")
        clean_query = validate_query(query)
        return await self._request(
            "POST",
            f"/cases/{cid}/ask",
            json_body={"question": clean_query},
        )
