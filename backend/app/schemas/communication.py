import uuid
from datetime import datetime
from typing import Literal
from pydantic import BaseModel, Field


class BlockUserOut(BaseModel):
    blocked_id: uuid.UUID
    full_name: str
    city: str
    created_at: datetime


class HelpRequestCreate(BaseModel):
    receiver_id: uuid.UUID
    community_id: uuid.UUID | None = None
    message: str = Field(..., min_length=5, max_length=1000)


class HelpRequestDecision(BaseModel):
    decision: Literal["accept", "reject"]


class HelpRequestOut(BaseModel):
    id: uuid.UUID
    sender_id: uuid.UUID
    sender_name: str
    sender_city: str
    receiver_id: uuid.UUID
    receiver_name: str
    community_id: uuid.UUID | None
    community_name: str | None
    message: str
    status: str
    conversation_id: uuid.UUID | None = None
    created_at: datetime
    responded_at: datetime | None


class MessageCreateRequest(BaseModel):
    content: str = Field(..., min_length=1, max_length=4000)


class MessageOut(BaseModel):
    id: uuid.UUID
    conversation_id: uuid.UUID
    sender_id: uuid.UUID
    sender_name: str
    sender_role: str | None = None  # 'owner', 'moderator', 'member' in community chats
    content: str
    is_deleted: bool
    is_sender_blocked: bool = False
    created_at: datetime


class ConversationOut(BaseModel):
    id: uuid.UUID
    conversation_type: str  # 'direct' | 'community'
    title: str
    subtitle: str | None = None
    other_user_id: uuid.UUID | None = None
    community_id: uuid.UUID | None = None
    unread_count: int = 0
    last_message_preview: str | None = None
    last_message_at: datetime


class NotificationOut(BaseModel):
    id: uuid.UUID
    notification_type: str
    title: str
    body: str
    link_url: str | None
    is_read: bool
    created_at: datetime


class NotificationListOut(BaseModel):
    unread_count: int
    items: list[NotificationOut]