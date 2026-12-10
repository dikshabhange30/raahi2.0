from typing import Literal
from pydantic import BaseModel, EmailStr, Field, field_validator

AllowedGender = Literal["male", "female", "non_binary"]


class RegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=128)
    confirm_password: str = Field(..., min_length=8, max_length=128)
    gender: AllowedGender
    city: str = Field(..., min_length=2, max_length=100)
    preferred_language: str = Field(..., min_length=2, max_length=50)
    bio: str | None = Field(default=None, max_length=500)

    @field_validator("password")
    @classmethod
    def validate_password_strength(cls, value: str) -> str:
        if not any(ch.isalpha() for ch in value) or not any(
            ch.isdigit() for ch in value
        ):
            raise ValueError(
                "Password must contain at least one letter and one number."
            )
        return value

    @field_validator("confirm_password")
    @classmethod
    def passwords_match(cls, confirm_val: str, info) -> str:
        if "password" in info.data and confirm_val != info.data["password"]:
            raise ValueError("Passwords do not match.")
        return confirm_val


class RegisterResponse(BaseModel):
    message: str
    user_id: str
    email: EmailStr
    dev_verification_token: str | None = None


class VerifyEmailRequest(BaseModel):
    token: str = Field(..., min_length=10)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class RefreshRequest(BaseModel):
    refresh_token: str = Field(..., min_length=10)


class LogoutRequest(BaseModel):
    refresh_token: str = Field(..., min_length=10)


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ForgotPasswordResponse(BaseModel):
    message: str
    dev_reset_token: str | None = None


class ResetPasswordRequest(BaseModel):
    token: str = Field(..., min_length=10)
    new_password: str = Field(..., min_length=8, max_length=128)
    confirm_password: str = Field(..., min_length=8, max_length=128)

    @field_validator("new_password")
    @classmethod
    def validate_password_strength(cls, value: str) -> str:
        if not any(ch.isalpha() for ch in value) or not any(
            ch.isdigit() for ch in value
        ):
            raise ValueError(
                "Password must contain at least one letter and one number."
            )
        return value

    @field_validator("confirm_password")
    @classmethod
    def passwords_match(cls, confirm_val: str, info) -> str:
        if "new_password" in info.data and confirm_val != info.data["new_password"]:
            raise ValueError("Passwords do not match.")
        return confirm_val


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(..., min_length=1)
    new_password: str = Field(..., min_length=8, max_length=128)
    confirm_password: str = Field(..., min_length=8, max_length=128)

    @field_validator("new_password")
    @classmethod
    def validate_password_strength(cls, value: str) -> str:
        if not any(ch.isalpha() for ch in value) or not any(
            ch.isdigit() for ch in value
        ):
            raise ValueError(
                "Password must contain at least one letter and one number."
            )
        return value

    @field_validator("confirm_password")
    @classmethod
    def passwords_match(cls, confirm_val: str, info) -> str:
        if "new_password" in info.data and confirm_val != info.data["new_password"]:
            raise ValueError("Passwords do not match.")
        return confirm_val


class ResetPasswordOTPRequest(BaseModel):
    email: EmailStr
    otp_code: str = Field(..., min_length=6, max_length=6)
    new_password: str = Field(..., min_length=8, max_length=128)
    confirm_password: str = Field(..., min_length=8, max_length=128)

    @field_validator("new_password")
    @classmethod
    def validate_password_strength(cls, value: str) -> str:
        if not any(ch.isalpha() for ch in value) or not any(
            ch.isdigit() for ch in value
        ):
            raise ValueError(
                "Password must contain at least one letter and one number."
            )
        return value

    @field_validator("confirm_password")
    @classmethod
    def passwords_match(cls, confirm_val: str, info) -> str:
        if "new_password" in info.data and confirm_val != info.data["new_password"]:
            raise ValueError("Passwords do not match.")
        return confirm_val