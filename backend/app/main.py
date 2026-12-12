"""ForensIQ FastAPI application entry point."""

from fastapi import Depends, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.errors import register_exception_handlers
from app.db.session import get_db
from app.routers import ai, auth, cases, dashboard, evidence, ledger, users


def create_app() -> FastAPI:
    """Create and configure the ForensIQ FastAPI application."""
    application = FastAPI(
        title=settings.APP_NAME,
        version="0.1.0",
        description="AI-assisted digital evidence management and chain-of-custody API.",
        openapi_url=f"{settings.API_V1_PREFIX}/openapi.json",
        docs_url=f"{settings.API_V1_PREFIX}/docs",
        redoc_url=f"{settings.API_V1_PREFIX}/redoc",
    )

    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.CORS_ORIGINS,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    register_exception_handlers(application)

    application.include_router(auth.router, prefix=settings.API_V1_PREFIX)
    application.include_router(users.router, prefix=settings.API_V1_PREFIX)
    application.include_router(cases.router, prefix=settings.API_V1_PREFIX)
    application.include_router(evidence.router, prefix=settings.API_V1_PREFIX)
    application.include_router(ledger.router, prefix=settings.API_V1_PREFIX)
    application.include_router(ai.router, prefix=settings.API_V1_PREFIX)
    application.include_router(dashboard.router, prefix=settings.API_V1_PREFIX)

    @application.get(
        "/",
        tags=["Health"],
        summary="API service metadata and documentation links",
    )
    def root() -> dict[str, str]:
        return {
            "service": settings.APP_NAME,
            "version": "0.1.0",
            "docs": f"{settings.API_V1_PREFIX}/docs",
            "openapi": f"{settings.API_V1_PREFIX}/openapi.json",
            "health": f"{settings.API_V1_PREFIX}/health",
        }

    @application.get(
        f"{settings.API_V1_PREFIX}/health",
        tags=["Health"],
        summary="Service and database health check",
    )
    def health_check(db: Session = Depends(get_db)) -> dict[str, str]:
        try:
            db.execute(text("SELECT 1"))
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Database unavailable",
            ) from exc
        return {"status": "ok", "database": "ok"}

    return application


app = create_app()
