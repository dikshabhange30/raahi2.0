import re
import secrets
import uuid
from datetime import datetime, timezone
from fastapi import HTTPException, status
from sqlalchemy import func, or_
from sqlalchemy.orm import Session, joinedload

from app.models.user import User, UserEntitlement
from app.models.community import Community, CommunityMember, CommunityBan
from app.schemas.community import (
    CommunityCreateRequest,
    CommunityUpdateRequest,
    CommunityOut,
    CommunityMemberOut,
    MyCommunityCapacityOut,
)


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _generate_unique_slug(db: Session, name: str) -> str:
    base_slug = re.sub(r"[^a-z0-9]+", "-", name.lower().strip()).strip("-")
    if not base_slug:
        base_slug = "community"
    base_slug = base_slug[:120]

    for _ in range(5):
        suffix = secrets.token_hex(3)
        candidate = f"{base_slug}-{suffix}"
        exists = db.query(Community.id).filter(Community.slug == candidate).first()
        if not exists:
            return candidate
    return f"{base_slug}-{uuid.uuid4().hex[:8]}"


def is_gender_eligible(user_gender: str, community_eligibility: str) -> bool:
    if community_eligibility == "unisex":
        return True
    mapping = {
        "male": "male_only",
        "female": "female_only",
        "non_binary": "non_binary_only",
    }
    return mapping.get(user_gender) == community_eligibility


def _is_user_banned(db: Session, community_id: uuid.UUID, user_id: uuid.UUID) -> bool:
    now = utc_now()
    ban = (
        db.query(CommunityBan)
        .filter(
            CommunityBan.community_id == community_id,
            CommunityBan.user_id == user_id,
            or_(CommunityBan.expires_at.is_(None), CommunityBan.expires_at > now),
        )
        .first()
    )
    return ban is not None


def _get_active_created_count(db: Session, user_id: uuid.UUID) -> int:
    # Archived communities do not consume active creation slots;
    # restricted/suspended ones still count so creators cannot evade restrictions.
    return (
        db.query(func.count(Community.id))
        .filter(
            Community.owner_id == user_id,
            Community.status != "archived",
        )
        .scalar()
        or 0
    )


def _get_active_joined_count(db: Session, user_id: uuid.UUID) -> int:
    return (
        db.query(func.count(CommunityMember.id))
        .filter(
            CommunityMember.user_id == user_id,
            CommunityMember.status == "active",
        )
        .scalar()
        or 0
    )


def get_user_capacity(db: Session, user: User) -> MyCommunityCapacityOut:
    return MyCommunityCapacityOut(
        created_count=_get_active_created_count(db, user.id),
        max_created_communities=user.entitlement.max_created_communities,
        joined_count=_get_active_joined_count(db, user.id),
        max_joined_communities=user.entitlement.max_joined_communities,
    )


def serialize_community(
    db: Session, community: Community, current_user: User | None = None
) -> CommunityOut:
    active_members = (
        db.query(func.count(CommunityMember.id))
        .filter(
            CommunityMember.community_id == community.id,
            CommunityMember.status == "active",
        )
        .scalar()
        or 0
    )
    # Include the primary owner in the displayed headcount
    total_headcount = active_members + 1

    user_role = None
    membership_status = None
    eligible = True

    if current_user:
        eligible = is_gender_eligible(
            current_user.profile.gender, community.gender_eligibility
        )
        if community.owner_id == current_user.id:
            user_role = "owner"
            membership_status = "active"
        else:
            membership = (
                db.query(CommunityMember)
                .filter(
                    CommunityMember.community_id == community.id,
                    CommunityMember.user_id == current_user.id,
                )
                .first()
            )
            if membership:
                membership_status = membership.status
                if membership.status == "active":
                    user_role = membership.role

    owner_name = (
        community.owner.profile.full_name
        if community.owner and community.owner.profile
        else "Community Creator"
    )

    return CommunityOut(
        id=community.id,
        owner_id=community.owner_id,
        owner_name=owner_name,
        name=community.name,
        slug=community.slug,
        description=community.description,
        city=community.city,
        primary_language=community.primary_language,
        category=community.category,
        gender_eligibility=community.gender_eligibility,
        visibility=community.visibility,
        approval_required=community.approval_required,
        rules_text=community.rules_text,
        image_url=community.image_url,
        status=community.status,
        active_member_count=total_headcount,
        current_user_role=user_role,
        current_user_membership_status=membership_status,
        is_current_user_eligible=eligible,
        created_at=community.created_at,
        last_activity_at=community.last_activity_at,
    )


