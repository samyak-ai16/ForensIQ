"""Dashboard telemetry and statistics router."""

from fastapi import APIRouter, Depends
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.deps import get_current_user
from app.db.models.case import Case, CasePriority, CaseStatus
from app.db.models.custody_log import CustodyLog
from app.db.models.evidence import Evidence
from app.db.models.user import User, UserRole
from app.db.session import get_db
from app.schemas.case import CaseOut
from app.schemas.dashboard import DashboardStatsOut, PriorityCount, StatusCount
from app.services.ledger_service import verify_ledger_chain

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get(
    "/stats",
    response_model=DashboardStatsOut,
    summary="Get role-scoped caseload, evidence, and ledger integrity stats",
)
def get_dashboard_stats(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DashboardStatsOut:
    """Aggregate case, evidence, and ledger stats scoped by the caller's role."""
    case_stmt = select(Case)
    if current_user.role == UserRole.INVESTIGATOR:
        case_stmt = case_stmt.where(
            or_(Case.created_by == current_user.id, Case.assigned_to == current_user.id)
        )

    visible_cases = list(
        db.scalars(case_stmt.order_by(Case.updated_at.desc(), Case.created_at.desc())).all()
    )
    visible_case_ids = [c.id for c in visible_cases]

    total_cases = len(visible_cases)
    open_cases = sum(1 for c in visible_cases if c.status == CaseStatus.OPEN)
    critical_cases = sum(1 for c in visible_cases if c.priority == CasePriority.CRITICAL)

    if visible_case_ids:
        total_evidence = int(
            db.scalar(
                select(func.count())
                .select_from(Evidence)
                .where(Evidence.case_id.in_(visible_case_ids))
            )
            or 0
        )
    else:
        total_evidence = 0

    total_custody_entries = int(db.scalar(select(func.count()).select_from(CustodyLog)) or 0)
    ledger_check = verify_ledger_chain(db)

    cases_by_status = [
        StatusCount(
            status=st.value,
            count=sum(1 for c in visible_cases if c.status == st),
        )
        for st in CaseStatus
    ]
    cases_by_priority = [
        PriorityCount(
            priority=pr.value,
            count=sum(1 for c in visible_cases if c.priority == pr),
        )
        for pr in CasePriority
    ]

    return DashboardStatsOut(
        total_cases=total_cases,
        open_cases=open_cases,
        critical_cases=critical_cases,
        total_evidence=total_evidence,
        total_custody_entries=total_custody_entries,
        ledger_valid=ledger_check.valid,
        cases_by_status=cases_by_status,
        cases_by_priority=cases_by_priority,
        recent_cases=[CaseOut.model_validate(c) for c in visible_cases[:5]],
    )
