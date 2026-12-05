"""Read-only ForensIQ MCP server built with the official Python MCP SDK."""

from typing import Any

from mcp.server.mcpserver import MCPServer
from mcp.types import ToolAnnotations

from client import ForensIQApiClient, validate_query, validate_resource_id

_READ_ONLY_ANNOTATIONS = ToolAnnotations(
    read_only_hint=True,
    destructive_hint=False,
    idempotent_hint=True,
)


def create_mcp_server(api_client: ForensIQApiClient | None = None) -> MCPServer:
    """Create and configure the read-only ForensIQ MCPServer."""
    client = api_client or ForensIQApiClient()
    mcp = MCPServer(
        name="forensiq-mcp",
        version="0.1.0",
        instructions=(
            "Read-only forensic assistant tools for ForensIQ. "
            "Always verify cryptographic hashes and the custody ledger before drawing conclusions. "
            "AI assists; hashes decide authenticity."
        ),
    )

    @mcp.tool(
        description=(
            "Recompute the SHA-256 hash of a stored evidence item via the ForensIQ API "
            "and compare it against the recorded baseline hash. "
            "Returns structured JSON with match status, expected hash, and computed hash."
        ),
        annotations=_READ_ONLY_ANNOTATIONS,
    )
    async def verify_evidence(evidence_id: str) -> dict[str, Any]:
        try:
            eid = validate_resource_id(evidence_id, "evidence_id")
        except ValueError as exc:
            return {"ok": False, "error": str(exc), "status_code": 422}
        return await client.verify_evidence(eid)

    @mcp.tool(
        description=(
            "Fetch the append-only chain-of-custody trail for a specific evidence item, "
            "ordered chronologically with actor, action, details, prev_hash, and entry_hash."
        ),
        annotations=_READ_ONLY_ANNOTATIONS,
    )
    async def get_custody_trail(evidence_id: str) -> dict[str, Any]:
        try:
            eid = validate_resource_id(evidence_id, "evidence_id")
        except ValueError as exc:
            return {"ok": False, "error": str(exc), "status_code": 422}
        return await client.get_custody_trail(eid)

    @mcp.tool(
        description=(
            "Walk the entire ForensIQ custody_log hash chain and report whether the chain "
            "is intact or identify the first broken/tampered ledger entry."
        ),
        annotations=_READ_ONLY_ANNOTATIONS,
    )
    async def verify_ledger_chain() -> dict[str, Any]:
        return await client.verify_ledger_chain()

    @mcp.tool(
        description=(
            "Request an AI-generated summary of a forensic case from the ForensIQ backend, "
            "grounded in case metadata, evidence records, and investigator notes."
        ),
        annotations=_READ_ONLY_ANNOTATIONS,
    )
    async def get_case_summary(case_id: str) -> dict[str, Any]:
        try:
            cid = validate_resource_id(case_id, "case_id")
        except ValueError as exc:
            return {"ok": False, "error": str(exc), "status_code": 422}
        return await client.get_case_summary(cid)

    @mcp.tool(
        description=(
            "Query case-scoped RAG context (extracted evidence text and investigator notes) "
            "for a forensic case and return a grounded answer with source citations."
        ),
        annotations=_READ_ONLY_ANNOTATIONS,
    )
    async def search_case_context(case_id: str, query: str) -> dict[str, Any]:
        try:
            cid = validate_resource_id(case_id, "case_id")
            clean_query = validate_query(query)
        except ValueError as exc:
            return {"ok": False, "error": str(exc), "status_code": 422}
        return await client.search_case_context(cid, clean_query)

    return mcp


if __name__ == "__main__":
    create_mcp_server().run()
