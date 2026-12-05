"""Shared pytest fixtures for ForensIQ API and service tests."""

import os
from collections.abc import Generator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

import app.db.models  # noqa: F401
from app.core.config import settings
from app.core.rate_limit import ai_rate_limiter
from app.core.security import create_access_token, hash_password
from app.db.base import Base
from app.db.models.user import User, UserRole
from app.db.session import get_db
from app.main import app


def _build_test_engine():
    test_db_url = os.getenv("TEST_DATABASE_URL")
    if test_db_url:
        engine = create_engine(test_db_url, pool_pre_ping=True)
        if engine.dialect.name == "postgresql":
            with engine.begin() as conn:
                conn.execute(text("CREATE EXTENSION IF NOT EXISTS vector"))
        return engine

    return create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )


test_engine = _build_test_engine()
TestingSessionLocal = sessionmaker(
    bind=test_engine,
    autocommit=False,
    autoflush=False,
    expire_on_commit=False,
)


@pytest.fixture()
def db_session() -> Generator[Session, None, None]:
    """Provide a clean database schema and session for each test."""
    Base.metadata.drop_all(bind=test_engine)
    Base.metadata.create_all(bind=test_engine)
    ai_rate_limiter.reset()
    session = TestingSessionLocal()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture()
def client(
    db_session: Session,
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> Generator[TestClient, None, None]:
    """Return a FastAPI TestClient wired to an isolated DB and temporary evidence dir."""
    monkeypatch.setattr(settings, "EVIDENCE_STORAGE_DIR", str(tmp_path / "evidence"))

    def _override_get_db() -> Generator[Session, None, None]:
        yield db_session

    app.dependency_overrides[get_db] = _override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


def create_user_with_headers(
    db_session: Session,
    *,
    name: str,
    email: str,
    role: UserRole,
) -> tuple[User, dict[str, str]]:
    """Create a user in db_session and return (User, Bearer Authorization headers)."""
    user = User(
        name=name,
        email=email,
        password_hash=hash_password("TestPassword123!"),
        role=role,
        is_active=True,
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    token = create_access_token(subject=str(user.id), role=user.role.value)
    return user, {"Authorization": f"Bearer {token}"}
