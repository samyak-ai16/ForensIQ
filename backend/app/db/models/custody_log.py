"""Chain-of-custody ledger ORM model."""

import enum
import uuid
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import JSON, DateTime, Enum, ForeignKey, String, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class CustodyAction(enum.StrEnum):
    """Auditable actions recorded in the append-only custody ledger."""

    UPLOAD = "upload"
    VIEW = "view"
    VERIFY = "verify"
    TRANSFER = "transfer"
    DOWNLOAD = "download"


def _enum_values(enum_cls: type[enum.Enum]) -> list[str]:
    return [member.value for member in enum_cls]


class CustodyLog(Base):
    """Append-only, hash-chained chain-of-custody entry."""

    __tablename__ = "custody_log"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    evidence_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("evidence.id", ondelete="CASCADE"), index=True, nullable=False
    )
    action: Mapped[CustodyAction] = mapped_column(
        Enum(CustodyAction, name="custody_action", values_callable=_enum_values),
        nullable=False,
    )
    performed_by: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    details: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False, default=dict)
    timestamp: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        index=True,
        default=lambda: datetime.now(UTC),
    )
    prev_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    entry_hash: Mapped[str] = mapped_column(String(64), nullable=False, index=True)

    evidence = relationship("Evidence", back_populates="custody_entries")
    actor = relationship("User", foreign_keys=[performed_by])
