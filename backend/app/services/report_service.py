"""PDF forensic report generation using ReportLab and AIReport persistence."""

import io
import uuid
from datetime import UTC, datetime
from xml.sax.saxutils import escape as xml_escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import LETTER
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models.ai_report import AIReport
from app.db.models.case import Case
from app.db.models.custody_log import CustodyLog
from app.db.models.evidence import Evidence
from app.services.llm_service import LLMService
from app.services.rag_service import summarize_case


class ReportNotFoundError(LookupError):
    """Raised when a case has no generated AIReport record yet."""


def build_case_report_pdf(
    case: Case,
    evidence_items: list[Evidence],
    custody_entries: list[CustodyLog],
    summary_text: str,
) -> bytes:
    """Render a structured forensic PDF containing case metadata, hashes, timeline, and summary."""
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=LETTER, title=f"ForensIQ Report {case.case_number}")
    styles = getSampleStyleSheet()
    elements = []

    elements.append(
        Paragraph(f"ForensIQ Forensic Report — {xml_escape(case.case_number)}", styles["Title"])
    )
    elements.append(Paragraph(xml_escape(case.title), styles["Heading2"]))
    elements.append(
        Paragraph(
            f"Status: <b>{xml_escape(case.status.value)}</b> | "
            f"Priority: <b>{xml_escape(case.priority.value)}</b> | "
            f"Generated: {datetime.now(UTC).strftime('%Y-%m-%d %H:%M:%S UTC')}",
            styles["Normal"],
        )
    )
    elements.append(Spacer(1, 12))

    elements.append(Paragraph("Case Description", styles["Heading3"]))
    elements.append(
        Paragraph(xml_escape(case.description or "No description recorded."), styles["Normal"])
    )
    elements.append(Spacer(1, 12))

    elements.append(Paragraph("AI-Assisted Executive Summary", styles["Heading3"]))
    for para in summary_text.splitlines():
        if para.strip():
            elements.append(Paragraph(xml_escape(para.strip()), styles["Normal"]))
    elements.append(
        Paragraph(
            "<i>Note: AI assists; cryptographic SHA-256 hashes decide authenticity.</i>",
            styles["Normal"],
        )
    )
    elements.append(Spacer(1, 12))

    elements.append(Paragraph("Evidence Inventory & SHA-256 Hashes", styles["Heading3"]))
    ev_rows = [["Filename", "Size (B)", "SHA-256 Digest"]]
    if evidence_items:
        for ev in evidence_items:
            ev_rows.append([ev.filename, str(ev.size_bytes), ev.sha256])
    else:
        ev_rows.append(["No evidence uploaded", "-", "-"])

    ev_table = Table(ev_rows, colWidths=[170, 65, 295])
    ev_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#111A2E")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.whitesmoke),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
                ("FONTSIZE", (0, 0), (-1, -1), 8),
            ]
        )
    )
    elements.append(ev_table)
    elements.append(Spacer(1, 14))

    elements.append(Paragraph("Chain-of-Custody Timeline", styles["Heading3"]))
    custody_rows = [["Timestamp (UTC)", "Action", "Evidence ID", "Entry Hash"]]
    if custody_entries:
        for entry in custody_entries:
            custody_rows.append(
                [
                    entry.timestamp.strftime("%Y-%m-%d %H:%M:%S"),
                    entry.action.value,
                    str(entry.evidence_id)[:8] + "...",
                    entry.entry_hash[:24] + "...",
                ]
            )
    else:
        custody_rows.append(["-", "No custody entries", "-", "-"])

    custody_table = Table(custody_rows, colWidths=[125, 80, 110, 215])
    custody_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#111A2E")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.whitesmoke),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
                ("FONTSIZE", (0, 0), (-1, -1), 8),
            ]
        )
    )
    elements.append(custody_table)

    doc.build(elements)
    return buffer.getvalue()


def generate_and_store_report(
    db: Session,
    *,
    case: Case,
    generated_by: uuid.UUID,
    llm_service: LLMService,
) -> AIReport:
    """Create an AI summary + report record in ai_reports."""
    summary_text = summarize_case(db, case=case, llm_service=llm_service)
    report = AIReport(
        case_id=case.id,
        content=summary_text,
        generated_by=generated_by,
    )
    db.add(report)
    db.commit()
    db.refresh(report)
    return report


def render_latest_report_pdf(db: Session, *, case: Case) -> tuple[AIReport, bytes]:
    """Render PDF bytes for the latest stored AIReport of a case."""
    report = db.scalar(
        select(AIReport)
        .where(AIReport.case_id == case.id)
        .order_by(AIReport.generated_at.desc())
        .limit(1)
    )
    if report is None:
        raise ReportNotFoundError("No report generated for this case yet")

    evidence_items = list(
        db.scalars(
            select(Evidence)
            .where(Evidence.case_id == case.id)
            .order_by(Evidence.uploaded_at.asc())
        ).all()
    )
    evidence_ids = [ev.id for ev in evidence_items]
    custody_entries: list[CustodyLog] = []
    if evidence_ids:
        custody_entries = list(
            db.scalars(
                select(CustodyLog)
                .where(CustodyLog.evidence_id.in_(evidence_ids))
                .order_by(CustodyLog.timestamp.asc())
            ).all()
        )

    pdf_bytes = build_case_report_pdf(case, evidence_items, custody_entries, report.content)
    return report, pdf_bytes
