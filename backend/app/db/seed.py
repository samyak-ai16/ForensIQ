"""Idempotent demo seed script creating role accounts, sample case, note, and evidence."""

import hashlib
import uuid
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import hash_password
from app.db.models.case import Case, CasePriority, CaseStatus
from app.db.models.case_note import CaseNote
from app.db.models.custody_log import CustodyAction
from app.db.models.evidence import Evidence
from app.db.models.user import User, UserRole
from app.db.session import SessionLocal
from app.services.ledger_service import append_custody_entry

SAMPLE_LOG_CONTENT = (
    "2026-12-01T09:10:02Z sshd[4821]: Failed password for invalid user admin "
    "from 198.51.100.44 port 51204 ssh2\n"
    "2026-12-01T09:10:09Z sshd[4821]: Accepted publickey for deploy "
    "from 198.51.100.44 port 51219 ssh2\n"
    "2026-12-01T09:11:15Z sudo: deploy : TTY=pts/0 ; USER=root ; "
    "COMMAND=/usr/bin/tar -czf /tmp/exfil.tar.gz /var/lib/vault\n"
)


def seed_demo_data(db: Session) -> dict[str, str]:
    """Insert demo users (1 per role), sample case FIQ-2026-014, evidence, custody, and note."""
    users_spec = [
        ("Maya Vance", "investigator@forensiq.lab", "Investigator123!", UserRole.INVESTIGATOR),
        ("Marcus Chen", "supervisor@forensiq.lab", "Supervisor123!", UserRole.SUPERVISOR),
        ("Elena Rostova", "admin@forensiq.lab", "Admin123!", UserRole.ADMIN),
    ]

    users_by_role: dict[UserRole, User] = {}
    for name, email, password, role in users_spec:
        existing = db.scalar(select(User).where(User.email == email))
        if existing is None:
            existing = User(
                name=name,
                email=email,
                password_hash=hash_password(password),
                role=role,
                is_active=True,
            )
            db.add(existing)
            db.flush()
        users_by_role[role] = existing

    investigator = users_by_role[UserRole.INVESTIGATOR]
    supervisor = users_by_role[UserRole.SUPERVISOR]

    case = db.scalar(select(Case).where(Case.case_number == "FIQ-2026-014"))
    if case is None:
        case = Case(
            case_number="FIQ-2026-014",
            title="Unauthorized SSH Key Pivot & Vault Archive",
            description=(
                "Suspected lateral movement from external IP 198.51.100.44 using compromised "
                "deploy credentials followed by staging of /var/lib/vault."
            ),
            status=CaseStatus.OPEN,
            priority=CasePriority.CRITICAL,
            created_by=investigator.id,
            assigned_to=investigator.id,
        )
        db.add(case)
        db.flush()

    existing_evidence = db.scalar(select(Evidence).where(Evidence.case_id == case.id))
    if existing_evidence is None:
        storage_dir = Path(settings.EVIDENCE_STORAGE_DIR)
        storage_dir.mkdir(parents=True, exist_ok=True)
        disk_path = storage_dir / f"{uuid.uuid4()}_auth_gateway_2026_014.log"
        raw_bytes = SAMPLE_LOG_CONTENT.encode("utf-8")
        disk_path.write_bytes(raw_bytes)
        digest = hashlib.sha256(raw_bytes).hexdigest()

        ev = Evidence(
            case_id=case.id,
            filename="auth_gateway_2026_014.log",
            content_type="text/plain",
            size_bytes=len(raw_bytes),
            storage_path=str(disk_path),
            sha256=digest,
            uploaded_by=investigator.id,
            extracted_text=SAMPLE_LOG_CONTENT,
        )
        db.add(ev)
        db.flush()

        append_custody_entry(
            db,
            evidence_id=ev.id,
            action=CustodyAction.UPLOAD,
            performed_by=investigator.id,
            details={"filename": ev.filename, "sha256": digest, "size_bytes": len(raw_bytes)},
        )
        append_custody_entry(
            db,
            evidence_id=ev.id,
            action=CustodyAction.VERIFY,
            performed_by=supervisor.id,
            details={"match": True, "expected_sha256": digest, "computed_sha256": digest},
        )

        note = CaseNote(
            case_id=case.id,
            author_id=investigator.id,
            content=(
                "Initial triage confirms publickey login for user 'deploy' from 198.51.100.44 "
                "prior to tar archive creation."
            ),
        )
        db.add(note)

    db.commit()
    return {
        "investigator_email": investigator.email,
        "supervisor_email": supervisor.email,
        "admin_email": users_by_role[UserRole.ADMIN].email,
        "case_number": case.case_number,
    }


if __name__ == "__main__":
    with SessionLocal() as session:
        summary = seed_demo_data(session)
        print("Seeded ForensIQ demo data:", summary)
