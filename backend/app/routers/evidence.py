"""Evidence upload, integrity verification, download, and custody transfer router."""

import logging
from datetime import UTC, datetime
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.deps import (
    get_authorized_case,
    get_authorized_evidence,
    get_current_user,
    require_roles,
)
from app.db.models.case import Case
from app.db.models.custody_log import CustodyAction, CustodyLog
from app.db.models.evidence import Evidence
from app.db.models.user import User, UserRole
from app.db.session import get_db
from app.schemas.evidence import (
    CustodyLogOut,
    CustodyTransferRequest,
    EvidenceOut,
    EvidenceVerifyOut,
)
from app.services.hashing import compute_file_sha256, stream_save_and_hash
from app.services.ledger_service import append_custody_entry, ledger_write_lock
from app.services.llm_service import LLMService, get_llm_service
from app.services.n8n_notifier import ForensicEventType, N8nNotifier, get_n8n_notifier
from app.services.rag_service import extract_text_from_file, index_source_text

logger = logging.getLogger("forensiq.evidence")

router = APIRouter(tags=["Evidence"])


@router.post(
    "/cases/{case_id}/evidence",
    response_model=EvidenceOut,
    status_code=status.HTTP_201_CREATED,
    summary="Upload digital evidence, compute SHA-256, log custody, and index text",
)
async def upload_evidence(
    file: UploadFile = File(...),
    case: Case = Depends(get_authorized_case),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    llm_service: LLMService = Depends(get_llm_service),
) -> Evidence:
    """Validate type/size, stream to UUID path with SHA-256, log upload, and index RAG chunks."""
    content_type = (file.content_type or "application/octet-stream").lower()
    allowed = {ct.lower() for ct in settings.ALLOWED_CONTENT_TYPES}
    if content_type not in allowed:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported content type: {content_type}",
        )

    storage_dir = Path(settings.EVIDENCE_STORAGE_DIR)
    safe_name, storage_path, size_bytes, sha256_hex = await stream_save_and_hash(
        file,
        storage_dir=storage_dir,
        max_bytes=settings.MAX_UPLOAD_BYTES,
        content_type=content_type,
    )

    extracted_text = extract_text_from_file(Path(storage_path), safe_name, content_type)

    evidence = Evidence(
        case_id=case.id,
        filename=safe_name,
        content_type=content_type,
        size_bytes=size_bytes,
        storage_path=storage_path,
        sha256=sha256_hex,
        uploaded_by=current_user.id,
        extracted_text=extracted_text,
    )
    db.add(evidence)
    db.flush()

    if extracted_text:
        try:
            index_source_text(
                db,
                case_id=case.id,
                source_type="evidence",
                source_id=evidence.id,
                text=extracted_text,
                llm_service=llm_service,
            )
        except HTTPException as exc:
            logger.warning("Skipping evidence embedding indexing (status=%s)", exc.status_code)

    with ledger_write_lock(db):
        append_custody_entry(
            db,
            evidence_id=evidence.id,
            action=CustodyAction.UPLOAD,
            performed_by=current_user.id,
            details={"filename": safe_name, "sha256": sha256_hex, "size_bytes": size_bytes},
            commit=True,
        )
    db.refresh(evidence)
    return evidence


@router.get(
    "/cases/{case_id}/evidence",
    response_model=list[EvidenceOut],
    summary="List evidence items belonging to a case",
)
def list_case_evidence(
    case: Case = Depends(get_authorized_case),
    db: Session = Depends(get_db),
) -> list[Evidence]:
    """List all evidence items attached to an authorized case."""
    return list(
        db.scalars(
            select(Evidence)
            .where(Evidence.case_id == case.id)
            .order_by(Evidence.uploaded_at.desc())
        ).all()
    )


