"""Global chain-of-custody ledger audit and integrity verification router."""

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.deps import require_roles
from app.db.models.custody_log import CustodyLog
from app.db.models.user import User, UserRole
from app.db.session import get_db
from app.schemas.ledger import LedgerListResponse, LedgerVerifyOut
from app.services.ledger_service import verify_ledger_chain
from app.services.n8n_notifier import ForensicEventType, N8nNotifier, get_n8n_notifier

router = APIRouter(prefix="/ledger", tags=["Ledger"])


@router.get(
    "",
    response_model=LedgerListResponse,
    summary="List paginated global custody ledger entries (supervisor/admin only)",
)
def list_ledger(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=100),
    _reviewer: User = Depends(require_roles(UserRole.SUPERVISOR, UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> LedgerListResponse:
    """Return global append-only custody_log entries paginated newest-first."""
    total = int(db.scalar(select(func.count()).select_from(CustodyLog)) or 0)
    offset = (page - 1) * page_size
    items = list(
        db.scalars(
            select(CustodyLog)
            .order_by(CustodyLog.timestamp.desc(), CustodyLog.id.desc())
            .offset(offset)
            .limit(page_size)
        ).all()
    )
    return LedgerListResponse(items=items, total=total, page=page, page_size=page_size)


@router.get(
    "/verify",
    response_model=LedgerVerifyOut,
    summary="Walk and cryptographically verify the entire custody ledger chain",
)
def verify_ledger(
    _reviewer: User = Depends(require_roles(UserRole.SUPERVISOR, UserRole.ADMIN)),
    db: Session = Depends(get_db),
    notifier: N8nNotifier = Depends(get_n8n_notifier),
) -> LedgerVerifyOut:
    """Verify every custody_log entry hash from genesis and alert n8n if tampered."""
    result = verify_ledger_chain(db)
    if not result.valid:
        notifier.notify(
            ForensicEventType.LEDGER_VERIFICATION_FAILED,
            details={
                "checked_entries": result.checked_entries,
                "first_broken_entry_id": str(result.first_broken_entry_id),
                "reason": result.reason,
            },
        )
    return LedgerVerifyOut(
        valid=result.valid,
        checked_entries=result.checked_entries,
        first_broken_entry_id=result.first_broken_entry_id,
        reason=result.reason,
        head_hash=result.head_hash,
    )
