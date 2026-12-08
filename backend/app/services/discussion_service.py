import uuid
from datetime import datetime, timezone
from fastapi import HTTPException, status
from sqlalchemy import func, or_
from sqlalchemy.orm import Session, joinedload

from app.models.user import User
from app.models.community import Community, CommunityMember, CommunityBan
from app.models.discussion import (
    Post,
    Comment,
    Reaction,
    SavedPost,
    CommunityModLog,
)
from app.schemas.discussion import (
    PostCreateRequest,
    PostUpdateRequest,
    PostOut,
    ReactionCountsOut,
    CommentCreateRequest,
    CommentUpdateRequest,
    CommentOut,
    ReactionToggleRequest,
    CommunityModLogOut,
)


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def get_user_community_role(
    db: Session, community: Community, user_id: uuid.UUID
) -> str | None:
    """Returns 'owner', 'moderator', 'member', or None if not an active participant."""
    if community.owner_id == user_id:
        return "owner"

    membership = (
        db.query(CommunityMember)
        .filter(
            CommunityMember.community_id == community.id,
            CommunityMember.user_id == user_id,
            CommunityMember.status == "active",
        )
        .first()
    )
    return membership.role if membership else None


def _ensure_can_read_community(
    db: Session, community: Community, user: User
) -> str | None:
    role = get_user_community_role(db, community, user.id)
    if community.visibility == "private" and role is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You must be an active member to view content in this private community.",
        )
    return role


def _ensure_active_participant(
    db: Session, community: Community, user: User
) -> str:
    if community.status != "active":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This community is currently restricted or suspended.",
        )
    role = get_user_community_role(db, community, user.id)
    if role is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You must join this community before posting, commenting, or reacting.",
        )
    return role


def _log_mod_action(
    db: Session,
    community_id: uuid.UUID,
    actor_id: uuid.UUID,
    action: str,
    target_user_id: uuid.UUID | None = None,
    target_id: uuid.UUID | None = None,
    reason: str | None = None,
) -> None:
    db.add(
        CommunityModLog(
            community_id=community_id,
            actor_id=actor_id,
            target_user_id=target_user_id,
            action=action,
            target_id=target_id,
            reason=reason,
        )
    )


def _build_reaction_summary(
    db: Session,
    target_type: str,
    target_id: uuid.UUID,
    current_user_id: uuid.UUID,
) -> ReactionCountsOut:
    rows = (
        db.query(Reaction.reaction_type, func.count(Reaction.id))
        .filter(
            Reaction.target_type == target_type,
            Reaction.target_id == target_id,
        )
        .group_by(Reaction.reaction_type)
        .all()
    )
    counts = {"like": 0, "helpful": 0, "insightful": 0}
    for r_type, cnt in rows:
        if r_type in counts:
            counts[r_type] = cnt

    user_react = (
        db.query(Reaction.reaction_type)
        .filter(
            Reaction.target_type == target_type,
            Reaction.target_id == target_id,
            Reaction.user_id == current_user_id,
        )
        .scalar()
    )

    return ReactionCountsOut(
        like=counts["like"],
        helpful=counts["helpful"],
        insightful=counts["insightful"],
        total=sum(counts.values()),
        user_reaction=user_react,
    )


def serialize_post(
    db: Session, post: Post, community: Community, current_user: User
) -> PostOut:
    author_role = (
        get_user_community_role(db, community, post.author_id) or "member"
    )
    comment_count = (
        db.query(func.count(Comment.id))
        .filter(Comment.post_id == post.id, Comment.status == "active")
        .scalar()
        or 0
    )
    is_saved = (
        db.query(SavedPost)
        .filter(
            SavedPost.user_id == current_user.id,
            SavedPost.post_id == post.id,
        )
        .first()
        is not None
    )

    author_name = (
        post.author.profile.full_name
        if post.author and post.author.profile
        else "Member"
    )

    return PostOut(
        id=post.id,
        community_id=community.id,
        community_name=community.name,
        author_id=post.author_id,
        author_name=author_name,
        author_role=author_role,
        post_type=post.post_type,
        title=post.title,
        content=post.content,
        is_pinned=post.is_pinned,
        comment_count=comment_count,
        reactions=_build_reaction_summary(
            db, "post", post.id, current_user.id
        ),
        is_saved=is_saved,
        created_at=post.created_at,
        updated_at=post.updated_at,
    )