@router.get(
    "/evidence/{evidence_id}",
    response_model=EvidenceOut,
    summary="Get evidence metadata and record a custody view entry",
)
def get_evidence(
    evidence: Evidence = Depends(get_authorized_evidence),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Evidence:
    """Return evidence metadata and append a VIEW entry to custody_log."""
    append_custody_entry(
        db,
        evidence_id=evidence.id,
        action=CustodyAction.VIEW,
        performed_by=current_user.id,
        details={"filename": evidence.filename},
        commit=True,
    )
    db.refresh(evidence)
    return evidence


@router.get(
    "/evidence/{evidence_id}/download",
    summary="Download stored evidence file and record a custody download entry",
)
def download_evidence(
    evidence: Evidence = Depends(get_authorized_evidence),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> FileResponse:
    """Stream the stored evidence file and append a DOWNLOAD custody entry."""
    file_path = Path(evidence.storage_path)
    if not file_path.is_file():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Stored evidence file is missing from storage",
        )

    append_custody_entry(
        db,
        evidence_id=evidence.id,
        action=CustodyAction.DOWNLOAD,
        performed_by=current_user.id,
        details={"filename": evidence.filename},
        commit=True,
    )

    return FileResponse(
        path=file_path,
        media_type=evidence.content_type,
        filename=evidence.filename,
    )


@router.post(
    "/evidence/{evidence_id}/verify",
    response_model=EvidenceVerifyOut,
    summary="Re-hash stored evidence and verify against recorded SHA-256",
)
def verify_evidence(
    evidence: Evidence = Depends(get_authorized_evidence),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    notifier: N8nNotifier = Depends(get_n8n_notifier),
) -> EvidenceVerifyOut:
    """Recompute SHA-256 on disk, append a VERIFY ledger entry, and alert on mismatch."""
    file_path = Path(evidence.storage_path)
    if not file_path.is_file():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Stored evidence file is missing from storage",
        )

    computed_hash = compute_file_sha256(file_path)
    match = computed_hash == evidence.sha256
    verified_at = datetime.now(UTC)

    append_custody_entry(
        db,
        evidence_id=evidence.id,
        action=CustodyAction.VERIFY,
        performed_by=current_user.id,
        details={
            "match": match,
            "expected_sha256": evidence.sha256,
            "computed_sha256": computed_hash,
        },
        commit=True,
    )

    if not match:
        case = db.get(Case, evidence.case_id)
        notifier.notify(
            ForensicEventType.INTEGRITY_VERIFICATION_FAILED,
            case_id=str(evidence.case_id),
            case_number=case.case_number if case else None,
            evidence_id=str(evidence.id),
            evidence_filename=evidence.filename,
            details={
                "expected_sha256": evidence.sha256,
                "computed_sha256": computed_hash,
            },
        )

    return EvidenceVerifyOut(
        evidence_id=evidence.id,
        filename=evidence.filename,
        verified=match,
        expected_sha256=evidence.sha256,
        computed_sha256=computed_hash,
        verified_at=verified_at,
    )


@router.post(
    "/evidence/{evidence_id}/transfer",
    response_model=CustodyLogOut,
    summary="Approve and record a chain-of-custody transfer (supervisor/admin only)",
)
def transfer_evidence_custody(
    payload: CustodyTransferRequest,
    evidence: Evidence = Depends(get_authorized_evidence),
    current_user: User = Depends(require_roles(UserRole.SUPERVISOR, UserRole.ADMIN)),
    db: Session = Depends(get_db),
    notifier: N8nNotifier = Depends(get_n8n_notifier),
) -> CustodyLog:
    """Transfer custody of evidence to an active custodian and log a TRANSFER entry."""
    target_user = db.get(User, payload.to_user_id)
    if target_user is None or not target_user.is_active:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Target custodian user not found or inactive",
        )

    with ledger_write_lock(db):
        case = db.get(Case, evidence.case_id)
        if case is not None:
            case.assigned_to = target_user.id
            case.updated_at = datetime.now(UTC)

        entry = append_custody_entry(
            db,
            evidence_id=evidence.id,
            action=CustodyAction.TRANSFER,
            performed_by=current_user.id,
            details={
                "to_user_id": str(target_user.id),
                "to_user_email": target_user.email,
                "reason": payload.reason.strip(),
            },
            commit=True,
        )

    notifier.notify(
        ForensicEventType.CUSTODY_TRANSFER,
        case_id=str(evidence.case_id),
        case_number=case.case_number if case else None,
        evidence_id=str(evidence.id),
        evidence_filename=evidence.filename,
        details={
            "to_user_id": str(target_user.id),
            "to_user_email": target_user.email,
            "reason": payload.reason.strip(),
        },
    )
    return entry


@router.get(
    "/evidence/{evidence_id}/custody",
    response_model=list[CustodyLogOut],
    summary="Get the chronological chain-of-custody trail for an evidence item",
)
def get_evidence_custody(
    evidence: Evidence = Depends(get_authorized_evidence),
    db: Session = Depends(get_db),
) -> list[CustodyLog]:
    """Return all custody_log entries for an evidence item in chronological order."""
    return list(
        db.scalars(
            select(CustodyLog)
            .where(CustodyLog.evidence_id == evidence.id)
            .order_by(CustodyLog.timestamp.asc(), CustodyLog.id.asc())
        ).all()
    )
