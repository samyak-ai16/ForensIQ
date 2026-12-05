"""Tests for RBAC, admin user management, cases CRUD, notes, and dashboard stats."""

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.db.models.user import UserRole
from app.tests.conftest import create_user_with_headers


def test_rbac_users_endpoint_admin_only(client: TestClient, db_session: Session) -> None:
    _, inv_headers = create_user_with_headers(
        db_session, name="Inv One", email="inv1@forensiq.lab", role=UserRole.INVESTIGATOR
    )
    _, sup_headers = create_user_with_headers(
        db_session, name="Sup One", email="sup1@forensiq.lab", role=UserRole.SUPERVISOR
    )
    _, adm_headers = create_user_with_headers(
        db_session, name="Adm One", email="adm1@forensiq.lab", role=UserRole.ADMIN
    )

    assert client.get("/api/v1/users", headers=inv_headers).status_code == 403
    assert client.get("/api/v1/users", headers=sup_headers).status_code == 403

    list_resp = client.get("/api/v1/users", headers=adm_headers)
    assert list_resp.status_code == 200
    assert len(list_resp.json()) == 3

    create_resp = client.post(
        "/api/v1/users",
        headers=adm_headers,
        json={
            "name": "New Supervisor",
            "email": "newsup@forensiq.lab",
            "password": "Password123!",
            "role": "supervisor",
        },
    )
    assert create_resp.status_code == 201
    new_user_id = create_resp.json()["id"]

    patch_resp = client.patch(
        f"/api/v1/users/{new_user_id}",
        headers=adm_headers,
        json={"is_active": False},
    )
    assert patch_resp.status_code == 200
    assert patch_resp.json()["is_active"] is False


def test_case_crud_filter_search_paginate_and_notes(
    client: TestClient, db_session: Session
) -> None:
    _, inv_headers = create_user_with_headers(
        db_session, name="Inv A", email="inva@forensiq.lab", role=UserRole.INVESTIGATOR
    )

    c1 = client.post(
        "/api/v1/cases",
        headers=inv_headers,
        json={
            "case_number": "FIQ-2026-101",
            "title": "Ransomware Staging Host",
            "description": "Endpoint triage",
            "priority": "critical",
        },
    )
    assert c1.status_code == 201
    c1_id = c1.json()["id"]

    c2 = client.post(
        "/api/v1/cases",
        headers=inv_headers,
        json={
            "case_number": "FIQ-2026-102",
            "title": "Phishing Mailbox Review",
            "description": "Headers check",
            "priority": "low",
        },
    )
    assert c2.status_code == 201

    filtered = client.get(
        "/api/v1/cases?priority=critical&search=Ransomware&page=1&page_size=10",
        headers=inv_headers,
    )
    assert filtered.status_code == 200
    assert filtered.json()["total"] == 1
    assert filtered.json()["items"][0]["case_number"] == "FIQ-2026-101"

    patch_resp = client.patch(
        f"/api/v1/cases/{c1_id}",
        headers=inv_headers,
        json={"status": "in_review"},
    )
    assert patch_resp.status_code == 200
    assert patch_resp.json()["status"] == "in_review"

    note_resp = client.post(
        f"/api/v1/cases/{c1_id}/notes",
        headers=inv_headers,
        json={"content": "Confirmed encrypted payload drop at 04:12 UTC."},
    )
    assert note_resp.status_code == 201

    notes_list = client.get(f"/api/v1/cases/{c1_id}/notes", headers=inv_headers)
    assert notes_list.status_code == 200
    assert len(notes_list.json()) == 1


def test_rbac_case_isolation_and_ledger_access(
    client: TestClient, db_session: Session
) -> None:
    _, inv1_headers = create_user_with_headers(
        db_session, name="Inv 1", email="inv_iso1@forensiq.lab", role=UserRole.INVESTIGATOR
    )
    _, inv2_headers = create_user_with_headers(
        db_session, name="Inv 2", email="inv_iso2@forensiq.lab", role=UserRole.INVESTIGATOR
    )
    _, sup_headers = create_user_with_headers(
        db_session, name="Sup", email="sup_iso@forensiq.lab", role=UserRole.SUPERVISOR
    )

    case_resp = client.post(
        "/api/v1/cases",
        headers=inv1_headers,
        json={"title": "Private Investigator Case", "priority": "high"},
    )
    case_id = case_resp.json()["id"]

    # Investigator 2 cannot view Investigator 1's unassigned case
    assert client.get(f"/api/v1/cases/{case_id}", headers=inv2_headers).status_code == 403
    # Supervisor can view all cases and access /ledger
    assert client.get(f"/api/v1/cases/{case_id}", headers=sup_headers).status_code == 200
    assert client.get("/api/v1/ledger", headers=inv1_headers).status_code == 403
    assert client.get("/api/v1/ledger", headers=sup_headers).status_code == 200

    stats_resp = client.get("/api/v1/dashboard/stats", headers=sup_headers)
    assert stats_resp.status_code == 200
    assert stats_resp.json()["total_cases"] == 1


def test_seed_demo_data_idempotent(
    db_session: Session, tmp_path, monkeypatch
) -> None:
    from app.core.config import settings
    from app.db.seed import seed_demo_data

    monkeypatch.setattr(settings, "EVIDENCE_STORAGE_DIR", str(tmp_path / "seed_ev"))
    first = seed_demo_data(db_session)
    second = seed_demo_data(db_session)
    assert first["case_number"] == "FIQ-2026-014"
    assert second == first
