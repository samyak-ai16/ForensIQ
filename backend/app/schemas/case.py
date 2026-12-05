"""Pydantic schemas for cases and case notes."""

import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.db.models.case import CasePriority, CaseStatus


class CaseCreate(BaseModel):
    """Payload for creating a forensic case."""

    case_number: str | None = Field(default=None, min_length=3, max_length=64)
    title: str = Field(min_length=3, max_length=255)
    description: str = Field(default="", max_length=5000)
    priority: CasePriority = CasePriority.MEDIUM
    assigned_to: uuid.UUID | None = None


class CaseUpdate(BaseModel):
    """Partial update payload for a forensic case."""

    title: str | None = Field(default=None, min_length=3, max_length=255)
    description: str | None = Field(default=None, max_length=5000)
    status: CaseStatus | None = None
    priority: CasePriority | None = None
    assigned_to: uuid.UUID | None = None


class CaseOut(BaseModel):
    """Case response schema."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    case_number: str
    title: str
    description: str
    status: CaseStatus
    priority: CasePriority
    created_by: uuid.UUID
    assigned_to: uuid.UUID | None
    created_at: datetime
    updated_at: datetime


class CaseListResponse(BaseModel):
    """Paginated list of cases."""

    items: list[CaseOut]
    total: int
    page: int
    page_size: int


class CaseNoteCreate(BaseModel):
    """Payload for adding an investigator note to a case."""

    content: str = Field(min_length=1, max_length=10000)


class CaseNoteOut(BaseModel):
    """Case note response schema."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    case_id: uuid.UUID
    author_id: uuid.UUID
    content: str
    created_at: datetime
