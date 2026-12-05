"""FastAPI dependencies for database sessions, authentication, and RBAC."""

import uuid
from collections.abc import Callable

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.security import decode_access_token
from app.db.models.case import Case
from app.db.models.evidence import Evidence
from app.db.models.user import User, UserRole
from app.db.session import get_db

bearer_scheme = HTTPBearer(auto_error=False)


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    """Authenticate the caller via Bearer JWT and return the active User."""
    auth_error = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid or expired authentication credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise auth_error

    try:
        payload = decode_access_token(credentials.credentials)
        sub = payload.get("sub")
        if not sub:
            raise auth_error
        user_id = uuid.UUID(str(sub))
    except (jwt.PyJWTError, ValueError) as exc:
        raise auth_error from exc

    user = db.get(User, user_id)
    if user is None or not user.is_active:
        raise auth_error
    return user


def require_roles(*allowed_roles: UserRole) -> Callable[[User], User]:
    """Return a FastAPI dependency enforcing that the caller holds one of allowed_roles."""

    def _role_checker(current_user: User = Depends(get_current_user)) -> User:
        if current_user.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Insufficient permissions for this operation",
            )
        return current_user

    return _role_checker


def ensure_case_access(case: Case, user: User) -> None:
    """Enforce that investigators may only access their own or assigned cases."""
    if user.role in (UserRole.SUPERVISOR, UserRole.ADMIN):
        return
    if case.created_by == user.id or case.assigned_to == user.id:
        return
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="You do not have access to this case",
    )


def get_authorized_case(
    case_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Case:
    """Load a case by ID and enforce RBAC access."""
    case = db.get(Case, case_id)
    if case is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Case not found",
        )
    ensure_case_access(case, current_user)
    return case


def get_authorized_evidence(
    evidence_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Evidence:
    """Load an evidence item by ID and enforce parent case RBAC access."""
    evidence = db.get(Evidence, evidence_id)
    if evidence is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Evidence item not found",
        )
    case = db.get(Case, evidence.case_id)
    if case is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Parent case not found",
        )
    ensure_case_access(case, current_user)
    return evidence
