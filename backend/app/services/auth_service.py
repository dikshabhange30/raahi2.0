from datetime import datetime, timedelta, timezone
from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import (
    hash_password,
    verify_password,
    create_access_token,
    generate_opaque_token,
    hash_token,
)
from app.models.user import (
    User,
    UserProfile,
    UserEntitlement,
    UserSession,
    VerificationToken,
)
from app.schemas.auth import RegisterRequest, TokenResponse


def _build_token_pair(
    db: Session,
    user: User,
    user_agent: str | None = None,
    ip_address: str | None = None,
) -> TokenResponse:
    access_token = create_access_token(str(user.id))
    raw_refresh, refresh_hash = generate_opaque_token()

    session = UserSession(
        user_id=user.id,
        refresh_token_hash=refresh_hash,
        user_agent=user_agent,
        ip_address=ip_address,
        expires_at=datetime.now(timezone.utc)
        + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS),
    )
    db.add(session)
    db.commit()

    return TokenResponse(
        access_token=access_token,
        refresh_token=raw_refresh,
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
    )


def register_user(db: Session, payload: RegisterRequest) -> tuple[User, str]:
    normalized_email = payload.email.lower().strip()

    existing = db.query(User).filter(User.email == normalized_email).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    user = User(
        email=normalized_email,
        password_hash=hash_password(payload.password),
        is_email_verified=False,
        status="active",
    )
    db.add(user)
    db.flush()  # Generates user.id before creating child records

    profile = UserProfile(
        user_id=user.id,
        full_name=payload.full_name.strip(),
        gender=payload.gender,
        is_gender_public=False,
        city=payload.city.strip(),
        preferred_language=payload.preferred_language.strip(),
        bio=payload.bio.strip() if payload.bio else None,
    )
    entitlement = UserEntitlement(
        user_id=user.id,
        max_created_communities=settings.FREE_MAX_CREATED_COMMUNITIES,
        max_joined_communities=settings.FREE_MAX_JOINED_COMMUNITIES,
    )

    raw_verify_token, verify_token_hash = generate_opaque_token()
    verification = VerificationToken(
        user_id=user.id,
        token_hash=verify_token_hash,
        purpose="email_verification",
        expires_at=datetime.now(timezone.utc) + timedelta(hours=24),
    )

    db.add_all([profile, entitlement, verification])
    db.commit()
    db.refresh(user)

    return user, raw_verify_token


def verify_user_email(db: Session, raw_token: str) -> None:
    token_hash = hash_token(raw_token)
    now = datetime.now(timezone.utc)

    record = (
        db.query(VerificationToken)
        .filter(
            VerificationToken.token_hash == token_hash,
            VerificationToken.purpose == "email_verification",
        )
        .first()
    )

    if not record or record.used_at is not None or record.expires_at < now:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or expired verification token.",
        )

    user = db.query(User).filter(User.id == record.user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="User not found."
        )

    user.is_email_verified = True
    record.used_at = now
    db.commit()


def authenticate_user(
    db: Session,
    email: str,
    password: str,
    user_agent: str | None = None,
    ip_address: str | None = None,
) -> TokenResponse:
    normalized_email = email.lower().strip()
    user = db.query(User).filter(User.email == normalized_email).first()

    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No account found with this email.",
        )

    if not verify_password(password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect password. Please try again.",
        )

    if user.status != "active":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Account is {user.status}. Contact support if you believe this is an error.",
        )

    return _build_token_pair(db, user, user_agent=user_agent, ip_address=ip_address)


def rotate_refresh_token(
    db: Session,
    raw_refresh_token: str,
    user_agent: str | None = None,
    ip_address: str | None = None,
) -> TokenResponse:
    token_hash = hash_token(raw_refresh_token)
    now = datetime.now(timezone.utc)

    session = (
        db.query(UserSession)
        .filter(UserSession.refresh_token_hash == token_hash)
        .first()
    )

    if not session:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid refresh token.",
        )

    # Refresh token reuse detection: if an already-revoked token is presented,
    # revoke all sessions for that user as a security precaution.
    if session.revoked_at is not None:
        db.query(UserSession).filter(
            UserSession.user_id == session.user_id,
            UserSession.revoked_at.is_(None),
        ).update({"revoked_at": now})
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh token reuse detected. All sessions have been revoked.",
        )

    if session.expires_at < now:
        session.revoked_at = now
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh token has expired. Please log in again.",
        )

    user = db.query(User).filter(User.id == session.user_id).first()
    if not user or user.status != "active":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User account is inactive.",
        )

    # Revoke old token and issue a fresh pair
    session.revoked_at = now
    db.flush()

    return _build_token_pair(db, user, user_agent=user_agent, ip_address=ip_address)


def revoke_session(db: Session, raw_refresh_token: str) -> None:
    token_hash = hash_token(raw_refresh_token)
    session = (
        db.query(UserSession)
        .filter(
            UserSession.refresh_token_hash == token_hash,
            UserSession.revoked_at.is_(None),
        )
        .first()
    )
    if session:
        session.revoked_at = datetime.now(timezone.utc)
        db.commit()


def create_password_reset(db: Session, email: str) -> str | None:
    normalized_email = email.lower().strip()
    user = db.query(User).filter(User.email == normalized_email).first()
    if not user or user.status != "active":
        return None

    raw_token, token_hash = generate_opaque_token()
    reset_record = VerificationToken(
        user_id=user.id,
        token_hash=token_hash,
        purpose="password_reset",
        expires_at=datetime.now(timezone.utc) + timedelta(hours=1),
    )
    db.add(reset_record)
    db.commit()
    return raw_token


def reset_user_password(db: Session, raw_token: str, new_password: str) -> None:
    token_hash = hash_token(raw_token)
    now = datetime.now(timezone.utc)

    record = (
        db.query(VerificationToken)
        .filter(
            VerificationToken.token_hash == token_hash,
            VerificationToken.purpose == "password_reset",
        )
        .first()
    )

    if not record or record.used_at is not None or record.expires_at < now:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or expired password reset token.",
        )

    user = db.query(User).filter(User.id == record.user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="User not found."
        )

    user.password_hash = hash_password(new_password)
    record.used_at = now

    # Security best practice: revoke all existing sessions on password reset
    db.query(UserSession).filter(
        UserSession.user_id == user.id,
        UserSession.revoked_at.is_(None),
    ).update({"revoked_at": now})

    db.commit()


def change_user_password(
    db: Session,
    user: User,
    current_password: str,
    new_password: str,
) -> None:
    if not verify_password(current_password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect.",
        )

    if verify_password(new_password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="New password must be different from your current password.",
        )

    now = datetime.now(timezone.utc)
    user.password_hash = hash_password(new_password)

    # Revoke active refresh sessions on other devices
    db.query(UserSession).filter(
        UserSession.user_id == user.id,
        UserSession.revoked_at.is_(None),
    ).update({"revoked_at": now})

    db.commit()