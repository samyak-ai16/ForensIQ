"""Case management and investigator notes router."""

import logging
import uuid
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.deps import get_authorized_case, get_current_user
from app.db.models.case import Case, CasePriority, CaseStatus
from app.db.models.case_note import CaseNote
from app.db.models.user import User, UserRole
from app.db.session import get_db
from app.schemas.case import (
    CaseCreate,
    CaseListResponse,
    CaseNoteCreate,
    CaseNoteOut,
    CaseOut,
    CaseUpdate,
)
from app.services.llm_service import LLMService, get_llm_service
from app.services.n8n_notifier import ForensicEventType, N8nNotifier, get_n8n_notifier
from app.services.rag_service import index_source_text

logger = logging.getLogger("forensiq.cases")

router = APIRouter(prefix="/cases", tags=["Cases"])


def _generate_case_number() -> str:
    year = datetime.now(UTC).year
    suffix = uuid.uuid4().hex[:6].upper()
    return f"FIQ-{year}-{suffix}"


@router.post(
    "",
    response_model=CaseOut,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new forensic case",
)
def create_case(
    payload: CaseCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    notifier: N8nNotifier = Depends(get_n8n_notifier),
) -> Case:
    """Create a case and emit an automation alert if priority is critical."""
    case_number = (
        payload.case_number.strip().upper()
        if payload.case_number
        else _generate_case_number()
    )
    if db.scalar(select(Case).where(Case.case_number == case_number)) is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A case with this case_number already exists",
        )

    if payload.assigned_to is not None:
        assignee = db.get(User, payload.assigned_to)
        if assignee is None or not assignee.is_active:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Assigned user not found or inactive",
            )

    case = Case(
        case_number=case_number,
        title=payload.title.strip(),
        description=payload.description.strip(),
        status=CaseStatus.OPEN,
        priority=payload.priority,
        created_by=current_user.id,
        assigned_to=payload.assigned_to or current_user.id,
    )
    db.add(case)
    db.commit()
    db.refresh(case)

    if case.priority == CasePriority.CRITICAL:
        notifier.notify(
            ForensicEventType.CRITICAL_CASE_CREATED,
            case_id=str(case.id),
            case_number=case.case_number,
            details={"title": case.title, "created_by": str(current_user.id)},
        )

    return case


@router.get(
    "",
    response_model=CaseListResponse,
    summary="List cases with filtering, search, and pagination",
)
def list_cases(
    status_filter: CaseStatus | None = Query(default=None, alias="status"),
    priority: CasePriority | None = Query(default=None),
    search: str | None = Query(default=None, max_length=120),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CaseListResponse:
    """List cases visible to the caller (own/assigned for investigators; all for supervisors)."""
    stmt = select(Case)
    count_stmt = select(func.count()).select_from(Case)

    if current_user.role == UserRole.INVESTIGATOR:
        scope = or_(Case.created_by == current_user.id, Case.assigned_to == current_user.id)
        stmt = stmt.where(scope)
        count_stmt = count_stmt.where(scope)

    if status_filter is not None:
        stmt = stmt.where(Case.status == status_filter)
        count_stmt = count_stmt.where(Case.status == status_filter)

    if priority is not None:
        stmt = stmt.where(Case.priority == priority)
        count_stmt = count_stmt.where(Case.priority == priority)

    if search and search.strip():
        term = f"%{search.strip()}%"
        search_cond = or_(
            Case.case_number.ilike(term),
            Case.title.ilike(term),
            Case.description.ilike(term),
        )
        stmt = stmt.where(search_cond)
        count_stmt = count_stmt.where(search_cond)

    total = int(db.scalar(count_stmt) or 0)
    offset = (page - 1) * page_size
    items = list(
        db.scalars(
            stmt.order_by(Case.updated_at.desc(), Case.created_at.desc())
            .offset(offset)
            .limit(page_size)
        ).all()
    )
    return CaseListResponse(items=items, total=total, page=page, page_size=page_size)


@router.get(
    "/{case_id}",
    response_model=CaseOut,
    summary="Get a case by ID",
)
def get_case(case: Case = Depends(get_authorized_case)) -> Case:
    """Return case details if authorized."""
    return case


@router.patch(
    "/{case_id}",
    response_model=CaseOut,
    summary="Update case details, status, priority, or assignee",
)
def update_case(
    payload: CaseUpdate,
    case: Case = Depends(get_authorized_case),
    db: Session = Depends(get_db),
) -> Case:
    """Partially update an authorized case."""
    if payload.title is not None:
        case.title = payload.title.strip()
    if payload.description is not None:
        case.description = payload.description.strip()
    if payload.status is not None:
        case.status = payload.status
    if payload.priority is not None:
        case.priority = payload.priority
    if payload.assigned_to is not None:
        assignee = db.get(User, payload.assigned_to)
        if assignee is None or not assignee.is_active:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Assigned user not found or inactive",
            )
        case.assigned_to = payload.assigned_to

    case.updated_at = datetime.now(UTC)
    db.commit()
    db.refresh(case)
    return case


@router.post(
    "/{case_id}/notes",
    response_model=CaseNoteOut,
    status_code=status.HTTP_201_CREATED,
    summary="Add an investigator note to a case (indexed for RAG)",
)
def create_case_note(
    payload: CaseNoteCreate,
    case: Case = Depends(get_authorized_case),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    llm_service: LLMService = Depends(get_llm_service),
) -> CaseNote:
    """Create a case note and index its chunks in pgvector when LLM embeddings are configured."""
    note = CaseNote(
        case_id=case.id,
        author_id=current_user.id,
        content=payload.content.strip(),
    )
    db.add(note)
    db.flush()

    try:
        index_source_text(
            db,
            case_id=case.id,
            source_type="note",
            source_id=note.id,
            text=note.content,
            llm_service=llm_service,
        )
    except HTTPException as exc:
        logger.warning("Skipping note embedding indexing (status=%s)", exc.status_code)

    db.commit()
    db.refresh(note)
    return note


@router.get(
    "/{case_id}/notes",
    response_model=list[CaseNoteOut],
    summary="List notes attached to a case",
)
def list_case_notes(
    case: Case = Depends(get_authorized_case),
    db: Session = Depends(get_db),
) -> list[CaseNote]:
    """Return chronological notes for an authorized case."""
    return list(
        db.scalars(
            select(CaseNote)
            .where(CaseNote.case_id == case.id)
            .order_by(CaseNote.created_at.desc())
        ).all()
    )