def create_community(
    db: Session, user: User, payload: CommunityCreateRequest
) -> Community:
    # 1. Verify creator's gender matches the community they want to create
    if not is_gender_eligible(user.profile.gender, payload.gender_eligibility):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You cannot create a gender-restricted community that excludes your own profile gender.",
        )

    # 2. Row-level lock on UserEntitlement to prevent concurrent race conditions
    entitlement = (
        db.query(UserEntitlement)
        .filter(UserEntitlement.user_id == user.id)
        .with_for_update()
        .first()
    )
    if not entitlement:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User entitlement record not found.",
        )
    
    if not entitlement.can_create_communities:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your community creation privileges have been suspended by Platform Safety.",
        )

    current_created = _get_active_created_count(db, user.id)
    if current_created >= entitlement.max_created_communities:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=(
                f"Community creation limit reached ({current_created}/"
                f"{entitlement.max_created_communities}). Upgrade your plan or archive an existing community."
            ),
        )

    # Private communities always require approval
    approval_required = (
        True if payload.visibility == "private" else payload.approval_required
    )

    community = Community(
        owner_id=user.id,
        name=payload.name.strip(),
        slug=_generate_unique_slug(db, payload.name),
        description=payload.description.strip(),
        city=payload.city.strip(),
        primary_language=payload.primary_language.strip(),
        category=payload.category.strip(),
        gender_eligibility=payload.gender_eligibility,
        visibility=payload.visibility,
        approval_required=approval_required,
        rules_text=payload.rules_text.strip() if payload.rules_text else None,
        image_url=payload.image_url.strip() if payload.image_url else None,
        status="active",
    )
    db.add(community)
    db.commit()
    db.refresh(community)
    return community


def list_discoverable_communities(
    db: Session,
    city: str | None = None,
    language: str | None = None,
    category: str | None = None,
    search: str | None = None,
    limit: int = 20,
    offset: int = 0,
) -> list[Community]:
    query = (
        db.query(Community)
        .options(joinedload(Community.owner).joinedload(User.profile))
        .filter(Community.status == "active")
    )

    if city:
        query = query.filter(Community.city.ilike(f"%{city.strip()}%"))
    if language:
        query = query.filter(
            Community.primary_language.ilike(f"%{language.strip()}%")
        )
    if category:
        query = query.filter(Community.category.ilike(f"%{category.strip()}%"))
    if search:
        pattern = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Community.name.ilike(pattern),
                Community.description.ilike(pattern),
            )
        )

    return (
        query.order_by(Community.last_activity_at.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )


def get_community_by_id(db: Session, community_id: uuid.UUID) -> Community:
    community = (
        db.query(Community)
        .options(joinedload(Community.owner).joinedload(User.profile))
        .filter(Community.id == community_id)
        .first()
    )
    if not community or community.status == "archived":
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Community not found.",
        )
    return community


def update_community(
    db: Session,
    community: Community,
    user: User,
    payload: CommunityUpdateRequest,
) -> Community:
    if community.owner_id != user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the community owner can modify community settings.",
        )

    if payload.gender_eligibility is not None:
        if not is_gender_eligible(user.profile.gender, payload.gender_eligibility):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Cannot set gender eligibility that excludes the community owner.",
            )
        community.gender_eligibility = payload.gender_eligibility

    if payload.name is not None:
        community.name = payload.name.strip()
    if payload.description is not None:
        community.description = payload.description.strip()
    if payload.city is not None:
        community.city = payload.city.strip()
    if payload.primary_language is not None:
        community.primary_language = payload.primary_language.strip()
    if payload.category is not None:
        community.category = payload.category.strip()
    if payload.visibility is not None:
        community.visibility = payload.visibility
        if payload.visibility == "private":
            community.approval_required = True
    if payload.approval_required is not None and community.visibility != "private":
        community.approval_required = payload.approval_required
    if payload.rules_text is not None:
        community.rules_text = payload.rules_text.strip()
    if payload.image_url is not None:
        community.image_url = payload.image_url.strip()

    db.commit()
    db.refresh(community)
    return community


