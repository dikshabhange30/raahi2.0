import uuid
from datetime import datetime
from typing import Literal
from pydantic import BaseModel, Field

AllowedCommunityGender = Literal[
    "unisex", "male_only", "female_only", "non_binary_only"
]
AllowedVisibility = Literal["public", "private"]
AllowedMemberStatus = Literal["pending", "active", "rejected", "left", "removed"]
AllowedMemberRole = Literal["member", "moderator"]


class CommunityCreateRequest(BaseModel):
    name: str = Field(..., min_length=3, max_length=120)
    description: str = Field(..., min_length=10, max_length=3000)
    city: str = Field(..., min_length=2, max_length=100)
    primary_language: str = Field(..., min_length=2, max_length=50)
    category: str = Field(..., min_length=2, max_length=80)
    gender_eligibility: AllowedCommunityGender = "unisex"
    visibility: AllowedVisibility = "public"
    approval_required: bool = False
    rules_text: str | None = Field(default=None, max_length=5000)
    image_url: str | None = Field(default=None, max_length=500)


class CommunityUpdateRequest(BaseModel):
    name: str | None = Field(default=None, min_length=3, max_length=120)
    description: str | None = Field(default=None, min_length=10, max_length=3000)
    city: str | None = Field(default=None, min_length=2, max_length=100)
    primary_language: str | None = Field(default=None, min_length=2, max_length=50)
    category: str | None = Field(default=None, min_length=2, max_length=80)
    gender_eligibility: AllowedCommunityGender | None = None
    visibility: AllowedVisibility | None = None
    approval_required: bool | None = None
    rules_text: str | None = Field(default=None, max_length=5000)
    image_url: str | None = Field(default=None, max_length=500)


class CommunityOut(BaseModel):
    id: uuid.UUID
    owner_id: uuid.UUID
    owner_name: str
    name: str
    slug: str
    description: str
    city: str
    primary_language: str
    category: str
    gender_eligibility: str
    visibility: str
    approval_required: bool
    rules_text: str | None
    image_url: str | None
    status: str
    active_member_count: int
    current_user_role: str | None = None  # 'owner', 'moderator', 'member', or None
    current_user_membership_status: str | None = None  # 'active', 'pending', etc.
    is_current_user_eligible: bool = True
    created_at: datetime
    last_activity_at: datetime


class JoinCommunityRequest(BaseModel):
    join_note: str | None = Field(default=None, max_length=500)


class JoinRequestDecision(BaseModel):
    decision: Literal["approve", "reject"]


class CommunityMemberOut(BaseModel):
    id: uuid.UUID
    user_id: uuid.UUID
    full_name: str
    city: str
    preferred_language: str
    role: str
    status: str
    join_note: str | None
    joined_at: datetime | None
    created_at: datetime


class TransferOwnershipRequest(BaseModel):
    new_owner_user_id: uuid.UUID


class MyCommunityCapacityOut(BaseModel):
    created_count: int
    max_created_communities: int
    joined_count: int
    max_joined_communities: int