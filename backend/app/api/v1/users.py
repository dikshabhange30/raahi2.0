from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.user import User, GenderCorrectionRequest
from app.schemas.user import (
    UserMeResponse,
    UserProfileUpdateRequest,
    GenderCorrectionCreateRequest,
    GenderCorrectionResponse,
)
from app.services import user_service

router = APIRouter(prefix="/users", tags=["Users & Profiles"])


def _serialize_user_me(user: User) -> UserMeResponse:
    role_codes = [upr.role.code for upr in user.platform_roles if upr.role]
    return UserMeResponse(
        id=user.id,
        email=user.email,
        is_email_verified=user.is_email_verified,
        status=user.status,
        created_at=user.created_at,
        profile=user.profile,
        entitlement=user.entitlement,
        platform_roles=role_codes,
    )


@router.get("/me", response_model=UserMeResponse)
def get_my_profile(current_user: User = Depends(get_current_user)):
    return _serialize_user_me(current_user)


@router.patch("/me", response_model=UserMeResponse)
def update_my_profile(
    payload: UserProfileUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    updated_user = user_service.update_user_profile(db, current_user, payload)
    return _serialize_user_me(updated_user)


@router.post(
    "/me/gender-correction",
    response_model=GenderCorrectionResponse,
    status_code=status.HTTP_201_CREATED,
)
def request_gender_correction(
    payload: GenderCorrectionCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return user_service.submit_gender_correction(db, current_user, payload)


@router.get(
    "/me/gender-correction",
    response_model=list[GenderCorrectionResponse],
)
def list_my_gender_corrections(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return (
        db.query(GenderCorrectionRequest)
        .filter(GenderCorrectionRequest.user_id == current_user.id)
        .order_by(GenderCorrectionRequest.created_at.desc())
        .all()
    )