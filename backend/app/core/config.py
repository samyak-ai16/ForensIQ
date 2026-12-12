"""Application settings loaded from environment variables."""

import os
from functools import lru_cache

from pydantic import Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

_INSECURE_DEFAULT_JWT_SECRET = "dev-insecure-secret-change-in-production"
_ALLOWED_JWT_ALGORITHMS = {"HS256", "HS384", "HS512"}


class Settings(BaseSettings):
    """Typed configuration for ForensIQ, backed by environment variables and .env."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "ForensIQ API"
    ENVIRONMENT: str = "development"
    API_V1_PREFIX: str = "/api/v1"
    CORS_ORIGINS: list[str] = Field(
        default_factory=lambda: ["http://localhost:3000", "http://localhost:5173"]
    )

    # Database
    DATABASE_URL: str = (
        "postgresql+psycopg://forensiq:forensiq_dev_password@localhost:5432/forensiq"
    )

    # JWT Auth
    JWT_SECRET_KEY: str = "dev-insecure-secret-change-in-production"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60

    # Evidence Storage & Validation
    EVIDENCE_STORAGE_DIR: str = Field(
        default_factory=lambda: (
            "/tmp/forensiq/evidence" if os.getenv("VERCEL") else "./storage/evidence"
        )
    )
    MAX_UPLOAD_BYTES: int = 25 * 1024 * 1024  # 25 MiB
    ALLOWED_CONTENT_TYPES: list[str] = Field(
        default_factory=lambda: [
            "text/plain",
            "text/csv",
            "application/json",
            "application/pdf",
            "application/octet-stream",
            "image/png",
            "image/jpeg",
        ]
    )

    # Provider-agnostic LLM & Embeddings
    LLM_PROVIDER: str = "gemini"
    GEMINI_API_KEY: str = ""
    GEMINI_CHAT_MODEL: str = "gemini-3.5-flash-lite"
    GEMINI_EMBEDDING_MODEL: str = "gemini-embedding-001"

    # Rate Limiting
    AI_RATE_LIMIT_PER_MINUTE: int = 20

    # n8n Webhook Automation
    N8N_WEBHOOK_URL: str = ""
    N8N_WEBHOOK_SECRET: str = ""
    N8N_TIMEOUT_SECONDS: float = 3.0
    N8N_MAX_RETRIES: int = 2
    FRONTEND_BASE_URL: str = "http://localhost:5173"

    @model_validator(mode="after")
    def _validate_security_settings(self) -> "Settings":
        if self.JWT_ALGORITHM not in _ALLOWED_JWT_ALGORITHMS:
            raise ValueError(f"Unsupported JWT_ALGORITHM: {self.JWT_ALGORITHM}")
        if self.ENVIRONMENT.strip().lower() == "production" and (
            self.JWT_SECRET_KEY == _INSECURE_DEFAULT_JWT_SECRET
            or len(self.JWT_SECRET_KEY.strip()) < 32
        ):
            raise ValueError(
                "JWT_SECRET_KEY must be a non-default secret of at least 32 chars in production"
            )
        return self


@lru_cache
def get_settings() -> Settings:
    """Return a cached Settings instance."""
    return Settings()


settings = get_settings()
