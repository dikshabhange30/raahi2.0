from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.presets import (
    PRESET_CITIES,
    PRESET_INTERESTS,
    PRESET_LANGUAGES,
)
from app.db.session import get_db
from app.models.user import User, GenderCorrectionRequest
from app.schemas.user import (
    UserMeResponse,
    UserProfileUpdateRequest,
    ProfilePresetsOut,
    UserPreferencesUpdateRequest,
    RecommendedCommunityOut,
    GenderCorrectionCreateRequest,
    GenderCorrectionResponse,
)
from app.services import user_service, preferences_service, media_service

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


@router.get("/profile-presets", response_model=ProfilePresetsOut)
def get_profile_presets():
    return ProfilePresetsOut(
        interests=PRESET_INTERESTS,
        languages=PRESET_LANGUAGES,
        cities=PRESET_CITIES,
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


@router.post("/me/avatar", response_model=UserMeResponse)
async def upload_my_avatar(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not current_user.profile:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User profile not found.",
        )

    new_url = await media_service.save_profile_avatar(
        user_id=current_user.id,
        upload=file,
        old_avatar_url=current_user.profile.avatar_url,
    )
    current_user.profile.avatar_url = new_url
    db.commit()
    db.refresh(current_user)
    return _serialize_user_me(current_user)


@router.delete("/me/avatar", response_model=UserMeResponse)
def remove_my_avatar(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not current_user.profile:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User profile not found.",
        )

    media_service.delete_local_avatar(current_user.profile.avatar_url)
    current_user.profile.avatar_url = None
    db.commit()
    db.refresh(current_user)
    return _serialize_user_me(current_user)


@router.put("/me/preferences", response_model=UserMeResponse)
def update_my_preferences(
    payload: UserPreferencesUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    updated_user = preferences_service.update_user_preferences(
        db, current_user, payload
    )
    return _serialize_user_me(updated_user)


@router.get(
    "/me/recommended-communities",
    response_model=list[RecommendedCommunityOut],
)
def get_my_recommended_communities(
    limit: int = Query(default=6, ge=1, le=20),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return preferences_service.get_recommended_communities(
        db, current_user, limit=limit
    )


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