def join_community(
    db: Session,
    community: Community,
    user: User,
    join_note: str | None = None,
) -> CommunityMember:
    if community.status != "active":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This community is currently not accepting new members.",
        )

    if community.owner_id == user.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You are the owner of this community; it does not use a membership slot.",
        )

    if _is_user_banned(db, community.id, user.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are banned from joining this community.",
        )

    if not is_gender_eligible(user.profile.gender, community.gender_eligibility):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"This community is restricted to '{community.gender_eligibility}' members.",
        )

    # Row-level lock on UserEntitlement to enforce the 6-community join limit transactionally
    entitlement = (
        db.query(UserEntitlement)
        .filter(UserEntitlement.user_id == user.id)
        .with_for_update()
        .first()
    )
    current_joined = _get_active_joined_count(db, user.id)
    if current_joined >= entitlement.max_joined_communities:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=(
                f"Community joining limit reached ({current_joined}/"
                f"{entitlement.max_joined_communities}). Leave a community or upgrade your plan."
            ),
        )

    existing = (
        db.query(CommunityMember)
        .filter(
            CommunityMember.community_id == community.id,
            CommunityMember.user_id == user.id,
        )
        .first()
    )

    if existing:
        if existing.status == "active":
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="You are already an active member of this community.",
            )
        if existing.status == "pending":
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="You already have a pending join request for this community.",
            )

    requires_approval = (
        community.visibility == "private" or community.approval_required
    )
    target_status = "pending" if requires_approval else "active"
    now = utc_now()

    if existing:
        # Re-joining after previously leaving or being rejected
        existing.status = target_status
        existing.role = "member"
        existing.join_note = join_note.strip() if join_note else None
        existing.reviewed_by = None
        existing.joined_at = now if target_status == "active" else None
        member_row = existing
    else:
        member_row = CommunityMember(
            community_id=community.id,
            user_id=user.id,
            role="member",
            status=target_status,
            join_note=join_note.strip() if join_note else None,
            joined_at=now if target_status == "active" else None,
        )
        db.add(member_row)

    if target_status == "active":
        community.last_activity_at = now

    db.commit()
    db.refresh(member_row)
    return member_row


def leave_community(db: Session, community: Community, user: User) -> None:
    if community.owner_id == user.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Community owners cannot leave their own community. Transfer ownership or archive it instead.",
        )

    membership = (
        db.query(CommunityMember)
        .filter(
            CommunityMember.community_id == community.id,
            CommunityMember.user_id == user.id,
            CommunityMember.status.in_(["active", "pending"]),
        )
        .first()
    )
    if not membership:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No active membership or pending request found for this community.",
        )

    membership.status = "left"
    membership.role = "member"
    db.commit()


def _can_moderate_community(
    db: Session, community: Community, user: User
) -> bool:
    if community.owner_id == user.id:
        return True
    mod = (
        db.query(CommunityMember)
        .filter(
            CommunityMember.community_id == community.id,
            CommunityMember.user_id == user.id,
            CommunityMember.status == "active",
            CommunityMember.role == "moderator",
        )
        .first()
    )
    return mod is not None


def list_community_members(
    db: Session,
    community: Community,
    current_user: User,
    status_filter: str = "active",
) -> list[CommunityMemberOut]:
    is_mod = _can_moderate_community(db, community, current_user)

    if status_filter != "active" and not is_mod:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only community owners and moderators can view pending or historical requests.",
        )

    if community.visibility == "private" and not is_mod:
        is_active_member = (
            db.query(CommunityMember.id)
            .filter(
                CommunityMember.community_id == community.id,
                CommunityMember.user_id == current_user.id,
                CommunityMember.status == "active",
            )
            .first()
        )
        if not is_active_member:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only members of a private community can view its member directory.",
            )

    rows = (
        db.query(CommunityMember)
        .options(joinedload(CommunityMember.user).joinedload(User.profile))
        .filter(
            CommunityMember.community_id == community.id,
            CommunityMember.status == status_filter,
        )
        .order_by(CommunityMember.created_at.asc())
        .all()
    )

    return [
        CommunityMemberOut(
            id=row.id,
            user_id=row.user_id,
            full_name=row.user.profile.full_name,
            city=row.user.profile.city,
            preferred_language=row.user.profile.preferred_language,
            role=row.role,
            status=row.status,
            join_note=row.join_note if is_mod else None,
            joined_at=row.joined_at,
            created_at=row.created_at,
        )
        for row in rows
    ]


