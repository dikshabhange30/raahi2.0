import uuid
from datetime import datetime, timezone
from fastapi import HTTPException, status
from sqlalchemy import func, or_, and_
from sqlalchemy.orm import Session, joinedload

from app.models.user import User
from app.models.community import Community, CommunityMember
from app.models.communication import (
    Block,
    HelpRequest,
    Conversation,
    ConversationParticipant,
    Message,
    Notification,
)
from app.schemas.communication import (
    BlockUserOut,
    HelpRequestCreate,
    HelpRequestOut,
    MessageOut,
    ConversationOut,
    NotificationOut,
    NotificationListOut,
)
from app.services.discussion_service import get_user_community_role


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _get_blocked_user_ids(db: Session, user_id: uuid.UUID) -> set[uuid.UUID]:
    """Returns IDs of users whom `user_id` has blocked OR who have blocked `user_id`."""
    rows = (
        db.query(Block.blocker_id, Block.blocked_id)
        .filter(or_(Block.blocker_id == user_id, Block.blocked_id == user_id))
        .all()
    )
    blocked_ids: set[uuid.UUID] = set()
    for blocker_id, blocked_id in rows:
        if blocker_id == user_id:
            blocked_ids.add(blocked_id)
        else:
            blocked_ids.add(blocker_id)
    return blocked_ids


def is_blocked_between(
    db: Session, user_a: uuid.UUID, user_b: uuid.UUID
) -> bool:
    exists = (
        db.query(Block)
        .filter(
            or_(
                and_(Block.blocker_id == user_a, Block.blocked_id == user_b),
                and_(Block.blocker_id == user_b, Block.blocked_id == user_a),
            )
        )
        .first()
    )
    return exists is not None


def _get_user_active_community_ids(
    db: Session, user_id: uuid.UUID
) -> set[uuid.UUID]:
    owned = (
        db.query(Community.id)
        .filter(Community.owner_id == user_id, Community.status == "active")
        .all()
    )
    joined = (
        db.query(CommunityMember.community_id)
        .join(Community, Community.id == CommunityMember.community_id)
        .filter(
            CommunityMember.user_id == user_id,
            CommunityMember.status == "active",
            Community.status == "active",
        )
        .all()
    )
    return {r[0] for r in owned} | {r[0] for r in joined}


def _users_share_active_community(
    db: Session,
    user_a: uuid.UUID,
    user_b: uuid.UUID,
    community_id: uuid.UUID | None = None,
) -> bool:
    if community_id is not None:
        comm = (
            db.query(Community)
            .filter(Community.id == community_id, Community.status == "active")
            .first()
        )
        if not comm:
            return False
        role_a = get_user_community_role(db, comm, user_a)
        role_b = get_user_community_role(db, comm, user_b)
        return role_a is not None and role_b is not None

    comms_a = _get_user_active_community_ids(db, user_a)
    if not comms_a:
        return False
    comms_b = _get_user_active_community_ids(db, user_b)
    return bool(comms_a & comms_b)


def create_notification(
    db: Session,
    user_id: uuid.UUID,
    notification_type: str,
    title: str,
    body: str,
    link_url: str | None = None,
) -> Notification:
    notif = Notification(
        user_id=user_id,
        notification_type=notification_type,
        title=title,
        body=body,
        link_url=link_url,
        is_read=False,
    )
    db.add(notif)
    db.flush()
    return notif


# ---------------- BLOCKING ---------------- #


def block_user(db: Session, blocker: User, target_user_id: uuid.UUID) -> None:
    if blocker.id == target_user_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot block yourself.",
        )

    target = db.query(User).filter(User.id == target_user_id).first()
    if not target:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found.",
        )

    existing = (
        db.query(Block)
        .filter(
            Block.blocker_id == blocker.id,
            Block.blocked_id == target_user_id,
        )
        .first()
    )
    if not existing:
        db.add(Block(blocker_id=blocker.id, blocked_id=target_user_id))

    now = utc_now()
    db.query(HelpRequest).filter(
        HelpRequest.status == "pending",
        or_(
            and_(
                HelpRequest.sender_id == blocker.id,
                HelpRequest.receiver_id == target_user_id,
            ),
            and_(
                HelpRequest.sender_id == target_user_id,
                HelpRequest.receiver_id == blocker.id,
            ),
        ),
    ).update({"status": "cancelled", "responded_at": now})

    db.commit()


