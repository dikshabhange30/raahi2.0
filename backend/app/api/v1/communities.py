import uuid
from fastapi import (
    APIRouter,
    Depends,
    File,
    HTTPException,
    Query,
    UploadFile,
    status,
)
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_current_user, get_current_verified_user
from app.db.session import get_db
from app.models.user import User
from app.models.community import Community, CommunityMember
from app.schemas.community import (
    CommunityCreateRequest,
    CommunityUpdateRequest,
    CommunityOut,
    JoinCommunityRequest,
    JoinRequestDecision,
    CommunityMemberOut,
    TransferOwnershipRequest,
    MyCommunityCapacityOut,
)
from app.services import community_service, media_service

router = APIRouter(prefix="/communities", tags=["Communities"])


@router.get("/my/capacity", response_model=MyCommunityCapacityOut)
def get_my_capacity(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return community_service.get_user_capacity(db, current_user)


@router.get("/my/owned", response_model=list[CommunityOut])
def list_my_owned_communities(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    communities = (
        db.query(Community)
        .options(joinedload(Community.owner).joinedload(User.profile))
        .filter(
            Community.owner_id == current_user.id,
            Community.status != "archived",
        )
        .order_by(Community.created_at.desc())
        .all()
    )
    return [
        community_service.serialize_community(db, c, current_user)
        for c in communities
    ]


@router.get("/my/joined", response_model=list[CommunityOut])
def list_my_joined_communities(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    memberships = (
        db.query(CommunityMember)
        .options(
            joinedload(CommunityMember.community)
            .joinedload(Community.owner)
            .joinedload(User.profile)
        )
        .filter(
            CommunityMember.user_id == current_user.id,
            CommunityMember.status.in_(["active", "pending"]),
        )
        .order_by(CommunityMember.created_at.desc())
        .all()
    )
    return [
        community_service.serialize_community(db, m.community, current_user)
        for m in memberships
        if m.community and m.community.status != "archived"
    ]


@router.get("", response_model=list[CommunityOut])
def discover_communities(
    city: str | None = Query(default=None),
    language: str | None = Query(default=None),
    category: str | None = Query(default=None),
    search: str | None = Query(default=None),
    limit: int = Query(default=20, ge=1, le=50),
    offset: int = Query(default=0, ge=0),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    communities = community_service.list_discoverable_communities(
        db,
        city=city,
        language=language,
        category=category,
        search=search,
        limit=limit,
        offset=offset,
    )
    return [
        community_service.serialize_community(db, c, current_user)
        for c in communities
    ]


@router.post(
    "",
    response_model=CommunityOut,
    status_code=status.HTTP_201_CREATED,
)
def create_community(
    payload: CommunityCreateRequest,
    current_user: User = Depends(get_current_verified_user),
    db: Session = Depends(get_db),
):
    community = community_service.create_community(db, current_user, payload)
    full_community = community_service.get_community_by_id(db, community.id)
    return community_service.serialize_community(db, full_community, current_user)


@router.get("/{community_id}", response_model=CommunityOut)
def get_community(
    community_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    community = community_service.get_community_by_id(db, community_id)
    return community_service.serialize_community(db, community, current_user)


@router.patch("/{community_id}", response_model=CommunityOut)
def update_community(
    community_id: uuid.UUID,
    payload: CommunityUpdateRequest,
    current_user: User = Depends(get_current_verified_user),
    db: Session = Depends(get_db),
):
    community = community_service.get_community_by_id(db, community_id)
    updated = community_service.update_community(
        db, community, current_user, payload
    )
    return community_service.serialize_community(db, updated, current_user)


@router.post("/{community_id}/cover", response_model=CommunityOut)
async def upload_community_cover(
    community_id: uuid.UUID,
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_verified_user),
    db: Session = Depends(get_db),
):
    community = community_service.get_community_by_id(db, community_id)
    if community.owner_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the community creator can update the cover photo.",
        )

    new_url = await media_service.save_community_cover(
        community_id=community.id,
        upload=file,
        old_cover_url=community.image_url,
    )
    community.image_url = new_url
    db.commit()
    db.refresh(community)
    return community_service.serialize_community(db, community, current_user)


@router.delete("/{community_id}/cover", response_model=CommunityOut)
def remove_community_cover(
    community_id: uuid.UUID,
    current_user: User = Depends(get_current_verified_user),
    db: Session = Depends(get_db),
):
    community = community_service.get_community_by_id(db, community_id)
    if community.owner_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the community creator can remove the cover photo.",
        )

    media_service.delete_local_cover(community.image_url)
    community.image_url = None
    db.commit()
    db.refresh(community)
    return community_service.serialize_community(db, community, current_user)


@router.post("/{community_id}/join", status_code=status.HTTP_200_OK)
def join_community(
    community_id: uuid.UUID,
    payload: JoinCommunityRequest | None = None,
    current_user: User = Depends(get_current_verified_user),
    db: Session = Depends(get_db),
):
    community = community_service.get_community_by_id(db, community_id)
    note = payload.join_note if payload else None
    membership = community_service.join_community(
        db, community, current_user, join_note=note
    )
    return {
        "message": (
            "Joined community successfully."
            if membership.status == "active"
            else "Join request submitted for owner/moderator approval."
        ),
        "membership_status": membership.status,
    }


@router.delete("/{community_id}/leave", status_code=status.HTTP_200_OK)
def leave_community(
    community_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    community = community_service.get_community_by_id(db, community_id)
    community_service.leave_community(db, community, current_user)
    return {"message": "Left community successfully."}


@router.get("/{community_id}/members", response_model=list[CommunityMemberOut])
def get_community_members(
    community_id: uuid.UUID,
    status_filter: str = Query(default="active"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    community = community_service.get_community_by_id(db, community_id)
    return community_service.list_community_members(
        db, community, current_user, status_filter=status_filter
    )


@router.post(
    "/{community_id}/requests/{member_record_id}/decision",
    status_code=status.HTTP_200_OK,
)
def review_join_request(
    community_id: uuid.UUID,
    member_record_id: uuid.UUID,
    payload: JoinRequestDecision,
    current_user: User = Depends(get_current_verified_user),
    db: Session = Depends(get_db),
):
    community = community_service.get_community_by_id(db, community_id)
    updated = community_service.decide_join_request(
        db, community, current_user, member_record_id, payload.decision
    )
    return {
        "message": f"Join request {updated.status}.",
        "membership_status": updated.status,
    }


@router.post("/{community_id}/transfer-ownership", response_model=CommunityOut)
def transfer_ownership(
    community_id: uuid.UUID,
    payload: TransferOwnershipRequest,
    current_user: User = Depends(get_current_verified_user),
    db: Session = Depends(get_db),
):
    community = community_service.get_community_by_id(db, community_id)
    transferred = community_service.transfer_community_ownership(
        db, community, current_user, payload.new_owner_user_id
    )
    full_community = community_service.get_community_by_id(db, transferred.id)
    return community_service.serialize_community(db, full_community, current_user)


@router.post("/{community_id}/archive", status_code=status.HTTP_200_OK)
def archive_community(
    community_id: uuid.UUID,
    current_user: User = Depends(get_current_verified_user),
    db: Session = Depends(get_db),
):
    community = community_service.get_community_by_id(db, community_id)
    community_service.archive_community(db, community, current_user)
    return {"message": "Community archived successfully."}