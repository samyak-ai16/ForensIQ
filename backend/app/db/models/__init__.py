"""ORM model exports so Alembic and SQLAlchemy register all metadata."""

from app.db.models.ai_report import AIReport
from app.db.models.case import Case, CasePriority, CaseStatus
from app.db.models.case_note import CaseNote
from app.db.models.custody_log import CustodyAction, CustodyLog
from app.db.models.embedding import Embedding
from app.db.models.evidence import Evidence
from app.db.models.user import User, UserRole

__all__ = [
    "AIReport",
    "Case",
    "CaseNote",
    "CasePriority",
    "CaseStatus",
    "CustodyAction",
    "CustodyLog",
    "Embedding",
    "Evidence",
    "User",
    "UserRole",
]