def unblock_user(
    db: Session, blocker: User, target_user_id: uuid.UUID
) -> None:
    record = (
        db.query(Block)
        .filter(
            Block.blocker_id == blocker.id,
            Block.blocked_id == target_user_id,
        )
        .first()
    )
    if not record:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Block record not found.",
        )
    db.delete(record)
    db.commit()


def list_blocked_users(db: Session, user: User) -> list[BlockUserOut]:
    rows = (
        db.query(Block)
        .options(joinedload(Block.blocked_user).joinedload(User.profile))
        .filter(Block.blocker_id == user.id)
        .order_by(Block.created_at.desc())
        .all()
    )
    return [
        BlockUserOut(
            blocked_id=b.blocked_id,
            full_name=b.blocked_user.profile.full_name,
            city=b.blocked_user.profile.city,
            created_at=b.created_at,
        )
        for b in rows
        if b.blocked_user and b.blocked_user.profile
    ]


# ---------------- GROUP MEMBERS DIRECTORY (FOR CHAT & PRIVATE REQUESTS) ---------------- #


def list_group_members_for_chat(
    db: Session, community: Community, viewer: User
) -> list[dict]:
    """
    Returns all active members of `community` (Creator + active members)
    along with `viewer`'s private-chat connection status with each person.
    Accessible to the Creator and any active member of the group.
    """
    viewer_role = get_user_community_role(db, community, viewer.id)
    if viewer_role is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only active members and the community creator can view group members.",
        )

    blocked_ids = _get_blocked_user_ids(db, viewer.id)

    # Load all pending or accepted help requests involving `viewer`
    rel_requests = (
        db.query(HelpRequest)
        .filter(
            HelpRequest.status.in_(["pending", "accepted"]),
            or_(
                HelpRequest.sender_id == viewer.id,
                HelpRequest.receiver_id == viewer.id,
            ),
        )
        .order_by(HelpRequest.created_at.desc())
        .all()
    )

    request_by_other: dict[uuid.UUID, HelpRequest] = {}
    for req in rel_requests:
        other_id = (
            req.receiver_id if req.sender_id == viewer.id else req.sender_id
        )
        if other_id not in request_by_other:
            request_by_other[other_id] = req

    # Map accepted help requests -> direct conversation IDs
    accepted_req_ids = [
        r.id for r in request_by_other.values() if r.status == "accepted"
    ]
    conv_by_req_id: dict[uuid.UUID, uuid.UUID] = {}
    if accepted_req_ids:
        convs = (
            db.query(Conversation.id, Conversation.help_request_id)
            .filter(Conversation.help_request_id.in_(accepted_req_ids))
            .all()
        )
        conv_by_req_id = {req_id: cid for cid, req_id in convs if req_id}

    def _build_entry(
        member_user: User, role_label: str
    ) -> dict:
        uid = member_user.id
        prof = member_user.profile
        conn_status = "none"
        help_req_id = None
        conv_id = None

        if uid == viewer.id:
            conn_status = "self"
        elif uid in blocked_ids:
            conn_status = "blocked"
        elif uid in request_by_other:
            req = request_by_other[uid]
            help_req_id = req.id
            if req.status == "accepted":
                conn_status = "connected"
                conv_id = conv_by_req_id.get(req.id)
            elif req.sender_id == viewer.id:
                conn_status = "pending_sent"
            else:
                conn_status = "pending_received"

        return {
            "user_id": uid,
            "full_name": prof.full_name if prof else "Member",
            "avatar_url": prof.avatar_url if prof else None,
            "city": prof.city if prof else "",
            "role": role_label,
            "connection_status": conn_status,
            "help_request_id": help_req_id,
            "conversation_id": conv_id,
        }

    entries: list[dict] = []

    # 1. Include Community Creator first
    owner = (
        db.query(User)
        .options(joinedload(User.profile))
        .filter(User.id == community.owner_id)
        .first()
    )
    if owner:
        entries.append(_build_entry(owner, "owner"))

    # 2. Include all active joined members (moderators first, then members)
    active_members = (
        db.query(CommunityMember)
        .options(joinedload(CommunityMember.user).joinedload(User.profile))
        .filter(
            CommunityMember.community_id == community.id,
            CommunityMember.status == "active",
        )
        .order_by(CommunityMember.joined_at.asc())
        .all()
    )
    active_members.sort(key=lambda m: 0 if m.role == "moderator" else 1)

    for m in active_members:
        if m.user and m.user_id != community.owner_id:
            entries.append(_build_entry(m.user, m.role))

    return entries


