"""Tests for case-scoped RAG Q&A (mocked LLM), rate limiting, and PDF report generation."""

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.rate_limit import ai_rate_limiter
from app.db.models.user import UserRole
from app.main import app
from app.services.llm_service import (
    LLMService,
    deterministic_hash_embedding,
    get_llm_service,
)
from app.tests.conftest import create_user_with_headers


class MockLLMService(LLMService):
    """Deterministic in-memory LLM stub for testing RAG and PDF reports."""

    def generate(self, system_prompt: str, user_prompt: str) -> str:
        assert "ONLY the provided case context" in system_prompt
        if "198.51.100.44" in user_prompt:
            return "Source indicates SSH access from 198.51.100.44."
        return "Summary based strictly on provided case context."

    def embed(self, text: str) -> list[float]:
        return deterministic_hash_embedding(text)


def test_rag_ask_returns_sources_and_isolates_cases(
    client: TestClient, db_session: Session
) -> None:
    app.dependency_overrides[get_llm_service] = lambda: MockLLMService()
    try:
        _, inv_headers = create_user_with_headers(
            db_session, name="Inv AI", email="inv_ai@forensiq.lab", role=UserRole.INVESTIGATOR
        )

        case_a = client.post(
            "/api/v1/cases", headers=inv_headers, json={"title": "Case Alpha"}
        ).json()["id"]
        case_b = client.post(
            "/api/v1/cases", headers=inv_headers, json={"title": "Case Beta"}
        ).json()["id"]

        up_a = client.post(
            f"/api/v1/cases/{case_a}/evidence",
            headers=inv_headers,
            files={
                "file": (
                    "ssh_alpha.log",
                    b"Accepted publickey for deploy from 198.51.100.44 port 51219",
                    "text/plain",
                )
            },
        )
        assert up_a.status_code == 201
        ev_a_id = up_a.json()["id"]

        up_b = client.post(
            f"/api/v1/cases/{case_b}/evidence",
            headers=inv_headers,
            files={
                "file": (
                    "beta_secret.txt",
                    b"Unrelated Case Beta token SECRET-BETA-999",
                    "text/plain",
                )
            },
        )
        assert up_b.status_code == 201

        ask_resp = client.post(
            f"/api/v1/cases/{case_a}/ask",
            headers=inv_headers,
            json={"question": "Which IP accessed deploy via SSH?"},
        )
        assert ask_resp.status_code == 200
        data = ask_resp.json()
        assert "198.51.100.44" in data["answer"]
        assert data["disclaimer"] == "AI assists; hashes decide authenticity."
        assert len(data["sources"]) >= 1
        assert all(src["source_id"] == ev_a_id for src in data["sources"])
    finally:
        app.dependency_overrides.pop(get_llm_service, None)


def test_report_generation_pdf_download_and_rate_limit(
    client: TestClient,
    db_session: Session,
    monkeypatch,
) -> None:
    app.dependency_overrides[get_llm_service] = lambda: MockLLMService()
    try:
        _, inv_headers = create_user_with_headers(
            db_session, name="Inv Rpt", email="inv_rpt@forensiq.lab", role=UserRole.INVESTIGATOR
        )
        case_id = client.post(
            "/api/v1/cases",
            headers=inv_headers,
            json={"case_number": "FIQ-2026-777", "title": "Report Case"},
        ).json()["id"]

        client.post(
            f"/api/v1/cases/{case_id}/evidence",
            headers=inv_headers,
            files={"file": ("trace.txt", b"kernel trace line 1", "text/plain")},
        )

        # Before generating, PDF download returns 404
        missing_pdf = client.get(
            f"/api/v1/cases/{case_id}/report/download", headers=inv_headers
        )
        assert missing_pdf.status_code == 404

        gen_resp = client.post(f"/api/v1/cases/{case_id}/report", headers=inv_headers)
        assert gen_resp.status_code == 201
        assert gen_resp.json()["case_id"] == case_id

        pdf_resp = client.get(
            f"/api/v1/cases/{case_id}/report/download", headers=inv_headers
        )
        assert pdf_resp.status_code == 200
        assert pdf_resp.headers["content-type"] == "application/pdf"
        assert pdf_resp.content.startswith(b"%PDF-")

        # Rate limit enforcement
        ai_rate_limiter.reset()
        monkeypatch.setattr(settings, "AI_RATE_LIMIT_PER_MINUTE", 1)
        first = client.post(f"/api/v1/cases/{case_id}/summarize", headers=inv_headers)
        second = client.post(f"/api/v1/cases/{case_id}/summarize", headers=inv_headers)
        assert first.status_code == 200
        assert second.status_code == 429
    finally:
        app.dependency_overrides.pop(get_llm_service, None)
