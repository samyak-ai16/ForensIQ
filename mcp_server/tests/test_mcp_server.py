"""Tests for the read-only ForensIQ MCP server and API client."""

import asyncio
import json
from typing import Any

import httpx

from client import ForensIQApiClient
from server import create_mcp_server


def _extract_result_json(call_result: Any) -> dict[str, Any]:
    """Extract structured dict from MCPServer.call_tool return value."""
    if isinstance(call_result, dict):
        return call_result
    if (
        isinstance(call_result, tuple)
        and len(call_result) >= 2
        and isinstance(call_result[1], dict)
    ):
        return call_result[1]
    contents = call_result.content if hasattr(call_result, "content") else call_result
    text = contents[0].text
    return json.loads(text)


def test_only_read_only_tools_registered() -> None:
    mcp = create_mcp_server(ForensIQApiClient(base_url="http://test/api/v1", service_token="tok"))
    tools = asyncio.run(mcp.list_tools())
    names = sorted(t.name for t in tools)
    assert names == [
        "get_case_summary",
        "get_custody_trail",
        "search_case_context",
        "verify_evidence",
        "verify_ledger_chain",
    ]
    for tool in tools:
        assert tool.annotations is not None
        assert tool.annotations.read_only_hint is True
        assert tool.annotations.destructive_hint is False


def test_mcp_tools_call_backend_with_service_token() -> None:
    seen_requests: list[tuple[str, str, str | None]] = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen_requests.append(
            (request.method, request.url.path, request.headers.get("authorization"))
        )
        if request.url.path == "/api/v1/evidence/12/verify":
            return httpx.Response(
                200,
                json={
                    "evidence_id": "12",
                    "verified": True,
                    "expected_sha256": "abc123",
                    "computed_sha256": "abc123",
                },
            )
        if request.url.path == "/api/v1/evidence/12/custody":
            return httpx.Response(
                200,
                json=[{"id": "log-1", "action": "upload", "entry_hash": "hash-1"}],
            )
        if request.url.path == "/api/v1/ledger/verify":
            return httpx.Response(200, json={"valid": True, "checked_entries": 4})
        if request.url.path == "/api/v1/cases/case-9/summarize":
            return httpx.Response(200, json={"case_id": "case-9", "summary": "Case summary"})
        if request.url.path == "/api/v1/cases/case-9/ask":
            body = json.loads(request.content.decode("utf-8"))
            assert body == {"question": "What IP appeared in ssh logs?"}
            return httpx.Response(
                200,
                json={"answer": "192.168.1.50", "sources": [{"source_id": "12"}]},
            )
        return httpx.Response(404, json={"detail": "Not found"})

    api_client = ForensIQApiClient(
        base_url="http://backend.local/api/v1",
        service_token="svc-jwt-token",
        transport=httpx.MockTransport(handler),
    )
    mcp = create_mcp_server(api_client)

    res_verify = _extract_result_json(
        asyncio.run(mcp.call_tool("verify_evidence", {"evidence_id": "12"}))
    )
    assert res_verify["ok"] is True
    assert res_verify["data"]["verified"] is True

    res_custody = _extract_result_json(
        asyncio.run(mcp.call_tool("get_custody_trail", {"evidence_id": "12"}))
    )
    assert res_custody["ok"] is True
    assert len(res_custody["data"]["items"]) == 1

    res_ledger = _extract_result_json(
        asyncio.run(mcp.call_tool("verify_ledger_chain", {}))
    )
    assert res_ledger["ok"] is True
    assert res_ledger["data"]["valid"] is True

    res_summary = _extract_result_json(
        asyncio.run(mcp.call_tool("get_case_summary", {"case_id": "case-9"}))
    )
    assert res_summary["ok"] is True
    assert res_summary["data"]["summary"] == "Case summary"

    res_ask = _extract_result_json(
        asyncio.run(
            mcp.call_tool(
                "search_case_context",
                {"case_id": "case-9", "query": "What IP appeared in ssh logs?"},
            )
        )
    )
    assert res_ask["ok"] is True
    assert res_ask["data"]["answer"] == "192.168.1.50"

    assert all(auth == "Bearer svc-jwt-token" for _, _, auth in seen_requests)


def test_mcp_tools_reject_invalid_inputs_and_handle_http_errors() -> None:
    def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(404, json={"error": {"message": "Evidence not found"}})

    api_client = ForensIQApiClient(
        base_url="http://backend.local/api/v1",
        service_token="svc-jwt-token",
        transport=httpx.MockTransport(handler),
    )
    mcp = create_mcp_server(api_client)

    bad_id = _extract_result_json(
        asyncio.run(mcp.call_tool("verify_evidence", {"evidence_id": "../etc/passwd"}))
    )
    assert bad_id["ok"] is False
    assert bad_id["status_code"] == 422

    empty_query = _extract_result_json(
        asyncio.run(mcp.call_tool("search_case_context", {"case_id": "12", "query": "   "}))
    )
    assert empty_query["ok"] is False
    assert empty_query["status_code"] == 422

    not_found = _extract_result_json(
        asyncio.run(mcp.call_tool("verify_evidence", {"evidence_id": "999"}))
    )
    assert not_found["ok"] is False
    assert not_found["status_code"] == 404
    assert "Evidence not found" in not_found["error"]