def create_post(
    db: Session,
    community: Community,
    user: User,
    payload: PostCreateRequest,
) -> Post:
    role = _ensure_active_participant(db, community, user)

    if payload.post_type == "announcement" and role not in ("owner", "moderator"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only community owners and moderators can publish announcements.",
        )

    now = utc_now()
    post = Post(
        community_id=community.id,
        author_id=user.id,
        post_type=payload.post_type,
        title=payload.title.strip(),
        content=payload.content.strip(),
        is_pinned=False,
        status="active",
    )
    community.last_activity_at = now
    db.add(post)
    db.commit()
    db.refresh(post)
    return post


def list_community_posts(
    db: Session,
    community: Community,
    user: User,
    post_type: str | None = None,
    search: str | None = None,
    limit: int = 20,
    offset: int = 0,
) -> list[PostOut]:
    _ensure_can_read_community(db, community, user)

    query = (
        db.query(Post)
        .options(joinedload(Post.author).joinedload(User.profile))
        .filter(
            Post.community_id == community.id,
            Post.status == "active",
        )
    )

    if post_type:
        query = query.filter(Post.post_type == post_type)
    if search:
        pattern = f"%{search.strip()}%"
        query = query.filter(
            or_(Post.title.ilike(pattern), Post.content.ilike(pattern))
        )

    posts = (
        query.order_by(Post.is_pinned.desc(), Post.created_at.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )
    return [serialize_post(db, p, community, user) for p in posts]


def get_active_post(db: Session, post_id: uuid.UUID) -> Post:
    post = (
        db.query(Post)
        .options(
            joinedload(Post.author).joinedload(User.profile),
            joinedload(Post.community).joinedload(Community.owner).joinedload(User.profile),
        )
        .filter(Post.id == post_id, Post.status == "active")
        .first()
    )
    if not post or not post.community or post.community.status == "archived":
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Post not found.",
        )
    return post


def update_post(
    db: Session, post: Post, user: User, payload: PostUpdateRequest
) -> Post:
    if post.author_id != user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only edit your own posts.",
        )

    if payload.title is not None:
        post.title = payload.title.strip()
    if payload.content is not None:
        post.content = payload.content.strip()

    db.commit()
    db.refresh(post)
    return post


def remove_post(
    db: Session,
    post: Post,
    actor: User,
    reason: str | None = None,
) -> None:
    role = get_user_community_role(db, post.community, actor.id)
    is_author = post.author_id == actor.id
    is_moderator = role in ("owner", "moderator")

    if not is_author and not is_moderator:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to delete this post.",
        )

    post.status = "removed"
    post.removed_by = actor.id
    post.removal_reason = reason.strip() if reason else None

    if not is_author and is_moderator:
        _log_mod_action(
            db,
            community_id=post.community_id,
            actor_id=actor.id,
            action="remove_post",
            target_user_id=post.author_id,
            target_id=post.id,
            reason=reason or "Removed by community moderator/owner",
        )

    db.commit()


def toggle_pin_post(db: Session, post: Post, actor: User) -> Post:
    role = get_user_community_role(db, post.community, actor.id)
    if role not in ("owner", "moderator"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only community owners and moderators can pin or unpin posts.",
        )

    post.is_pinned = not post.is_pinned
    _log_mod_action(
        db,
        community_id=post.community_id,
        actor_id=actor.id,
        action="pin_post" if post.is_pinned else "unpin_post",
        target_user_id=post.author_id,
        target_id=post.id,
    )
    db.commit()
    db.refresh(post)
    return post


def serialize_comment(
    db: Session, comment: Comment, community: Community, current_user: User
) -> CommentOut:
    author_role = (
        get_user_community_role(db, community, comment.author_id) or "member"
    )
    author_name = (
        comment.author.profile.full_name
        if comment.author and comment.author.profile
        else "Member"
    )
    return CommentOut(
        id=comment.id,
        post_id=comment.post_id,
        author_id=comment.author_id,
        author_name=author_name,
        author_role=author_role,
        parent_comment_id=comment.parent_comment_id,
        content=comment.content,
        reactions=_build_reaction_summary(
            db, "comment", comment.id, current_user.id
        ),
        created_at=comment.created_at,
        updated_at=comment.updated_at,
    )


