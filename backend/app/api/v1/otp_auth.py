from fastapi import APIRouter, Depends, Request, status
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.schemas.auth import TokenResponse
from app.schemas.otp import (
    SendOTPRequest,
    SendOTPResponse,
    VerifyLoginOTPRequest,
    VerifyRegisterOTPRequest,
)
from app.services import otp_service

router = APIRouter(prefix="/auth/otp", tags=["Email OTP Authentication"])


@router.post("/send", response_model=SendOTPResponse)
def send_otp(
    payload: SendOTPRequest,
    db: Session = Depends(get_db),
):
    return otp_service.request_email_otp(
        db, email=payload.email, purpose=payload.purpose
    )


@router.post("/login/verify", response_model=TokenResponse)
def verify_login_otp(
    payload: VerifyLoginOTPRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    user_agent = request.headers.get("user-agent")
    ip_addr = request.client.host if request.client else None
    return otp_service.verify_login_with_otp(
        db,
        email=payload.email,
        otp_code=payload.otp_code,
        user_agent=user_agent,
        ip_address=ip_addr,
    )


@router.post(
    "/register/verify",
    response_model=TokenResponse,
    status_code=status.HTTP_201_CREATED,
)
def verify_register_otp(
    payload: VerifyRegisterOTPRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    user_agent = request.headers.get("user-agent")
    ip_addr = request.client.host if request.client else None
    return otp_service.verify_register_with_otp(
        db,
        payload=payload,
        user_agent=user_agent,
        ip_address=ip_addr,
    )
