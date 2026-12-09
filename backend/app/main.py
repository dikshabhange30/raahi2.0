from fastapi import FastAPI, Depends, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.rate_limit import auth_rate_limiter
from app.db.session import get_db
from app.services import media_service
from app.api.v1 import (
    auth,
    otp_auth,
    users,
    communities,
    discussions,
    communication,
    safety,
    platform,
    billing,
    analytics,
)

# Prevent accidental production startup with placeholder development secrets
if settings.ENVIRONMENT == "production":
    if (
        len(settings.JWT_SECRET_KEY) < 32
        or "change_in_prod" in settings.JWT_SECRET_KEY.lower()
        or "change_in_prod" in settings.PAYMENT_WEBHOOK_SECRET.lower()
    ):
        raise RuntimeError(
            "Refusing to start in production mode with weak or default secrets."
        )

app = FastAPI(
    title=settings.APP_NAME,
    version="1.0.0",
    docs_url="/docs" if settings.ENVIRONMENT == "development" else None,
    redoc_url="/redoc" if settings.ENVIRONMENT == "development" else None,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.FRONTEND_URL],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

RATE_LIMITED_AUTH_PATHS = {
    "/api/v1/auth/login",
    "/api/v1/auth/register",
    "/api/v1/auth/forgot-password",
    "/api/v1/auth/otp/send",
    "/api/v1/auth/otp/login/verify",
    "/api/v1/auth/otp/register/verify",
}


@app.middleware("http")
async def security_and_rate_limit_middleware(request: Request, call_next):
    if (
        request.method == "POST"
        and request.url.path in RATE_LIMITED_AUTH_PATHS
    ):
        client_ip = request.client.host if request.client else "unknown"
        if not auth_rate_limiter.is_allowed(client_ip, request.url.path):
            return JSONResponse(
                status_code=429,
                content={
                    "detail": "Too many authentication attempts. Please wait a minute and try again."
                },
            )

    response = await call_next(request)

    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = (
        "camera=(), microphone=(), geolocation=()"
    )
    return response


# Ensure local upload folder exists and mount /uploads for profile photos
media_service.ensure_upload_dirs()
app.mount(
    "/uploads",
    StaticFiles(directory=str(media_service.UPLOAD_ROOT)),
    name="uploads",
)

app.include_router(auth.router, prefix="/api/v1")
app.include_router(otp_auth.router, prefix="/api/v1")
app.include_router(users.router, prefix="/api/v1")
app.include_router(communities.router, prefix="/api/v1")
app.include_router(discussions.router, prefix="/api/v1")
app.include_router(communication.router, prefix="/api/v1")
app.include_router(safety.router, prefix="/api/v1")
app.include_router(platform.router, prefix="/api/v1")
app.include_router(billing.router, prefix="/api/v1")
app.include_router(analytics.router, prefix="/api/v1")


@app.get("/api/v1/health", tags=["System"])
def health_check(db: Session = Depends(get_db)):
    try:
        db.execute(text("SELECT 1"))
        return {
            "status": "ok",
            "app": settings.APP_NAME,
            "version": "1.0.0",
            "environment": settings.ENVIRONMENT,
            "database": "connected",
        }
    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail=f"Database connection failed: {str(exc)}",
        )