# ---------------- HELP REQUESTS (PRIVATE CHAT REQUESTS) ---------------- #


def serialize_help_request(
    db: Session, req: HelpRequest
) -> HelpRequestOut:
    conv_id = None
    if req.status == "accepted":
        conv = (
            db.query(Conversation.id)
            .filter(Conversation.help_request_id == req.id)
            .scalar()
        )
        conv_id = conv

    return HelpRequestOut(
        id=req.id,
        sender_id=req.sender_id,
        sender_name=req.sender.profile.full_name,
        sender_city=req.sender.profile.city,
        receiver_id=req.receiver_id,
        receiver_name=req.receiver.profile.full_name,
        community_id=req.community_id,
        community_name=req.community.name if req.community else None,
        message=req.message,
        status=req.status,
        conversation_id=conv_id,
        created_at=req.created_at,
        responded_at=req.responded_at,
    )


def send_help_request(
    db: Session, sender: User, payload: HelpRequestCreate
) -> tuple[HelpRequest, Notification]:
    if sender.id == payload.receiver_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot send a private chat request to yourself.",
        )

    receiver = (
        db.query(User)
        .options(joinedload(User.profile))
        .filter(User.id == payload.receiver_id, User.status == "active")
        .first()
    )
    if not receiver:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Recipient user not found.",
        )

    if is_blocked_between(db, sender.id, receiver.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Cannot send a private chat request due to user privacy/block settings.",
        )

    if payload.community_id:
        comm = (
            db.query(Community)
            .filter(Community.id == payload.community_id)
            .first()
        )
        if not comm:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Referenced community not found.",
            )

    # Strict group rule: private chat requests can ONLY be sent between members of the same group
    if not _users_share_active_community(
        db, sender.id, receiver.id, payload.community_id
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only send private chat requests to members of a community group you belong to.",
        )

    pending_exists = (
        db.query(HelpRequest)
        .filter(
            HelpRequest.status == "pending",
            or_(
                and_(
                    HelpRequest.sender_id == sender.id,
                    HelpRequest.receiver_id == receiver.id,
                ),
                and_(
                    HelpRequest.sender_id == receiver.id,
                    HelpRequest.receiver_id == sender.id,
                ),
            ),
        )
        .first()
    )
    if pending_exists:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="There is already a pending private chat request between you and this member.",
        )

    accepted_exists = (
        db.query(HelpRequest)
        .filter(
            HelpRequest.status == "accepted",
            or_(
                and_(
                    HelpRequest.sender_id == sender.id,
                    HelpRequest.receiver_id == receiver.id,
                ),
                and_(
                    HelpRequest.sender_id == receiver.id,
                    HelpRequest.receiver_id == sender.id,
                ),
            ),
        )
        .first()
    )
    if accepted_exists:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You already have an active private chat with this member.",
        )

    req = HelpRequest(
        sender_id=sender.id,
        receiver_id=receiver.id,
        community_id=payload.community_id,
        message=payload.message.strip(),
        status="pending",
    )
    db.add(req)
    db.flush()

    notif = create_notification(
        db,
        user_id=receiver.id,
        notification_type="help_request_received",
        title=f"New private chat request from {sender.profile.full_name}",
        body=payload.message.strip()[:140],
        link_url="/app/help-requests",
    )

    db.commit()
    db.refresh(req)
    return req, notif


