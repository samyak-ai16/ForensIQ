"""Pydantic schemas for evidence artifacts and custody actions."""

import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field

from app.db.models.custody_log import CustodyAction


class EvidenceOut(BaseModel):
    """Public evidence metadata (omits internal disk storage_path)."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    case_id: uuid.UUID
    filename: str
    content_type: str
    size_bytes: int
    sha256: str
    uploaded_by: uuid.UUID
    uploaded_at: datetime
    extracted_text: str | None = None


class EvidenceVerifyOut(BaseModel):
    """Result of recomputing SHA-256 on stored evidence."""

    evidence_id: uuid.UUID
    filename: str
    verified: bool
    expected_sha256: str
    computed_sha256: str
    verified_at: datetime


class CustodyTransferRequest(BaseModel):
    """Supervisor/admin custody transfer payload."""

    to_user_id: uuid.UUID
    reason: str = Field(min_length=3, max_length=500)


class CustodyLogOut(BaseModel):
    """Immutable chain-of-custody ledger entry."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    evidence_id: uuid.UUID
    action: CustodyAction
    performed_by: uuid.UUID
    details: dict[str, Any]
    timestamp: datetime
    prev_hash: str
    entry_hash: str
