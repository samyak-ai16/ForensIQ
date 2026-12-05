"""Pydantic schemas for dashboard telemetry and charts."""

from pydantic import BaseModel

from app.schemas.case import CaseOut


class StatusCount(BaseModel):
    """Case count grouped by status."""

    status: str
    count: int


class PriorityCount(BaseModel):
    """Case count grouped by priority."""

    priority: str
    count: int


class DashboardStatsOut(BaseModel):
    """Role-scoped dashboard metrics and integrity summary."""

    total_cases: int
    open_cases: int
    critical_cases: int
    total_evidence: int
    total_custody_entries: int
    ledger_valid: bool
    cases_by_status: list[StatusCount]
    cases_by_priority: list[PriorityCount]
    recent_cases: list[CaseOut]
