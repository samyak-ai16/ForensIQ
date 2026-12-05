"""AI assistant router: case-scoped RAG Q&A, summarization, and PDF report generation."""

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session

from app.core.deps import get_authorized_case, get_current_user
from app.core.rate_limit import enforce_ai_rate_limit
from app.db.models.case import Case
from app.db.models.user import User
from app.db.session import get_db
from app.schemas.ai import (
    AIReportOut,
    AskRequest,
    AskResponse,
    SourceCitationOut,
    SummarizeResponse,
)
from app.services.llm_service import LLMService, get_llm_service
from app.services.rag_service import ask_case_question, summarize_case
from app.services.report_service import (
    ReportNotFoundError,
    generate_and_store_report,
    render_latest_report_pdf,
)

router = APIRouter(prefix="/cases", tags=["AI & Reports"])


@router.post(
    "/{case_id}/ask",
    response_model=AskResponse,
    summary="Ask a question over case-scoped evidence and notes (RAG)",
)
def ask_case(
    payload: AskRequest,
    case: Case = Depends(get_authorized_case),
    _rate_ok: None = Depends(enforce_ai_rate_limit),
    db: Session = Depends(get_db),
    llm_service: LLMService = Depends(get_llm_service),
) -> AskResponse:
    """Embed question, retrieve top-k chunks for this case only, and generate grounded answer."""
    answer, citations = ask_case_question(
        db,
        case_id=case.id,
        question=payload.question.strip(),
        llm_service=llm_service,
    )
    return AskResponse(
        answer=answer,
        sources=[
            SourceCitationOut(
                source_type=c.source_type,
                source_id=c.source_id,
                snippet=c.snippet,
            )
            for c in citations
        ],
    )


@router.post(
    "/{case_id}/summarize",
    response_model=SummarizeResponse,
    summary="Generate an AI summary of the case",
)
def summarize_case_endpoint(
    case: Case = Depends(get_authorized_case),
    _rate_ok: None = Depends(enforce_ai_rate_limit),
    db: Session = Depends(get_db),
    llm_service: LLMService = Depends(get_llm_service),
) -> SummarizeResponse:
    """Generate a structured summary grounded in case metadata, evidence, and notes."""
    summary = summarize_case(db, case=case, llm_service=llm_service)
    return SummarizeResponse(case_id=case.id, summary=summary)


@router.post(
    "/{case_id}/report",
    response_model=AIReportOut,
    status_code=status.HTTP_201_CREATED,
    summary="Generate and persist a forensic case report record",
)
def create_case_report(
    case: Case = Depends(get_authorized_case),
    current_user: User = Depends(get_current_user),
    _rate_ok: None = Depends(enforce_ai_rate_limit),
    db: Session = Depends(get_db),
    llm_service: LLMService = Depends(get_llm_service),
) -> AIReportOut:
    """Generate an LLM summary and persist an AIReport record for PDF export."""
    report = generate_and_store_report(
        db,
        case=case,
        generated_by=current_user.id,
        llm_service=llm_service,
    )
    return AIReportOut.model_validate(report)


@router.get(
    "/{case_id}/report/download",
    summary="Download the latest generated forensic report as a PDF",
)
def download_case_report(
    case: Case = Depends(get_authorized_case),
    db: Session = Depends(get_db),
) -> Response:
    """Render the latest AIReport for the case as a ReportLab PDF."""
    try:
        _report, pdf_bytes = render_latest_report_pdf(db, case=case)
    except ReportNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc

    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="forensiq_{case.case_number}_report.pdf"'
        },
    )
