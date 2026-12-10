import secrets
from datetime import datetime, timedelta, timezone
from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.models.user import User, UserEntitlement, UserProfile, UserSession

from app.core.config import settings
from app.core.security import hash_password, hash_token
from app.models.otp import EmailOTP
from app.models.user import User, UserEntitlement, UserProfile
from app.schemas.auth import TokenResponse
from app.schemas.otp import SendOTPResponse, VerifyRegisterOTPRequest
from app.services.auth_service import _build_token_pair
from app.services.email_service import send_otp_email

RESEND_COOLDOWN_SECONDS = 30
MAX_OTP_ATTEMPTS = 5


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _as_utc(dt: datetime) -> datetime:
    """Ensures timezone-aware comparison across PostgreSQL and SQLite tests."""
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt


def _generate_6_digit_otp() -> str:
    return f"{secrets.randbelow(1_000_000):06d}"


def request_email_otp(
    db: Session,
    email: str,
    purpose: str,
) -> SendOTPResponse:
    normalized_email = email.lower().strip()
    now = _utc_now()

    existing_user = (
        db.query(User).filter(User.email == normalized_email).first()
    )

    if purpose == "register":
        if existing_user:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="An account with this email already exists. Please sign in instead.",
            )
    else:  # purpose == "login"
        if not existing_user:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="No account found with this email. Please check the email or register first.",
            )
        if existing_user.status != "active":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Account is {existing_user.status}. Contact support if you believe this is an error.",
            )

    # Enforce 30-second resend cooldown
    latest_otp = (
        db.query(EmailOTP)
        .filter(
            EmailOTP.email == normalized_email,
            EmailOTP.purpose == purpose,
        )
        .order_by(EmailOTP.created_at.desc())
        .first()
    )
    if latest_otp:
        elapsed = (now - _as_utc(latest_otp.created_at)).total_seconds()
        if elapsed < RESEND_COOLDOWN_SECONDS:
            wait_sec = max(1, int(RESEND_COOLDOWN_SECONDS - elapsed))
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Please wait {wait_sec} seconds before requesting a new OTP.",
            )

    # Invalidate any earlier unused OTPs for this email + purpose
    db.query(EmailOTP).filter(
        EmailOTP.email == normalized_email,
        EmailOTP.purpose == purpose,
        EmailOTP.is_used.is_(False),
    ).update({"is_used": True})

    otp_code = _generate_6_digit_otp()
    otp_record = EmailOTP(
        email=normalized_email,
        purpose=purpose,
        otp_hash=hash_token(otp_code),
        attempts=0,
        is_used=False,
        expires_at=now + timedelta(minutes=settings.OTP_EXPIRE_MINUTES),
    )
    db.add(otp_record)
    db.commit()

    # Send real email via Gmail SMTP (returns False in dev/pytest when SMTP is skipped)
    try:
        sent_real_email = send_otp_email(normalized_email, otp_code, purpose)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Could not deliver OTP email. Check SMTP settings: {str(exc)}",
        )

    return SendOTPResponse(
        message=f"A 6-digit OTP has been sent to {normalized_email}. Valid for {settings.OTP_EXPIRE_MINUTES} minutes.",
        email=normalized_email,
        purpose=purpose,
        expires_in_seconds=settings.OTP_EXPIRE_MINUTES * 60,
        resend_cooldown_seconds=RESEND_COOLDOWN_SECONDS,
        dev_otp=None if sent_real_email else otp_code,
    )


def _verify_and_consume_otp(
    db: Session,
    email: str,
    purpose: str,
    otp_code: str,
) -> None:
    normalized_email = email.lower().strip()
    now = _utc_now()

    record = (
        db.query(EmailOTP)
        .filter(
            EmailOTP.email == normalized_email,
            EmailOTP.purpose == purpose,
            EmailOTP.is_used.is_(False),
        )
        .order_by(EmailOTP.created_at.desc())
        .first()
    )

    if not record:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No active OTP found. Please request a new code.",
        )

    if _as_utc(record.expires_at) < now:
        record.is_used = True
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This OTP has expired (10-minute limit). Please click Resend OTP.",
        )

    if record.attempts >= MAX_OTP_ATTEMPTS:
        record.is_used = True
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many wrong OTP attempts. Please request a new OTP.",
        )

    if record.otp_hash != hash_token(otp_code.strip()):
        record.attempts += 1
        remaining = MAX_OTP_ATTEMPTS - record.attempts
        if remaining <= 0:
            record.is_used = True
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"Incorrect OTP. {remaining} attempt(s) remaining."
                if remaining > 0
                else "Too many wrong OTP attempts. Please request a new OTP."
            ),
        )

    record.is_used = True
    db.flush()


def verify_login_with_otp(
    db: Session,
    email: str,
    otp_code: str,
    user_agent: str | None = None,
    ip_address: str | None = None,
) -> TokenResponse:
    normalized_email = email.lower().strip()
    _verify_and_consume_otp(db, normalized_email, "login", otp_code)

    user = db.query(User).filter(User.email == normalized_email).first()
    if not user or user.status != "active":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User account is unavailable.",
        )

    if not user.is_email_verified:
        user.is_email_verified = True

    return _build_token_pair(
        db, user, user_agent=user_agent, ip_address=ip_address
    )


def verify_register_with_otp(
    db: Session,
    payload: VerifyRegisterOTPRequest,
    user_agent: str | None = None,
    ip_address: str | None = None,
) -> TokenResponse:
    normalized_email = payload.email.lower().strip()

    existing = db.query(User).filter(User.email == normalized_email).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    _verify_and_consume_otp(db, normalized_email, "register", payload.otp_code)

    user = User(
        email=normalized_email,
        password_hash=hash_password(payload.password),
        is_email_verified=True,
        status="active",
    )
    db.add(user)
    db.flush()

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
    db.add_all([profile, entitlement])
    db.flush()

    return _build_token_pair(
        db, user, user_agent=user_agent, ip_address=ip_address
    )


def reset_password_with_otp(
    db: Session,
    email: str,
    otp_code: str,
    new_password: str,
) -> None:
    normalized_email = email.lower().strip()
    _verify_and_consume_otp(db, normalized_email, "reset_password", otp_code)

    user = db.query(User).filter(User.email == normalized_email).first()
    if not user or user.status != "active":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User account is unavailable.",
        )

    now = _utc_now()
    user.password_hash = hash_password(new_password)

    # Revoke all existing sessions on password reset
    db.query(UserSession).filter(
        UserSession.user_id == user.id,
        UserSession.revoked_at.is_(None),
    ).update({"revoked_at": now})

    db.commit()