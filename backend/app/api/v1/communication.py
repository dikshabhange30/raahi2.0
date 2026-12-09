import uuid
import jwt
from pydantic import BaseModel
from fastapi import (
    APIRouter,
    Depends,
    Query,
    WebSocket,
    WebSocketDisconnect,
    status,
)
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_current_user, get_current_verified_user
from app.core.security import decode_access_token
from app.core.ws_manager import ws_manager
from app.db.session import get_db, SessionLocal
from app.models.user import User
from app.schemas.communication import (
    BlockUserOut,
    HelpRequestCreate,
    HelpRequestDecision,
    HelpRequestOut,
    MessageCreateRequest,
    MessageOut,
    ConversationOut,
    NotificationListOut,
)
from app.services import community_service, communication_service

router = APIRouter(tags=["Communication, Chat & Notifications"])


class GroupChatMemberOut(BaseModel):
    user_id: uuid.UUID
    full_name: str
    avatar_url: str | None = None
    city: str
    role: str
    connection_status: str
    help_request_id: uuid.UUID | None = None
    conversation_id: uuid.UUID | None = None


# ---------------- BLOCKING ---------------- #


@router.post("/users/{target_user_id}/block", status_code=status.HTTP_200_OK)
def block_user(
    target_user_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    communication_service.block_user(db, current_user, target_user_id)
    return {"message": "User blocked successfully."}


@router.delete("/users/{target_user_id}/block", status_code=status.HTTP_200_OK)
def unblock_user(
    target_user_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    communication_service.unblock_user(db, current_user, target_user_id)
    return {"message": "User unblocked successfully."}


@router.get("/users/me/blocked", response_model=list[BlockUserOut])
def get_blocked_users(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return communication_service.list_blocked_users(db, current_user)


# ---------------- HELP REQUESTS (PRIVATE CHAT REQUESTS) ---------------- #


@router.post(
    "/help-requests",
    response_model=HelpRequestOut,
    status_code=status.HTTP_201_CREATED,
)
async def send_help_request(
    payload: HelpRequestCreate,
    current_user: User = Depends(get_current_verified_user),
    db: Session = Depends(get_db),
):
    req, notif = communication_service.send_help_request(
        db, current_user, payload
    )
    await ws_manager.send_to_user(
        payload.receiver_id,
        {
            "type": "new_notification",
            "notification": {
                "id": str(notif.id),
                "title": notif.title,
                "body": notif.body,
                "link_url": notif.link_url,
            },
        },
    )
    reqs = communication_service.list_help_requests(
        db, current_user, direction="outgoing"
    )
    return next(r for r in reqs if r.id == req.id)


@router.get("/help-requests", response_model=list[HelpRequestOut])
def get_help_requests(
    direction: str = Query(default="incoming"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return communication_service.list_help_requests(
        db, current_user, direction=direction
    )


@router.patch(
    "/help-requests/{request_id}",
    response_model=HelpRequestOut,
)
async def decide_help_request(
    request_id: uuid.UUID,
    payload: HelpRequestDecision,
    current_user: User = Depends(get_current_verified_user),
    db: Session = Depends(get_db),
):
    req, conv, notif = communication_service.respond_to_help_request(
        db, current_user, request_id, payload.decision
    )
    await ws_manager.send_to_user(
        req.sender_id,
        {
            "type": "new_notification",
            "notification": {
                "id": str(notif.id),
                "title": notif.title,
                "body": notif.body,
                "link_url": notif.link_url,
            },
        },
    )
    return communication_service.serialize_help_request(db, req)


# ---------------- CONVERSATIONS & GROUP CHAT ---------------- #


@router.get("/conversations", response_model=list[ConversationOut])
def get_my_conversations(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return communication_service.list_user_conversations(db, current_user)


@router.get(
    "/communities/{community_id}/chat",
    response_model=ConversationOut,
)
def get_community_chat_room(
    community_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    community = community_service.get_community_by_id(db, community_id)
    conv = communication_service.get_or_create_community_conversation(
        db, community, current_user
    )
    return ConversationOut(
        id=conv.id,
        conversation_type="community",
        title=community.name,
        subtitle=f"Community Group Chat • {community.city}",
        community_id=community.id,
        unread_count=0,
        last_message_at=conv.last_message_at,
    )


@router.get(
    "/communities/{community_id}/chat/members",
    response_model=list[GroupChatMemberOut],
)
def get_community_chat_members(
    community_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    community = community_service.get_community_by_id(db, community_id)
    return communication_service.list_group_members_for_chat(
        db, community, current_user
    )


@router.get(
    "/conversations/{conversation_id}/messages",
    response_model=list[MessageOut],
)
def get_messages(
    conversation_id: uuid.UUID,
    limit: int = Query(default=50, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return communication_service.list_conversation_messages(
        db, conversation_id, current_user, limit=limit
    )


@router.post(
    "/conversations/{conversation_id}/messages",
    response_model=MessageOut,
    status_code=status.HTTP_201_CREATED,
)
async def post_message(
    conversation_id: uuid.UUID,
    payload: MessageCreateRequest,
    current_user: User = Depends(get_current_verified_user),
    db: Session = Depends(get_db),
):
    msg, recipient_ids, community = communication_service.send_chat_message(
        db, conversation_id, current_user, payload.content
    )
    serialized = communication_service.serialize_message(
        db, msg, current_user.id, set(), community
    )

    await ws_manager.broadcast_to_users(
        recipient_ids,
        {
            "type": "new_message",
            "conversation_id": str(conversation_id),
            "message": serialized.model_dump(mode="json"),
        },
    )
    return serialized


@router.delete("/messages/{message_id}", status_code=status.HTTP_200_OK)
def delete_message(
    message_id: uuid.UUID,
    current_user: User = Depends(get_current_verified_user),
    db: Session = Depends(get_db),
):
    communication_service.delete_chat_message(db, message_id, current_user)
    return {"message": "Message deleted."}


# ---------------- NOTIFICATIONS ---------------- #


@router.get("/notifications", response_model=NotificationListOut)
def get_notifications(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return communication_service.list_user_notifications(db, current_user)


@router.post(
    "/notifications/{notification_id}/read",
    status_code=status.HTTP_200_OK,
)
def read_notification(
    notification_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    communication_service.mark_notification_read(
        db, current_user, notification_id
    )
    return {"message": "Notification marked as read."}


@router.post("/notifications/read-all", status_code=status.HTTP_200_OK)
def read_all_notifications(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    communication_service.mark_all_notifications_read(db, current_user)
    return {"message": "All notifications marked as read."}


# ---------------- REAL-TIME WEBSOCKET GATEWAY ---------------- #


@router.websocket("/ws")
async def websocket_endpoint(
    websocket: WebSocket,
    token: str = Query(...),
):
    db = SessionLocal()
    try:
        try:
            payload = decode_access_token(token)
            user_id = uuid.UUID(payload["sub"])
        except (jwt.InvalidTokenError, KeyError, ValueError):
            await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
            return

        user = (
            db.query(User)
            .options(joinedload(User.profile))
            .filter(User.id == user_id, User.status == "active")
            .first()
        )
        if not user:
            await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
            return
    finally:
        db.close()

    await ws_manager.connect(user.id, websocket)
    try:
        while True:
            data = await websocket.receive_json()
            msg_type = data.get("type")

            if msg_type == "ping":
                await websocket.send_json({"type": "pong"})

            elif msg_type == "send_message":
                conv_id_raw = data.get("conversation_id")
                content = (data.get("content") or "").strip()
                if not conv_id_raw or not content:
                    continue

                db_msg = SessionLocal()
                try:
                    sender_obj = (
                        db_msg.query(User)
                        .options(joinedload(User.profile))
                        .filter(User.id == user.id)
                        .first()
                    )
                    msg, recipient_ids, community = (
                        communication_service.send_chat_message(
                            db_msg,
                            uuid.UUID(conv_id_raw),
                            sender_obj,
                            content,
                        )
                    )
                    serialized = communication_service.serialize_message(
                        db_msg, msg, sender_obj.id, set(), community
                    )
                    await ws_manager.broadcast_to_users(
                        recipient_ids,
                        {
                            "type": "new_message",
                            "conversation_id": str(conv_id_raw),
                            "message": serialized.model_dump(mode="json"),
                        },
                    )
                except Exception as exc:
                    await websocket.send_json(
                        {"type": "error", "detail": str(exc)}
                    )
                finally:
                    db_msg.close()
    except WebSocketDisconnect:
        ws_manager.disconnect(user.id, websocket)