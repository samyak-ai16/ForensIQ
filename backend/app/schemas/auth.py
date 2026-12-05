"""Pydantic schemas for authentication requests and responses."""

from pydantic import BaseModel, EmailStr, Field

from app.schemas.user import UserOut


class RegisterRequest(BaseModel):
    """Public registration payload (always assigns investigator role)."""

    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8, max_length=72)


class LoginRequest(BaseModel):
    """Credentials payload for JWT login."""

    email: EmailStr
    password: str = Field(min_length=1, max_length=72)


class TokenResponse(BaseModel):
    """JWT access token response paired with the authenticated user."""

    access_token: str
    token_type: str = "bearer"
    user: UserOut
