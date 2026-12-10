from fastapi import APIRouter, Depends, Request, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.config import settings
from app.db.session import get_db
from app.models.user import User
from app.schemas.auth import (
    RegisterRequest,
    RegisterResponse,
    VerifyEmailRequest,
    LoginRequest,
    RefreshRequest,
    LogoutRequest,
    TokenResponse,
    ForgotPasswordRequest,
    ForgotPasswordResponse,
    ResetPasswordRequest,
    ChangePasswordRequest,
    ResetPasswordOTPRequest,
)
from app.schemas.otp import SendOTPResponse
from app.services import auth_service, otp_service

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post(
    "/register",
    response_model=RegisterResponse,
    status_code=status.HTTP_201_CREATED,
)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    user, raw_token = auth_service.register_user(db, payload)
    return RegisterResponse(
        message="Registration successful. Please verify your email address.",
        user_id=str(user.id),
        email=user.email,
        dev_verification_token=(
            raw_token if settings.ENVIRONMENT == "development" else None
        ),
    )


@router.post("/verify-email", status_code=status.HTTP_200_OK)
def verify_email(payload: VerifyEmailRequest, db: Session = Depends(get_db)):
    auth_service.verify_user_email(db, payload.token)
    return {"message": "Email verified successfully."}


@router.post("/login", response_model=TokenResponse)
def login(
    payload: LoginRequest, request: Request, db: Session = Depends(get_db)
):
    user_agent = request.headers.get("user-agent")
    ip_address = request.client.host if request.client else None
    return auth_service.authenticate_user(
        db,
        email=payload.email,
        password=payload.password,
        user_agent=user_agent,
        ip_address=ip_address,
    )


@router.post("/refresh", response_model=TokenResponse)
def refresh_tokens(
    payload: RefreshRequest, request: Request, db: Session = Depends(get_db)
):
    user_agent = request.headers.get("user-agent")
    ip_address = request.client.host if request.client else None
    return auth_service.rotate_refresh_token(
        db,
        raw_refresh_token=payload.refresh_token,
        user_agent=user_agent,
        ip_address=ip_address,
    )


@router.post("/logout", status_code=status.HTTP_200_OK)
def logout(payload: LogoutRequest, db: Session = Depends(get_db)):
    auth_service.revoke_session(db, payload.refresh_token)
    return {"message": "Logged out successfully."}


@router.post("/forgot-password", response_model=ForgotPasswordResponse)
def forgot_password(
    payload: ForgotPasswordRequest, db: Session = Depends(get_db)
):
    raw_token = auth_service.create_password_reset(db, payload.email)
    # Generic message prevents attackers from checking which emails are registered
    return ForgotPasswordResponse(
        message="If an active account exists with that email, a reset link has been generated.",
        dev_reset_token=(
            raw_token if settings.ENVIRONMENT == "development" else None
        ),
    )


@router.post("/reset-password", status_code=status.HTTP_200_OK)
def reset_password(
    payload: ResetPasswordRequest, db: Session = Depends(get_db)
):
    auth_service.reset_user_password(
        db, raw_token=payload.token, new_password=payload.new_password
    )
    return {"message": "Password has been reset. Please log in with your new password."}


@router.post("/change-password", status_code=status.HTTP_200_OK)
def change_password(
    payload: ChangePasswordRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    auth_service.change_user_password(
        db,
        user=current_user,
        current_password=payload.current_password,
        new_password=payload.new_password,
    )
    return {"message": "Password updated successfully."}


@router.post("/forgot-password/otp", response_model=SendOTPResponse)
def send_reset_password_otp(
    payload: ForgotPasswordRequest,
    db: Session = Depends(get_db),
):
    return otp_service.request_email_otp(
        db, email=payload.email, purpose="reset_password"
    )


@router.post("/reset-password/otp", status_code=status.HTTP_200_OK)
def reset_password_with_otp(
    payload: ResetPasswordOTPRequest,
    db: Session = Depends(get_db),
):
    otp_service.reset_password_with_otp(
        db,
        email=payload.email,
        otp_code=payload.otp_code,
        new_password=payload.new_password,
    )
    return {"message": "Password reset successfully. You can now sign in."}