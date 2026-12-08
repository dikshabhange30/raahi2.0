from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.models.user import User, GenderCorrectionRequest
from app.schemas.user import (
    UserProfileUpdateRequest,
    GenderCorrectionCreateRequest,
)


def update_user_profile(
    db: Session, user: User, payload: UserProfileUpdateRequest
) -> User:
    profile = user.profile

    if payload.full_name is not None:
        profile.full_name = payload.full_name.strip()
    if payload.city is not None:
        profile.city = payload.city.strip()
    if payload.preferred_language is not None:
        profile.preferred_language = payload.preferred_language.strip()
    if payload.bio is not None:
        profile.bio = payload.bio.strip()
    if payload.is_gender_public is not None:
        profile.is_gender_public = payload.is_gender_public

    db.commit()
    db.refresh(user)
    return user


def submit_gender_correction(
    db: Session, user: User, payload: GenderCorrectionCreateRequest
) -> GenderCorrectionRequest:
    current_gender = user.profile.gender

    if payload.requested_gender == current_gender:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Requested gender matches your current profile gender.",
        )

    pending_exists = (
        db.query(GenderCorrectionRequest)
        .filter(
            GenderCorrectionRequest.user_id == user.id,
            GenderCorrectionRequest.status == "pending",
        )
        .first()
    )
    if pending_exists:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You already have a pending gender correction request.",
        )

    request_row = GenderCorrectionRequest(
        user_id=user.id,
        current_gender=current_gender,
        requested_gender=payload.requested_gender,
        reason=payload.reason.strip(),
        status="pending",
    )
    db.add(request_row)
    db.commit()
    db.refresh(request_row)
    return request_row