def list_help_requests(
    db: Session, user: User, direction: str = "incoming"
) -> list[HelpRequestOut]:
    query = db.query(HelpRequest).options(
        joinedload(HelpRequest.sender).joinedload(User.profile),
        joinedload(HelpRequest.receiver).joinedload(User.profile),
        joinedload(HelpRequest.community),
    )
    if direction == "outgoing":
        query = query.filter(HelpRequest.sender_id == user.id)
    else:
        query = query.filter(HelpRequest.receiver_id == user.id)

    rows = query.order_by(HelpRequest.created_at.desc()).all()
    return [serialize_help_request(db, r) for r in rows]


def respond_to_help_request(
    db: Session,
    receiver: User,
    request_id: uuid.UUID,
    decision: str,
) -> tuple[HelpRequest, Conversation | None, Notification]:
    req = (
        db.query(HelpRequest)
        .options(
            joinedload(HelpRequest.sender).joinedload(User.profile),
            joinedload(HelpRequest.receiver).joinedload(User.profile),
            joinedload(HelpRequest.community),
        )
        .filter(HelpRequest.id == request_id)
        .first()
    )
    if not req:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Private chat request not found.",
        )

    if req.receiver_id != receiver.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the recipient can accept or reject this request.",
        )

    if req.status != "pending":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"This request is already {req.status}.",
        )

    if is_blocked_between(db, req.sender_id, receiver.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Cannot respond to a blocked user's request.",
        )

    now = utc_now()
    req.responded_at = now
    conversation: Conversation | None = None

    if decision == "reject":
        req.status = "rejected"
        notif = create_notification(
            db,
            user_id=req.sender_id,
            notification_type="help_request_rejected",
            title=f"{receiver.profile.full_name} declined your private chat request",
            body="You can continue connecting in the community group chat.",
            link_url="/app/help-requests",
        )
        db.commit()
        db.refresh(req)
        return req, None, notif

    req.status = "accepted"
    conversation = Conversation(
        conversation_type="direct",
        help_request_id=req.id,
        last_message_at=now,
    )
    db.add(conversation)
    db.flush()

    db.add_all(
        [
            ConversationParticipant(
                conversation_id=conversation.id,
                user_id=req.sender_id,
                last_read_at=now,
            ),
            ConversationParticipant(
                conversation_id=conversation.id,
                user_id=receiver.id,
                last_read_at=now,
            ),
        ]
    )

    notif = create_notification(
        db,
        user_id=req.sender_id,
        notification_type="help_request_accepted",
        title=f"{receiver.profile.full_name} accepted your private chat request",
        body="Private 1-on-1 chat is now unlocked. Say hello!",
        link_url=f"/app/messages?conversation={conversation.id}",
    )

    db.commit()
    db.refresh(req)
    db.refresh(conversation)
    return req, conversation, notif


# ---------------- CONVERSATIONS & MESSAGES ---------------- #


def get_or_create_community_conversation(
    db: Session, community: Community, user: User
) -> Conversation:
    role = get_user_community_role(db, community, user.id)
    if role is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only active members and the community owner can access community chat.",
        )

    conv = (
        db.query(Conversation)
        .filter(
            Conversation.conversation_type == "community",
            Conversation.community_id == community.id,
        )
        .first()
    )
    if not conv:
        conv = Conversation(
            conversation_type="community",
            community_id=community.id,
            last_message_at=utc_now(),
        )
        db.add(conv)
        db.flush()

    part = (
        db.query(ConversationParticipant)
        .filter(
            ConversationParticipant.conversation_id == conv.id,
            ConversationParticipant.user_id == user.id,
        )
        .first()
    )
    if not part:
        db.add(
            ConversationParticipant(
                conversation_id=conv.id,
                user_id=user.id,
                last_read_at=utc_now(),
            )
        )
    db.commit()
    db.refresh(conv)
    return conv