def decide_join_request(
    db: Session,
    community: Community,
    reviewer: User,
    member_record_id: uuid.UUID,
    decision: str,
) -> CommunityMember:
    if not _can_moderate_community(db, community, reviewer):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the community owner or moderators can review join requests.",
        )

    member_row = (
        db.query(CommunityMember)
        .options(joinedload(CommunityMember.user).joinedload(User.profile))
        .filter(
            CommunityMember.id == member_record_id,
            CommunityMember.community_id == community.id,
            CommunityMember.status == "pending",
        )
        .first()
    )
    if not member_row:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Pending join request not found.",
        )

    now = utc_now()
    if decision == "reject":
        member_row.status = "rejected"
        member_row.reviewed_by = reviewer.id
        db.commit()
        db.refresh(member_row)
        return member_row

    # Approving: lock the applicant's entitlement row and re-verify eligibility & capacity
    applicant = member_row.user
    if _is_user_banned(db, community.id, applicant.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Cannot approve a banned user.",
        )

    if not is_gender_eligible(applicant.profile.gender, community.gender_eligibility):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Applicant is no longer eligible for this community's gender setting.",
        )

    entitlement = (
        db.query(UserEntitlement)
        .filter(UserEntitlement.user_id == applicant.id)
        .with_for_update()
        .first()
    )
    applicant_joined = _get_active_joined_count(db, applicant.id)
    if applicant_joined >= entitlement.max_joined_communities:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Applicant has already reached their maximum joined communities limit.",
        )

    member_row.status = "active"
    member_row.reviewed_by = reviewer.id
    member_row.joined_at = now
    community.last_activity_at = now
    db.commit()
    db.refresh(member_row)
    return member_row


def transfer_community_ownership(
    db: Session,
    community: Community,
    current_owner: User,
    new_owner_user_id: uuid.UUID,
) -> Community:
    if community.owner_id != current_owner.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the current community owner can transfer ownership.",
        )

    if new_owner_user_id == current_owner.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You already own this community.",
        )

    # New owner must be an active member of the community
    target_membership = (
        db.query(CommunityMember)
        .options(joinedload(CommunityMember.user).joinedload(User.profile))
        .filter(
            CommunityMember.community_id == community.id,
            CommunityMember.user_id == new_owner_user_id,
            CommunityMember.status == "active",
        )
        .first()
    )
    if not target_membership:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="New owner must be an active member of this community.",
        )

    new_owner = target_membership.user
    if not is_gender_eligible(new_owner.profile.gender, community.gender_eligibility):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Recipient does not meet this community's gender eligibility.",
        )

    # Lock new owner's entitlement row to enforce the 4-community creation limit
    new_owner_entitlement = (
        db.query(UserEntitlement)
        .filter(UserEntitlement.user_id == new_owner.id)
        .with_for_update()
        .first()
    )

    if not new_owner_entitlement or not new_owner_entitlement.can_create_communities:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Recipient does not currently have community creation privileges.",
        )


    new_owner_created = _get_active_created_count(db, new_owner.id)
    if new_owner_created >= new_owner_entitlement.max_created_communities:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Recipient has reached their maximum community creation limit.",
        )

    # Remove new owner's regular membership row (ownership does not consume a join slot)
    db.delete(target_membership)
    community.owner_id = new_owner.id
    community.last_activity_at = utc_now()

    db.commit()
    db.refresh(community)
    return community


def archive_community(
    db: Session, community: Community, current_owner: User
) -> None:
    if community.owner_id != current_owner.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the community owner can archive this community.",
        )
    community.status = "archived"
    db.commit()
    