def create_comment(
    db: Session, post: Post, user: User, payload: CommentCreateRequest
) -> Comment:
    _ensure_active_participant(db, post.community, user)

    if payload.parent_comment_id:
        parent = (
            db.query(Comment)
            .filter(
                Comment.id == payload.parent_comment_id,
                Comment.post_id == post.id,
                Comment.status == "active",
            )
            .first()
        )
        if not parent:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Parent comment not found on this post.",
            )

    now = utc_now()
    comment = Comment(
        post_id=post.id,
        author_id=user.id,
        parent_comment_id=payload.parent_comment_id,
        content=payload.content.strip(),
        status="active",
    )
    post.community.last_activity_at = now
    db.add(comment)
    db.commit()
    db.refresh(comment)
    return comment


def list_post_comments(
    db: Session, post: Post, user: User
) -> list[CommentOut]:
    _ensure_can_read_community(db, post.community, user)
    comments = (
        db.query(Comment)
        .options(joinedload(Comment.author).joinedload(User.profile))
        .filter(
            Comment.post_id == post.id,
            Comment.status == "active",
        )
        .order_by(Comment.created_at.asc())
        .all()
    )
    return [
        serialize_comment(db, c, post.community, user) for c in comments
    ]


def update_comment(
    db: Session, comment_id: uuid.UUID, user: User, payload: CommentUpdateRequest
) -> Comment:
    comment = (
        db.query(Comment)
        .options(
            joinedload(Comment.author).joinedload(User.profile),
            joinedload(Comment.post).joinedload(Post.community),
        )
        .filter(Comment.id == comment_id, Comment.status == "active")
        .first()
    )
    if not comment:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Comment not found.",
        )
    if comment.author_id != user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only edit your own comments.",
        )

    comment.content = payload.content.strip()
    db.commit()
    db.refresh(comment)
    return comment


def remove_comment(
    db: Session, comment_id: uuid.UUID, actor: User
) -> None:
    comment = (
        db.query(Comment)
        .options(joinedload(Comment.post).joinedload(Post.community))
        .filter(Comment.id == comment_id, Comment.status == "active")
        .first()
    )
    if not comment:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Comment not found.",
        )

    community = comment.post.community
    role = get_user_community_role(db, community, actor.id)
    is_author = comment.author_id == actor.id
    is_moderator = role in ("owner", "moderator")

    if not is_author and not is_moderator:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to remove this comment.",
        )

    comment.status = "removed"
    comment.removed_by = actor.id

    if not is_author and is_moderator:
        _log_mod_action(
            db,
            community_id=community.id,
            actor_id=actor.id,
            action="remove_comment",
            target_user_id=comment.author_id,
            target_id=comment.id,
            reason="Removed by community moderator/owner",
        )

    db.commit()


def toggle_reaction(
    db: Session, user: User, payload: ReactionToggleRequest
) -> ReactionCountsOut:
    # Verify target exists and user is an active participant in that community
    if payload.target_type == "post":
        post = get_active_post(db, payload.target_id)
        community = post.community
    else:
        comment = (
            db.query(Comment)
            .options(joinedload(Comment.post).joinedload(Post.community))
            .filter(Comment.id == payload.target_id, Comment.status == "active")
            .first()
        )
        if not comment:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Comment not found.",
            )
        community = comment.post.community

    _ensure_active_participant(db, community, user)

    existing = (
        db.query(Reaction)
        .filter(
            Reaction.user_id == user.id,
            Reaction.target_type == payload.target_type,
            Reaction.target_id == payload.target_id,
        )
        .first()
    )

    if existing:
        if existing.reaction_type == payload.reaction_type:
            # Clicking the same reaction again removes it
            db.delete(existing)
        else:
            # Switching reaction type updates it
            existing.reaction_type = payload.reaction_type
    else:
        db.add(
            Reaction(
                user_id=user.id,
                target_type=payload.target_type,
                target_id=payload.target_id,
                reaction_type=payload.reaction_type,
            )
        )

    db.commit()
    return _build_reaction_summary(
        db, payload.target_type, payload.target_id, user.id
    )


def toggle_save_post(db: Session, post: Post, user: User) -> bool:
    _ensure_can_read_community(db, post.community, user)

    existing = (
        db.query(SavedPost)
        .filter(
            SavedPost.user_id == user.id,
            SavedPost.post_id == post.id,
        )
        .first()
    )

    if existing:
        db.delete(existing)
        db.commit()
        return False

    db.add(SavedPost(user_id=user.id, post_id=post.id))
    db.commit()
    return True