def _verify_conversation_access(
    db: Session, conversation: Conversation, user: User
) -> None:
    if conversation.conversation_type == "community":
        community = (
            db.query(Community)
            .filter(Community.id == conversation.community_id)
            .first()
        )
        if not community or community.status != "active":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="This community chat is currently unavailable.",
            )
        role = get_user_community_role(db, community, user.id)
        if role is None:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You are not an active member of this community.",
            )
        part = (
            db.query(ConversationParticipant)
            .filter(
                ConversationParticipant.conversation_id == conversation.id,
                ConversationParticipant.user_id == user.id,
            )
            .first()
        )
        if not part:
            db.add(
                ConversationParticipant(
                    conversation_id=conversation.id,
                    user_id=user.id,
                )
            )
            db.flush()
    else:
        participants = (
            db.query(ConversationParticipant)
            .filter(ConversationParticipant.conversation_id == conversation.id)
            .all()
        )
        participant_ids = {p.user_id for p in participants}
        if user.id not in participant_ids:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You are not authorized to access this private conversation.",
            )
        other_ids = participant_ids - {user.id}
        for other_id in other_ids:
            if is_blocked_between(db, user.id, other_id):
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Messaging is disabled because one of the users has blocked the other.",
                )


def _count_unread(
    db: Session, conversation_id: uuid.UUID, user_id: uuid.UUID
) -> int:
    part = (
        db.query(ConversationParticipant)
        .filter(
            ConversationParticipant.conversation_id == conversation_id,
            ConversationParticipant.user_id == user_id,
        )
        .first()
    )
    query = db.query(func.count(Message.id)).filter(
        Message.conversation_id == conversation_id,
        Message.sender_id != user_id,
        Message.is_deleted.is_(False),
    )
    if part and part.last_read_at:
        query = query.filter(Message.created_at > part.last_read_at)
    return query.scalar() or 0


def list_user_conversations(db: Session, user: User) -> list[ConversationOut]:
    results: list[ConversationOut] = []

    direct_parts = (
        db.query(ConversationParticipant)
        .options(
            joinedload(ConversationParticipant.conversation)
            .joinedload(Conversation.participants)
            .joinedload(ConversationParticipant.user)
            .joinedload(User.profile)
        )
        .filter(ConversationParticipant.user_id == user.id)
        .all()
    )

    seen_conv_ids: set[uuid.UUID] = set()
    for part in direct_parts:
        conv = part.conversation
        if not conv or conv.conversation_type != "direct":
            continue
        seen_conv_ids.add(conv.id)
        other_part = next(
            (p for p in conv.participants if p.user_id != user.id), None
        )
        other_name = (
            other_part.user.profile.full_name
            if other_part and other_part.user and other_part.user.profile
            else "Member"
        )
        other_city = (
            other_part.user.profile.city
            if other_part and other_part.user and other_part.user.profile
            else None
        )
        last_msg = (
            db.query(Message)
            .filter(Message.conversation_id == conv.id)
            .order_by(Message.created_at.desc())
            .first()
        )
        preview = None
        if last_msg:
            preview = (
                "[Message deleted]"
                if last_msg.is_deleted
                else last_msg.content[:80]
            )

        results.append(
            ConversationOut(
                id=conv.id,
                conversation_type="direct",
                title=other_name,
                subtitle=f"Direct Chat • {other_city}" if other_city else "Direct Chat",
                other_user_id=other_part.user_id if other_part else None,
                unread_count=_count_unread(db, conv.id, user.id),
                last_message_preview=preview,
                last_message_at=conv.last_message_at,
            )
        )

    owned_comms = (
        db.query(Community)
        .filter(Community.owner_id == user.id, Community.status == "active")
        .all()
    )
    joined_memberships = (
        db.query(CommunityMember)
        .options(joinedload(CommunityMember.community))
        .filter(
            CommunityMember.user_id == user.id,
            CommunityMember.status == "active",
        )
        .all()
    )
    active_communities = {c.id: c for c in owned_comms}
    for m in joined_memberships:
        if m.community and m.community.status == "active":
            active_communities[m.community.id] = m.community

    for comm in active_communities.values():
        conv = get_or_create_community_conversation(db, comm, user)
        if conv.id in seen_conv_ids:
            continue
        last_msg = (
            db.query(Message)
            .options(joinedload(Message.sender).joinedload(User.profile))
            .filter(Message.conversation_id == conv.id)
            .order_by(Message.created_at.desc())
            .first()
        )
        preview = None
        if last_msg:
            sender_label = (
                last_msg.sender.profile.full_name
                if last_msg.sender and last_msg.sender.profile
                else "Member"
            )
            preview = (
                f"{sender_label}: [Message deleted]"
                if last_msg.is_deleted
                else f"{sender_label}: {last_msg.content[:65]}"
            )

        results.append(
            ConversationOut(
                id=conv.id,
                conversation_type="community",
                title=comm.name,
                subtitle=f"Community Group Chat • {comm.city}",
                community_id=comm.id,
                unread_count=_count_unread(db, conv.id, user.id),
                last_message_preview=preview,
                last_message_at=conv.last_message_at,
            )
        )

    results.sort(key=lambda c: c.last_message_at, reverse=True)
    return results


