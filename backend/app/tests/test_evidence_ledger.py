"""Tests for SHA-256 hashing, evidence upload validation, verification, and tamper ledger."""

from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.models.custody_log import CustodyLog
from app.db.models.evidence import Evidence
from app.db.models.user import UserRole
from app.services.hashing import compute_file_sha256
from app.services.ledger_service import verify_ledger_chain
from app.tests.conftest import create_user_with_headers


def test_hash_determinism(tmp_path: Path) -> None:
    file_a = tmp_path / "a.log"
    file_b = tmp_path / "b.log"
    payload = b"forensic artifact bytes\nline 2\n"
    file_a.write_bytes(payload)
    file_b.write_bytes(payload)

    h1 = compute_file_sha256(file_a)
    h2 = compute_file_sha256(file_a)
    h3 = compute_file_sha256(file_b)

    assert len(h1) == 64
    assert h1 == h2 == h3


def test_upload_validation_rejects_bad_type_and_oversized_file(
    client: TestClient,
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _, inv_headers = create_user_with_headers(
        db_session, name="Inv", email="inv_up@forensiq.lab", role=UserRole.INVESTIGATOR
    )
    case_id = client.post(
        "/api/v1/cases", headers=inv_headers, json={"title": "Upload Validation Case"}
    ).json()["id"]

    bad_type = client.post(
        f"/api/v1/cases/{case_id}/evidence",
        headers=inv_headers,
        files={"file": ("malware.exe", b"MZ...", "application/x-msdownload")},
    )
    assert bad_type.status_code == 400

    monkeypatch.setattr(settings, "MAX_UPLOAD_BYTES", 10)
    too_big = client.post(
        f"/api/v1/cases/{case_id}/evidence",
        headers=inv_headers,
        files={"file": ("big.txt", b"0123456789ABCDEF", "text/plain")},
    )
    assert too_big.status_code == 413


def test_modified_file_fails_verification_and_ledger_detects_tampering(
    client: TestClient,
    db_session: Session,
) -> None:
    _, inv_headers = create_user_with_headers(
        db_session, name="Inv", email="inv_ev@forensiq.lab", role=UserRole.INVESTIGATOR
    )
    sup_user, sup_headers = create_user_with_headers(
        db_session, name="Sup", email="sup_ev@forensiq.lab", role=UserRole.SUPERVISOR
    )
    case_id = client.post(
        "/api/v1/cases", headers=inv_headers, json={"title": "Integrity Case"}
    ).json()["id"]

    upload_resp = client.post(
        f"/api/v1/cases/{case_id}/evidence",
        headers=inv_headers,
        files={"file": ("auth.log", b"sshd accepted key\n", "text/plain")},
    )
    assert upload_resp.status_code == 201
    ev_id = upload_resp.json()["id"]

    # Initial verification matches
    ok_verify = client.post(f"/api/v1/evidence/{ev_id}/verify", headers=inv_headers)
    assert ok_verify.status_code == 200
    assert ok_verify.json()["verified"] is True

    # Investigator cannot transfer custody; supervisor can
    deny_transfer = client.post(
        f"/api/v1/evidence/{ev_id}/transfer",
        headers=inv_headers,
        json={"to_user_id": str(sup_user.id), "reason": "Handoff"},
    )
    assert deny_transfer.status_code == 403

    allow_transfer = client.post(
        f"/api/v1/evidence/{ev_id}/transfer",
        headers=sup_headers,
        json={"to_user_id": str(sup_user.id), "reason": "Lab review"},
    )
    assert allow_transfer.status_code == 200

    # Valid ledger chain across upload + verify + transfer
    chain_ok = client.get("/api/v1/ledger/verify", headers=sup_headers)
    assert chain_ok.status_code == 200
    assert chain_ok.json()["valid"] is True
    assert chain_ok.json()["checked_entries"] == 3

    # Modify the evidence file on disk -> verification must fail
    ev_row = db_session.scalar(select(Evidence))
    assert ev_row is not None
    Path(ev_row.storage_path).write_bytes(b"TAMPERED LOG CONTENT\n")

    fail_verify = client.post(f"/api/v1/evidence/{ev_id}/verify", headers=inv_headers)
    assert fail_verify.status_code == 200
    fail_data = fail_verify.json()
    assert fail_data["verified"] is False
    assert fail_data["expected_sha256"] != fail_data["computed_sha256"]

    # Tamper with a historical custody_log entry -> chain verification detects first broken entry
    first_entry = db_session.scalar(
        select(CustodyLog).order_by(CustodyLog.timestamp.asc()).limit(1)
    )
    assert first_entry is not None
    first_entry.details = {"tampered": True}
    db_session.commit()

    broken_result = verify_ledger_chain(db_session)
    assert broken_result.valid is False
    assert broken_result.first_broken_entry_id == first_entry.id

    broken_api = client.get("/api/v1/ledger/verify", headers=sup_headers)
    assert broken_api.status_code == 200
    assert broken_api.json()["valid"] is False
    assert broken_api.json()["first_broken_entry_id"] == str(first_entry.id)
