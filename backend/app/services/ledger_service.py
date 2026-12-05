"""Append-only, hash-chained chain-of-custody ledger service."""

import hashlib
import json
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models.custody_log import CustodyAction, CustodyLog

GENESIS_HASH = "0" * 64


@dataclass(frozen=True)
class LedgerVerifyResult:
    """Outcome of walking and verifying the custody_log hash chain."""

    valid: bool
    checked_entries: int
    first_broken_entry_id: uuid.UUID | None = None
    reason: str | None = None
    head_hash: str | None = None


def _normalize_utc(ts: datetime) -> datetime:
    if ts.tzinfo is None:
        return ts.replace(tzinfo=UTC)
    return ts.astimezone(UTC)


def canonical_details_json(details: dict[str, Any] | None) -> str:
    """Serialize custody details deterministically for hashing."""
    return json.dumps(details or {}, sort_keys=True, separators=(",", ":"))


def compute_entry_hash(
    prev_hash: str,
    evidence_id: uuid.UUID,
    action: CustodyAction | str,
    performed_by: uuid.UUID,
    timestamp: datetime,
    details: dict[str, Any] | None,
) -> str:
    """Compute SHA-256(prev_hash + evidence_id + action + performed_by + timestamp + details)."""
    ts_iso = _normalize_utc(timestamp).isoformat()
    action_str = action.value if isinstance(action, CustodyAction) else str(action)
    material = (
        f"{prev_hash}"
        f"{evidence_id}"
        f"{action_str}"
        f"{performed_by}"
        f"{ts_iso}"
        f"{canonical_details_json(details)}"
    )
    return hashlib.sha256(material.encode("utf-8")).hexdigest()


def append_custody_entry(
    db: Session,
    *,
    evidence_id: uuid.UUID,
    action: CustodyAction,
    performed_by: uuid.UUID,
    details: dict[str, Any] | None = None,
) -> CustodyLog:
    """Append a new hash-chained entry to custody_log without mutating prior entries."""
    last_entry = db.scalar(
        select(CustodyLog).order_by(CustodyLog.timestamp.desc(), CustodyLog.id.desc()).limit(1)
    )
    prev_hash = last_entry.entry_hash if last_entry is not None else GENESIS_HASH

    now = datetime.now(UTC)
    if last_entry is not None:
        last_ts = _normalize_utc(last_entry.timestamp)
        if now <= last_ts:
            # Guarantee strictly monotonic timestamps so chronological chain order is unambiguous.
            now = last_ts + timedelta(microseconds=1)

    normalized_details = details or {}
    entry_hash = compute_entry_hash(
        prev_hash=prev_hash,
        evidence_id=evidence_id,
        action=action,
        performed_by=performed_by,
        timestamp=now,
        details=normalized_details,
    )

    entry = CustodyLog(
        evidence_id=evidence_id,
        action=action,
        performed_by=performed_by,
        details=normalized_details,
        timestamp=now,
        prev_hash=prev_hash,
        entry_hash=entry_hash,
    )
    db.add(entry)
    db.flush()
    return entry


def verify_ledger_chain(db: Session) -> LedgerVerifyResult:
    """Walk the custody_log chain from genesis and return the first broken entry if tampered."""
    entries = db.scalars(
        select(CustodyLog).order_by(CustodyLog.timestamp.asc(), CustodyLog.id.asc())
    ).all()

    expected_prev = GENESIS_HASH
    checked = 0

    for entry in entries:
        checked += 1
        if entry.prev_hash != expected_prev:
            return LedgerVerifyResult(
                valid=False,
                checked_entries=checked,
                first_broken_entry_id=entry.id,
                reason="prev_hash mismatch against previous entry",
                head_hash=entry.entry_hash,
            )

        recomputed = compute_entry_hash(
            prev_hash=entry.prev_hash,
            evidence_id=entry.evidence_id,
            action=entry.action,
            performed_by=entry.performed_by,
            timestamp=entry.timestamp,
            details=entry.details,
        )
        if entry.entry_hash != recomputed:
            return LedgerVerifyResult(
                valid=False,
                checked_entries=checked,
                first_broken_entry_id=entry.id,
                reason="entry_hash mismatch (entry fields or details modified)",
                head_hash=entry.entry_hash,
            )
        expected_prev = entry.entry_hash

    head = entries[-1].entry_hash if entries else None
    return LedgerVerifyResult(
        valid=True,
        checked_entries=checked,
        first_broken_entry_id=None,
        reason=None,
        head_hash=head,
    )
