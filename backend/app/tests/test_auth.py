"""Tests for authentication, JWT validation, and health endpoint."""

from datetime import timedelta

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.security import create_access_token, hash_password
from app.db.models.user import User, UserRole


def test_health_check(client: TestClient) -> None:
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "database": "ok"}


def test_register_and_login_success(client: TestClient) -> None:
    reg_resp = client.post(
        "/api/v1/auth/register",
        json={
            "name": "Alice Investigator",
            "email": "Alice@Forensiq.lab",
            "password": "StrongPassword123!",
        },
    )
    assert reg_resp.status_code == 201
    reg_data = reg_resp.json()
    assert reg_data["email"] == "alice@forensiq.lab"
    assert reg_data["role"] == "investigator"
    assert "password_hash" not in reg_data

    login_resp = client.post(
        "/api/v1/auth/login",
        json={"email": "alice@forensiq.lab", "password": "StrongPassword123!"},
    )
    assert login_resp.status_code == 200
    login_data = login_resp.json()
    assert login_data["token_type"] == "bearer"
    assert login_data["access_token"]
    assert login_data["user"]["email"] == "alice@forensiq.lab"

    me_resp = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {login_data['access_token']}"},
    )
    assert me_resp.status_code == 200
    assert me_resp.json()["id"] == reg_data["id"]


def test_login_failure_wrong_password(client: TestClient, db_session: Session) -> None:
    user = User(
        name="Bob Analyst",
        email="bob@forensiq.lab",
        password_hash=hash_password("CorrectPass123!"),
        role=UserRole.INVESTIGATOR,
        is_active=True,
    )
    db_session.add(user)
    db_session.commit()

    resp = client.post(
        "/api/v1/auth/login",
        json={"email": "bob@forensiq.lab", "password": "WrongPassword"},
    )
    assert resp.status_code == 401
    body = resp.json()
    assert body["error"]["code"] == "http_401"
    assert "Invalid email or password" in body["error"]["message"]


def test_expired_token_rejected(client: TestClient, db_session: Session) -> None:
    user = User(
        name="Expired User",
        email="expired@forensiq.lab",
        password_hash=hash_password("Password123!"),
        role=UserRole.INVESTIGATOR,
        is_active=True,
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)

    expired_token = create_access_token(
        subject=str(user.id),
        role=user.role.value,
        expires_delta=timedelta(minutes=-5),
    )

    resp = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {expired_token}"},
    )
    assert resp.status_code == 401
    assert resp.json()["error"]["code"] == "http_401"
