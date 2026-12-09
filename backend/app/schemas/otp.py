from typing import Literal
from pydantic import BaseModel, EmailStr, Field

from app.schemas.auth import RegisterRequest


class SendOTPRequest(BaseModel):
    email: EmailStr
    purpose: Literal["register", "login"]


class SendOTPResponse(BaseModel):
    message: str
    email: EmailStr
    purpose: str
    expires_in_seconds: int
    resend_cooldown_seconds: int
    dev_otp: str | None = None  # Populated ONLY when SMTP is disabled / in tests


class VerifyLoginOTPRequest(BaseModel):
    email: EmailStr
    otp_code: str = Field(..., min_length=6, max_length=6, pattern=r"^\d{6}$")


class VerifyRegisterOTPRequest(RegisterRequest):
    otp_code: str = Field(..., min_length=6, max_length=6, pattern=r"^\d{6}$")