def serialize_message(
    db: Session,
    msg: Message,
    viewer_id: uuid.UUID,
    blocked_ids: set[uuid.UUID],
    community: Community | None = None,
) -> MessageOut:
    sender_name = (
        msg.sender.profile.full_name
        if msg.sender and msg.sender.profile
        else "Member"
    )
    sender_role = None
    if community:
        sender_role = get_user_community_role(db, community, msg.sender_id) or "member"

    is_blocked = (
        msg.sender_id != viewer_id and msg.sender_id in blocked_ids
    )
    display_content = (
        "[Message deleted]"
        if msg.is_deleted
        else ("[Hidden from blocked member]" if is_blocked else msg.content)
    )

    return MessageOut(
        id=msg.id,
        conversation_id=msg.conversation_id,
        sender_id=msg.sender_id,
        sender_name=sender_name,
        sender_role=sender_role,
        content=display_content,
        is_deleted=msg.is_deleted,
        is_sender_blocked=is_blocked,
        created_at=msg.created_at,
    )


def list_conversation_messages(
    db: Session,
    conversation_id: uuid.UUID,
    user: User,
    limit: int = 50,
) -> list[MessageOut]:
    conv = (
        db.query(Conversation)
        .filter(Conversation.id == conversation_id)
        .first()
    )
    if not conv:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Conversation not found.",
        )

    _verify_conversation_access(db, conv, user)

    community = None
    if conv.conversation_type == "community" and conv.community_id:
        community = (
            db.query(Community)
            .filter(Community.id == conv.community_id)
            .first()
        )

    part = (
        db.query(ConversationParticipant)
        .filter(
            ConversationParticipant.conversation_id == conv.id,
            ConversationParticipant.user_id == user.id,
        )
        .first()
    )
    if part:
        part.last_read_at = utc_now()
        db.commit()

    messages = (
        db.query(Message)
        .options(joinedload(Message.sender).joinedload(User.profile))
        .filter(Message.conversation_id == conv.id)
        .order_by(Message.created_at.asc())
        .limit(limit)
        .all()
    )

    blocked_ids = _get_blocked_user_ids(db, user.id)
    return [
        serialize_message(db, m, user.id, blocked_ids, community)
        for m in messages
    ]


