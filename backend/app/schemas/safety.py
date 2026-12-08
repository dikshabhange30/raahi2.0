import uuid
from datetime import datetime
from typing import Literal
from pydantic import BaseModel, Field

AllowedReportTarget = Literal[
    "user",
    "community_owner",
    "moderator",
    "community",
    "post",
    "comment",
    "message",
]

AllowedReportCategory = Literal[
    "harassment",
    "threats",
    "scams",
    "spam",
    "impersonation",
    "privacy_violation",
    "abuse_of_authority",
    "other",
]

AllowedModActionType = Literal[
    "warn_user",
    "suspend_user",
    "unsuspend_user",
    "warn_creator",
    "revoke_creator",
    "restore_creator",
    "restrict_community",
    "suspend_community",
    "remove_community",
    "restore_community",
    "remove_content",
]


class ReportCreateRequest(BaseModel):
    target_type: AllowedReportTarget
    target_id: uuid.UUID
    community_id: uuid.UUID | None = None
    category: AllowedReportCategory
    description: str = Field(..., min_length=10, max_length=3000)


class ReportOut(BaseModel):
    id: uuid.UUID
    reporter_id: uuid.UUID
    reporter_name: str
    target_type: str
    target_id: uuid.UUID
    target_user_id: uuid.UUID | None
    target_user_name: str | None
    community_id: uuid.UUID | None
    community_name: str | None
    routing_tier: str
    category: str
    description: str
    status: str
    assigned_staff_id: uuid.UUID | None
    resolution_notes: str | None
    created_at: datetime
    resolved_at: datetime | None


class CommunityReportResolveRequest(BaseModel):
    decision: Literal["dismiss", "remove_content", "escalate"]
    notes: str = Field(..., min_length=3, max_length=1000)


class PlatformReportResolveRequest(BaseModel):
    status: Literal["under_review", "action_taken", "dismissed", "closed"]
    resolution_notes: str = Field(..., min_length=3, max_length=2000)
    moderation_action: AllowedModActionType | None = None


class PlatformModerationRequest(BaseModel):
    action_type: AllowedModActionType
    reason: str = Field(..., min_length=5, max_length=2000)
    report_id: uuid.UUID | None = None


class ModerationActionOut(BaseModel):
    id: uuid.UUID
    report_id: uuid.UUID | None
    actor_name: str | None
    target_type: str
    target_id: uuid.UUID
    target_user_id: uuid.UUID | None
    target_user_name: str | None
    action_type: str
    reason: str
    created_at: datetime


class AppealCreateRequest(BaseModel):
    moderation_action_id: uuid.UUID
    reason: str = Field(..., min_length=10, max_length=2000)


class AppealReviewRequest(BaseModel):
    decision: Literal["approved", "rejected"]
    decision_notes: str = Field(..., min_length=3, max_length=2000)


class AppealOut(BaseModel):
    id: uuid.UUID
    moderation_action_id: uuid.UUID
    action_type: str
    action_reason: str
    appellant_id: uuid.UUID
    appellant_name: str
    reason: str
    status: str
    decision_notes: str | None
    created_at: datetime
    reviewed_at: datetime | None


class PlatformUserOut(BaseModel):
    id: uuid.UUID
    email: str
    full_name: str
    city: str
    preferred_language: str
    gender: str
    status: str
    is_email_verified: bool
    can_create_communities: bool
    max_created_communities: int
    max_joined_communities: int
    owned_communities_count: int
    platform_roles: list[str]
    created_at: datetime


class PlatformCommunityOut(BaseModel):
    id: uuid.UUID
    name: str
    city: str
    primary_language: str
    category: str
    visibility: str
    gender_eligibility: str
    status: str
    owner_id: uuid.UUID
    owner_name: str
    owner_email: str
    member_count: int
    created_at: datetime


class PlatformRoleOut(BaseModel):
    id: uuid.UUID
    code: str
    name: str
    description: str | None


class StaffAssignRequest(BaseModel):
    email: str
    role_code: str


class GenderCorrectionAdminOut(BaseModel):
    id: uuid.UUID
    user_id: uuid.UUID
    user_name: str
    user_email: str
    current_gender: str
    requested_gender: str
    reason: str
    status: str
    review_notes: str | None
    created_at: datetime
    reviewed_at: datetime | None


class GenderCorrectionDecisionRequest(BaseModel):
    decision: Literal["approved", "rejected"]
    review_notes: str = Field(..., min_length=3, max_length=1000)


class AuditLogOut(BaseModel):
    id: uuid.UUID
    actor_id: uuid.UUID | None
    actor_name: str | None
    actor_role: str
    action: str
    resource_type: str
    resource_id: str
    details: dict | None
    ip_address: str | None
    created_at: datetime


class PlatformOverviewOut(BaseModel):
    total_users: int
    active_users: int
    suspended_users: int
    total_communities: int
    active_communities: int
    restricted_or_suspended_communities: int
    pending_platform_reports: int
    pending_appeals: int
    pending_gender_corrections: int