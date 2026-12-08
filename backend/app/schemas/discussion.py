import uuid
from datetime import datetime
from typing import Literal
from pydantic import BaseModel, Field

AllowedPostType = Literal["discussion", "question", "announcement", "recommendation"]
AllowedReactionTarget = Literal["post", "comment"]
AllowedReactionType = Literal["like", "helpful", "insightful"]


class PostCreateRequest(BaseModel):
    post_type: AllowedPostType = "discussion"
    title: str = Field(..., min_length=3, max_length=200)
    content: str = Field(..., min_length=5, max_length=10000)


class PostUpdateRequest(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=200)
    content: str | None = Field(default=None, min_length=5, max_length=10000)


class PostRemoveRequest(BaseModel):
    reason: str | None = Field(default=None, max_length=500)


class ReactionCountsOut(BaseModel):
    like: int = 0
    helpful: int = 0
    insightful: int = 0
    total: int = 0
    user_reaction: str | None = None


class PostOut(BaseModel):
    id: uuid.UUID
    community_id: uuid.UUID
    community_name: str
    author_id: uuid.UUID
    author_name: str
    author_role: str  # 'owner', 'moderator', or 'member'
    post_type: str
    title: str
    content: str
    is_pinned: bool
    comment_count: int
    reactions: ReactionCountsOut
    is_saved: bool = False
    created_at: datetime
    updated_at: datetime


class CommentCreateRequest(BaseModel):
    content: str = Field(..., min_length=1, max_length=3000)
    parent_comment_id: uuid.UUID | None = None


class CommentUpdateRequest(BaseModel):
    content: str = Field(..., min_length=1, max_length=3000)


class CommentOut(BaseModel):
    id: uuid.UUID
    post_id: uuid.UUID
    author_id: uuid.UUID
    author_name: str
    author_role: str
    parent_comment_id: uuid.UUID | None
    content: str
    reactions: ReactionCountsOut
    created_at: datetime
    updated_at: datetime


class ReactionToggleRequest(BaseModel):
    target_type: AllowedReactionTarget
    target_id: uuid.UUID
    reaction_type: AllowedReactionType = "like"


class ModeratorRoleUpdateRequest(BaseModel):
    role: Literal["member", "moderator"]


class RemoveMemberRequest(BaseModel):
    reason: str = Field(..., min_length=3, max_length=500)
    ban_from_community: bool = False


class CommunityModLogOut(BaseModel):
    id: uuid.UUID
    actor_name: str | None
    target_user_name: str | None
    action: str
    reason: str | None
    created_at: datetime