def send_chat_message(
    db: Session,
    conversation_id: uuid.UUID,
    sender: User,
    content: str,
) -> tuple[Message, set[uuid.UUID], Community | None]:
    conv = (
        db.query(Conversation)
        .filter(Conversation.id == conversation_id)
        .first()
    )
    if not conv:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Conversation not found.",
        )

    _verify_conversation_access(db, conv, sender)

    now = utc_now()
    msg = Message(
        conversation_id=conv.id,
        sender_id=sender.id,
        content=content.strip(),
        is_deleted=False,
    )
    conv.last_message_at = now
    db.add(msg)

    sender_part = (
        db.query(ConversationParticipant)
        .filter(
            ConversationParticipant.conversation_id == conv.id,
            ConversationParticipant.user_id == sender.id,
        )
        .first()
    )
    if sender_part:
        sender_part.last_read_at = now

    community = None
    recipient_ids: set[uuid.UUID] = set()

    if conv.conversation_type == "community" and conv.community_id:
        community = (
            db.query(Community)
            .filter(Community.id == conv.community_id)
            .first()
        )
        if community:
            community.last_activity_at = now
            recipient_ids.add(community.owner_id)
            active_member_ids = (
                db.query(CommunityMember.user_id)
                .filter(
                    CommunityMember.community_id == community.id,
                    CommunityMember.status == "active",
                )
                .all()
            )
            recipient_ids.update(row[0] for row in active_member_ids)
    else:
        parts = (
            db.query(ConversationParticipant.user_id)
            .filter(ConversationParticipant.conversation_id == conv.id)
            .all()
        )
        recipient_ids.update(row[0] for row in parts)

    db.commit()
    db.refresh(msg)
    msg = (
        db.query(Message)
        .options(joinedload(Message.sender).joinedload(User.profile))
        .filter(Message.id == msg.id)
        .first()
    )
    return msg, recipient_ids, community


def delete_chat_message(
    db: Session, message_id: uuid.UUID, actor: User
) -> Message:
    msg = (
        db.query(Message)
        .options(joinedload(Message.conversation))
        .filter(Message.id == message_id)
        .first()
    )
    if not msg:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Message not found.",
        )

    is_sender = msg.sender_id == actor.id
    can_moderate = False
    if (
        msg.conversation.conversation_type == "community"
        and msg.conversation.community_id
    ):
        comm = (
            db.query(Community)
            .filter(Community.id == msg.conversation.community_id)
            .first()
        )
        if comm:
            role = get_user_community_role(db, comm, actor.id)
            can_moderate = role in ("owner", "moderator")

    if not is_sender and not can_moderate:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to delete this message.",
        )

    msg.is_deleted = True
    db.commit()
    db.refresh(msg)
    return msg


# ---------------- NOTIFICATIONS ---------------- #


def list_user_notifications(
    db: Session, user: User, limit: int = 30
) -> NotificationListOut:
    unread_count = (
        db.query(func.count(Notification.id))
        .filter(
            Notification.user_id == user.id,
            Notification.is_read.is_(False),
        )
        .scalar()
        or 0
    )
    items = (
        db.query(Notification)
        .filter(Notification.user_id == user.id)
        .order_by(Notification.created_at.desc())
        .limit(limit)
        .all()
    )
    return NotificationListOut(
        unread_count=unread_count,
        items=[NotificationOut.model_validate(n, from_attributes=True) for n in items],
    )


def mark_notification_read(
    db: Session, user: User, notification_id: uuid.UUID
) -> None:
    notif = (
        db.query(Notification)
        .filter(
            Notification.id == notification_id,
            Notification.user_id == user.id,
        )
        .first()
    )
    if not notif:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Notification not found.",
        )
    notif.is_read = True
    db.commit()


def mark_all_notifications_read(db: Session, user: User) -> None:
    db.query(Notification).filter(
        Notification.user_id == user.id,
        Notification.is_read.is_(False),
    ).update({"is_read": True})
    db.commit()