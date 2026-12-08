import uuid
from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_current_verified_user
from app.db.session import get_db
from app.models.user import User
from app.schemas.discussion import (
    PostCreateRequest,
    PostUpdateRequest,
    PostRemoveRequest,
    PostOut,
    CommentCreateRequest,
    CommentUpdateRequest,
    CommentOut,
    ReactionToggleRequest,
    ReactionCountsOut,
    ModeratorRoleUpdateRequest,
    RemoveMemberRequest,
    CommunityModLogOut,
)
from app.services import community_service, discussion_service

router = APIRouter(tags=["Discussions, Comments & Community Moderation"])


@router.get(
    "/communities/{community_id}/posts",
    response_model=list[PostOut],
)
def list_posts(
    community_id: uuid.UUID,
    post_type: str | None = Query(default=None),
    search: str | None = Query(default=None),
    limit: int = Query(default=20, ge=1, le=50),
    offset: int = Query(default=0, ge=0),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    community = community_service.get_community_by_id(db, community_id)
    return discussion_service.list_community_posts(
        db,
        community,
        current_user,
        post_type=post_type,
        search=search,
        limit=limit,
        offset=offset,
    )


@router.post(
    "/communities/{community_id}/posts",
    response_model=PostOut,
    status_code=status.HTTP_201_CREATED,
)
def create_post(
    community_id: uuid.UUID,
    payload: PostCreateRequest,
    current_user: User = Depends(get_current_verified_user),
    db: Session = Depends(get_db),
):
    community = community_service.get_community_by_id(db, community_id)
    post = discussion_service.create_post(db, community, current_user, payload)
    full_post = discussion_service.get_active_post(db, post.id)
    return discussion_service.serialize_post(
        db, full_post, community, current_user
    )


@router.get("/posts/{post_id}", response_model=PostOut)
def get_post(
    post_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    post = discussion_service.get_active_post(db, post_id)
    discussion_service._ensure_can_read_community(
        db, post.community, current_user
    )
    return discussion_service.serialize_post(
        db, post, post.community, current_user
    )


@router.patch("/posts/{post_id}", response_model=PostOut)
def update_post(
    post_id: uuid.UUID,
    payload: PostUpdateRequest,
    current_user: User = Depends(get_current_verified_user),
    db: Session = Depends(get_db),
):
    post = discussion_service.get_active_post(db, post_id)
    updated = discussion_service.update_post(db, post, current_user, payload)
    return discussion_service.serialize_post(
        db, updated, post.community, current_user
    )


@router.delete("/posts/{post_id}", status_code=status.HTTP_200_OK)
def delete_or_remove_post(
    post_id: uuid.UUID,
    payload: PostRemoveRequest | None = None,
    current_user: User = Depends(get_current_verified_user),
    db: Session = Depends(get_db),
):
    post = discussion_service.get_active_post(db, post_id)
    reason = payload.reason if payload else None
    discussion_service.remove_post(db, post, current_user, reason=reason)
    return {"message": "Post removed successfully."}


@router.post("/posts/{post_id}/pin", response_model=PostOut)
def toggle_pin_post(
    post_id: uuid.UUID,
    current_user: User = Depends(get_current_verified_user),
    db: Session = Depends(get_db),
):
    post = discussion_service.get_active_post(db, post_id)
    pinned = discussion_service.toggle_pin_post(db, post, current_user)
    return discussion_service.serialize_post(
        db, pinned, post.community, current_user
    )


@router.post("/posts/{post_id}/save", status_code=status.HTTP_200_OK)
def toggle_save_post(
    post_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    post = discussion_service.get_active_post(db, post_id)
    is_saved = discussion_service.toggle_save_post(db, post, current_user)
    return {
        "message": "Post saved." if is_saved else "Post removed from saved items.",
        "is_saved": is_saved,
    }


@router.get("/users/me/saved-posts", response_model=list[PostOut])
def get_my_saved_posts(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return discussion_service.list_saved_posts(db, current_user)


@router.get(
    "/posts/{post_id}/comments",
    response_model=list[CommentOut],
)
def list_comments(
    post_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    post = discussion_service.get_active_post(db, post_id)
    return discussion_service.list_post_comments(db, post, current_user)


@router.post(
    "/posts/{post_id}/comments",
    response_model=CommentOut,
    status_code=status.HTTP_201_CREATED,
)
def create_comment(
    post_id: uuid.UUID,
    payload: CommentCreateRequest,
    current_user: User = Depends(get_current_verified_user),
    db: Session = Depends(get_db),
):
    post = discussion_service.get_active_post(db, post_id)
    comment = discussion_service.create_comment(db, post, current_user, payload)
    # Reload with author profile
    comments = discussion_service.list_post_comments(db, post, current_user)
    return next(c for c in comments if c.id == comment.id)


@router.patch("/comments/{comment_id}", response_model=CommentOut)
def update_comment(
    comment_id: uuid.UUID,
    payload: CommentUpdateRequest,
    current_user: User = Depends(get_current_verified_user),
    db: Session = Depends(get_db),
):
    updated = discussion_service.update_comment(
        db, comment_id, current_user, payload
    )
    return discussion_service.serialize_comment(
        db, updated, updated.post.community, current_user
    )


@router.delete("/comments/{comment_id}", status_code=status.HTTP_200_OK)
def delete_or_remove_comment(
    comment_id: uuid.UUID,
    current_user: User = Depends(get_current_verified_user),
    db: Session = Depends(get_db),
):
    discussion_service.remove_comment(db, comment_id, current_user)
    return {"message": "Comment removed successfully."}


@router.post("/reactions", response_model=ReactionCountsOut)
def toggle_reaction(
    payload: ReactionToggleRequest,
    current_user: User = Depends(get_current_verified_user),
    db: Session = Depends(get_db),
):
    return discussion_service.toggle_reaction(db, current_user, payload)


@router.patch(
    "/communities/{community_id}/members/{member_user_id}/role",
    status_code=status.HTTP_200_OK,
)
def update_member_role(
    community_id: uuid.UUID,
    member_user_id: uuid.UUID,
    payload: ModeratorRoleUpdateRequest,
    current_user: User = Depends(get_current_verified_user),
    db: Session = Depends(get_db),
):
    community = community_service.get_community_by_id(db, community_id)
    membership = discussion_service.update_member_role(
        db, community, current_user, member_user_id, payload.role
    )
    return {
        "message": f"Member role updated to {membership.role}.",
        "role": membership.role,
    }


@router.post(
    "/communities/{community_id}/members/{member_user_id}/remove",
    status_code=status.HTTP_200_OK,
)
def remove_or_ban_member(
    community_id: uuid.UUID,
    member_user_id: uuid.UUID,
    payload: RemoveMemberRequest,
    current_user: User = Depends(get_current_verified_user),
    db: Session = Depends(get_db),
):
    community = community_service.get_community_by_id(db, community_id)
    discussion_service.remove_community_member(
        db,
        community,
        current_user,
        member_user_id,
        reason=payload.reason,
        ban_from_community=payload.ban_from_community,
    )
    return {
        "message": (
            "Member removed and banned from this community."
            if payload.ban_from_community
            else "Member removed from this community."
        )
    }


@router.get(
    "/communities/{community_id}/mod-logs",
    response_model=list[CommunityModLogOut],
)
def get_community_mod_logs(
    community_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    community = community_service.get_community_by_id(db, community_id)
    return discussion_service.list_community_mod_logs(
        db, community, current_user
    )