def list_saved_posts(db: Session, user: User) -> list[PostOut]:
    saved_rows = (
        db.query(SavedPost)
        .options(
            joinedload(SavedPost.post)
            .joinedload(Post.author)
            .joinedload(User.profile),
            joinedload(SavedPost.post)
            .joinedload(Post.community)
            .joinedload(Community.owner)
            .joinedload(User.profile),
        )
        .filter(SavedPost.user_id == user.id)
        .order_by(SavedPost.created_at.desc())
        .all()
    )

    results = []
    for row in saved_rows:
        post = row.post
        if (
            post
            and post.status == "active"
            and post.community
            and post.community.status == "active"
        ):
            # Ensure user still has read access if community became private
            if post.community.visibility == "private":
                if get_user_community_role(db, post.community, user.id) is None:
                    continue
            results.append(serialize_post(db, post, post.community, user))
    return results


def update_member_role(
    db: Session,
    community: Community,
    owner: User,
    member_user_id: uuid.UUID,
    new_role: str,
) -> CommunityMember:
    if community.owner_id != owner.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the community owner can appoint or remove moderators.",
        )

    membership = (
        db.query(CommunityMember)
        .filter(
            CommunityMember.community_id == community.id,
            CommunityMember.user_id == member_user_id,
            CommunityMember.status == "active",
        )
        .first()
    )
    if not membership:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Active community member not found.",
        )

    membership.role = new_role
    _log_mod_action(
        db,
        community_id=community.id,
        actor_id=owner.id,
        action=(
            "appoint_moderator"
            if new_role == "moderator"
            else "demote_moderator"
        ),
        target_user_id=member_user_id,
    )
    db.commit()
    db.refresh(membership)
    return membership


def remove_community_member(
    db: Session,
    community: Community,
    actor: User,
    target_user_id: uuid.UUID,
    reason: str,
    ban_from_community: bool = False,
) -> None:
    actor_role = get_user_community_role(db, community, actor.id)
    if actor_role not in ("owner", "moderator"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only community owners and moderators can remove members.",
        )

    if target_user_id == community.owner_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="The community owner cannot be removed or banned.",
        )

    membership = (
        db.query(CommunityMember)
        .filter(
            CommunityMember.community_id == community.id,
            CommunityMember.user_id == target_user_id,
            CommunityMember.status == "active",
        )
        .first()
    )
    if not membership:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Active member not found in this community.",
        )

    # Moderators cannot remove other moderators—only the owner can
    if actor_role == "moderator" and membership.role == "moderator":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Moderators cannot remove other moderators.",
        )

    membership.status = "removed"
    membership.role = "member"

    if ban_from_community:
        existing_ban = (
            db.query(CommunityBan)
            .filter(
                CommunityBan.community_id == community.id,
                CommunityBan.user_id == target_user_id,
            )
            .first()
        )
        if existing_ban:
            existing_ban.banned_by = actor.id
            existing_ban.reason = reason.strip()
            existing_ban.expires_at = None
        else:
            db.add(
                CommunityBan(
                    community_id=community.id,
                    user_id=target_user_id,
                    banned_by=actor.id,
                    reason=reason.strip(),
                )
            )

    _log_mod_action(
        db,
        community_id=community.id,
        actor_id=actor.id,
        action="ban_member" if ban_from_community else "remove_member",
        target_user_id=target_user_id,
        reason=reason.strip(),
    )
    db.commit()


def list_community_mod_logs(
    db: Session, community: Community, actor: User
) -> list[CommunityModLogOut]:
    role = get_user_community_role(db, community, actor.id)
    if role not in ("owner", "moderator"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only community owners and moderators can view moderation audit logs.",
        )

    logs = (
        db.query(CommunityModLog)
        .options(
            joinedload(CommunityModLog.actor).joinedload(User.profile),
            joinedload(CommunityModLog.target_user).joinedload(User.profile),
        )
        .filter(CommunityModLog.community_id == community.id)
        .order_by(CommunityModLog.created_at.desc())
        .limit(50)
        .all()
    )

    return [
        CommunityModLogOut(
            id=log.id,
            actor_name=(
                log.actor.profile.full_name
                if log.actor and log.actor.profile
                else None
            ),
            target_user_name=(
                log.target_user.profile.full_name
                if log.target_user and log.target_user.profile
                else None
            ),
            action=log.action,
            reason=log.reason,
            created_at=log.created_at,
        )
        for log in logs
    ]