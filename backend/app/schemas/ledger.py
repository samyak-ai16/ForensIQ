"""Pydantic schemas for global ledger audit and verification."""

import uuid

from pydantic import BaseModel

from app.schemas.evidence import CustodyLogOut


class LedgerListResponse(BaseModel):
    """Paginated global custody ledger."""

    items: list[CustodyLogOut]
    total: int
    page: int
    page_size: int


class LedgerVerifyOut(BaseModel):
    """Full hash-chain verification report."""

    valid: bool
    checked_entries: int
    first_broken_entry_id: uuid.UUID | None = None
    reason: str | None = None
    head_hash: str | None = None
