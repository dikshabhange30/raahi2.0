import uuid
from datetime import datetime
from typing import Literal
from pydantic import BaseModel, EmailStr, Field

AllowedGender = Literal["male", "female", "non_binary"]


class UserProfileOut(BaseModel):
    full_name: str
    gender: str
    is_gender_public: bool
    city: str
    preferred_language: str
    bio: str | None
    avatar_url: str | None
    interests: list[str] = []
    languages: list[str] = []
    preferred_cities: list[str] = []
    onboarding_completed: bool = False

    model_config = {"from_attributes": True}


class UserEntitlementOut(BaseModel):
    max_created_communities: int
    max_joined_communities: int

    model_config = {"from_attributes": True}


class UserMeResponse(BaseModel):
    id: uuid.UUID
    email: EmailStr
    is_email_verified: bool
    status: str
    created_at: datetime
    profile: UserProfileOut
    entitlement: UserEntitlementOut
    platform_roles: list[str] = []

    model_config = {"from_attributes": True}


class UserProfileUpdateRequest(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    city: str | None = Field(default=None, min_length=2, max_length=100)
    preferred_language: str | None = Field(default=None, min_length=2, max_length=50)
    bio: str | None = Field(default=None, max_length=500)
    is_gender_public: bool | None = None


class ProfilePresetsOut(BaseModel):
    interests: list[str]
    languages: list[str]
    cities: list[str]
    min_interests: int = 3
    max_interests: int = 10
    min_languages: int = 1
    max_languages: int = 10
    min_cities: int = 1
    max_cities: int = 6


class UserPreferencesUpdateRequest(BaseModel):
    # Interests: strictly minimum 3, maximum 10
    interests: list[str] = Field(..., min_length=3, max_length=10)
    # Languages: change min_length=1 to 4 if you want to strictly require 4 languages
    languages: list[str] = Field(..., min_length=1, max_length=10)
    preferred_cities: list[str] = Field(..., min_length=1, max_length=6)


class RecommendedCommunityOut(BaseModel):
    id: uuid.UUID
    name: str
    description: str
    city: str
    primary_language: str
    category: str
    visibility: str
    gender_eligibility: str
    owner_name: str
    active_member_count: int
    is_joined: bool
    is_owner: bool
    match_score: int
    match_reasons: list[str]


class GenderCorrectionCreateRequest(BaseModel):
    requested_gender: AllowedGender
    reason: str = Field(..., min_length=10, max_length=1000)


class GenderCorrectionResponse(BaseModel):
    id: uuid.UUID
    current_gender: str
    requested_gender: str
    reason: str
    status: str
    review_notes: str | None
    created_at: datetime
    reviewed_at: datetime | None

    model_config = {"from_attributes": True}