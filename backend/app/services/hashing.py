"""Streaming SHA-256 hashing and safe UUID-based file storage utilities."""

import hashlib
import re
import uuid
from pathlib import Path

from fastapi import HTTPException, UploadFile, status

CHUNK_SIZE = 64 * 1024  # 64 KiB
_SAFE_FILENAME_RE = re.compile(r"[^A-Za-z0-9._-]+")


def sanitize_filename(filename: str | None) -> str:
    """Strip directory components and replace unsafe characters in an uploaded filename."""
    raw = Path(filename or "evidence.bin").name
    cleaned = _SAFE_FILENAME_RE.sub("_", raw).strip("._")
    if not cleaned:
        return "evidence.bin"
    return cleaned[:180]


def compute_file_sha256(file_path: Path) -> str:
    """Stream an existing file in 64 KiB chunks and return its hex SHA-256 digest."""
    hasher = hashlib.sha256()
    with file_path.open("rb") as handle:
        while chunk := handle.read(CHUNK_SIZE):
            hasher.update(chunk)
    return hasher.hexdigest()


async def stream_save_and_hash(
    upload: UploadFile,
    storage_dir: Path,
    max_bytes: int,
) -> tuple[str, str, int, str]:
    """Stream an UploadFile to a UUID path while computing SHA-256 and enforcing max_bytes.

    Returns (sanitized_filename, relative_or_absolute_storage_path, size_bytes, sha256_hex).
    """
    storage_dir.mkdir(parents=True, exist_ok=True)
    safe_name = sanitize_filename(upload.filename)
    disk_name = f"{uuid.uuid4()}_{safe_name}"
    dest_path = storage_dir / disk_name

    hasher = hashlib.sha256()
    total_bytes = 0

    try:
        with dest_path.open("wb") as out_file:
            while chunk := await upload.read(CHUNK_SIZE):
                total_bytes += len(chunk)
                if total_bytes > max_bytes:
                    raise HTTPException(
                        status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                        detail=f"File exceeds maximum allowed size of {max_bytes} bytes",
                    )
                hasher.update(chunk)
                out_file.write(chunk)
    except Exception:
        if dest_path.exists():
            dest_path.unlink(missing_ok=True)
        raise

    return safe_name, str(dest_path), total_bytes, hasher.hexdigest()
