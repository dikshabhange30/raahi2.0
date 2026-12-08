import uuid
from datetime import datetime, timezone
from fastapi import HTTPException, status
from sqlalchemy import func, or_
from sqlalchemy.orm import Session, joinedload

from app.models.user import (
    User,
    UserProfile,
    UserEntitlement,
    UserSession,
    GenderCorrectionRequest,
)
from app.models.rbac import PlatformRole, UserPlatformRole
from app.models.community import Community, CommunityMember
from app.models.discussion import Post, Comment
from app.models.communication import Message
from app.models.safety import Report, ModerationAction, Appeal, AuditLog
from app.schemas.safety import (
    ReportCreateRequest,
    ReportOut,
    CommunityReportResolveRequest,
    PlatformReportResolveRequest,
    PlatformModerationRequest,
    ModerationActionOut,
    AppealCreateRequest,
    AppealReviewRequest,
    AppealOut,
    PlatformUserOut,
    PlatformCommunityOut,
    GenderCorrectionAdminOut,
    AuditLogOut,
    PlatformOverviewOut,
)
from app.services.discussion_service import get_user_community_role
from app.services.communication_service import create_notification


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def write_audit_log(
    db: Session,
    actor: User,
    action: str,
    resource_type: str,
    resource_id: str,
    details: dict | None = None,
    ip_address: str | None = None,
) -> None:
    role_codes = [upr.role.code for upr in actor.platform_roles if upr.role]
    actor_role = ",".join(role_codes) if role_codes else "user"
    db.add(
        AuditLog(
            actor_id=actor.id,
            actor_role=actor_role,
            action=action,
            resource_type=resource_type,
            resource_id=str(resource_id),
            details=details,
            ip_address=ip_address,
        )
    )


def serialize_report(report: Report) -> ReportOut:
    return ReportOut(
        id=report.id,
        reporter_id=report.reporter_id,
        reporter_name=(
            report.reporter.profile.full_name
            if report.reporter and report.reporter.profile
            else "Member"
        ),
        target_type=report.target_type,
        target_id=report.target_id,
        target_user_id=report.target_user_id,
        target_user_name=(
            report.target_user.profile.full_name
            if report.target_user and report.target_user.profile
            else None
        ),
        community_id=report.community_id,
        community_name=report.community.name if report.community else None,
        routing_tier=report.routing_tier,
        category=report.category,
        description=report.description,
        status=report.status,
        assigned_staff_id=report.assigned_staff_id,
        resolution_notes=report.resolution_notes,
        created_at=report.created_at,
        resolved_at=report.resolved_at,
    )


def submit_report(
    db: Session, reporter: User, payload: ReportCreateRequest
) -> Report:
    target_user_id: uuid.UUID | None = None
    community_id: uuid.UUID | None = payload.community_id
    routing_tier = "platform_safety"

    # Resolve target entity & enforce smart routing so accused owners cannot intercept reports
    if payload.target_type in ("user", "community_owner", "moderator"):
        target_user = (
            db.query(User).filter(User.id == payload.target_id).first()
        )
        if not target_user:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Reported user not found.",
            )
        if target_user.id == reporter.id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="You cannot report yourself.",
            )
        target_user_id = target_user.id
        routing_tier = "platform_safety"

    elif payload.target_type == "community":
        comm = (
            db.query(Community)
            .filter(Community.id == payload.target_id)
            .first()
        )
        if not comm:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Reported community not found.",
            )
        community_id = comm.id
        target_user_id = comm.owner_id
        routing_tier = "platform_safety"

    elif payload.target_type == "post":
        post = (
            db.query(Post)
            .options(joinedload(Post.community))
            .filter(Post.id == payload.target_id)
            .first()
        )
        if not post:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Reported post not found.",
            )
        community_id = post.community_id
        target_user_id = post.author_id
        # If the post belongs to the community owner, bypass community mods -> Platform Safety
        if post.community and post.author_id == post.community.owner_id:
            routing_tier = "platform_safety"
        else:
            routing_tier = "community_mod"

    elif payload.target_type == "comment":
        comment = (
            db.query(Comment)
            .options(joinedload(Comment.post).joinedload(Post.community))
            .filter(Comment.id == payload.target_id)
            .first()
        )
        if not comment:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Reported comment not found.",
            )
        community = comment.post.community if comment.post else None
        community_id = community.id if community else None
        target_user_id = comment.author_id
        if community and comment.author_id == community.owner_id:
            routing_tier = "platform_safety"
        else:
            routing_tier = "community_mod"

    elif payload.target_type == "message":
        msg = (
            db.query(Message)
            .options(joinedload(Message.conversation))
            .filter(Message.id == payload.target_id)
            .first()
        )
        if not msg:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Reported message not found.",
            )
        target_user_id = msg.sender_id
        if msg.conversation and msg.conversation.community_id:
            community_id = msg.conversation.community_id
        routing_tier = "platform_safety"

    report = Report(
        reporter_id=reporter.id,
        target_type=payload.target_type,
        target_id=payload.target_id,
        target_user_id=target_user_id,
        community_id=community_id,
        routing_tier=routing_tier,
        category=payload.category,
        description=payload.description.strip(),
        status="pending",
    )
    db.add(report)
    db.commit()
    db.refresh(report)

    return (
        db.query(Report)
        .options(
            joinedload(Report.reporter).joinedload(User.profile),
            joinedload(Report.target_user).joinedload(User.profile),
            joinedload(Report.community),
        )
        .filter(Report.id == report.id)
        .first()
    )


def list_my_submitted_reports(db: Session, user: User) -> list[ReportOut]:
    rows = (
        db.query(Report)
        .options(
            joinedload(Report.reporter).joinedload(User.profile),
            joinedload(Report.target_user).joinedload(User.profile),
            joinedload(Report.community),
        )
        .filter(Report.reporter_id == user.id)
        .order_by(Report.created_at.desc())
        .all()
    )
    return [serialize_report(r) for r in rows]


# ---------------- COMMUNITY-LEVEL MODERATION QUEUE ---------------- #


def list_community_reports(
    db: Session, community: Community, actor: User
) -> list[ReportOut]:
    role = get_user_community_role(db, community, actor.id)
    if role not in ("owner", "moderator"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only community owners and moderators can view community reports.",
        )

    # Strictly return ONLY community_mod reports that do NOT target the community owner
    rows = (
        db.query(Report)
        .options(
            joinedload(Report.reporter).joinedload(User.profile),
            joinedload(Report.target_user).joinedload(User.profile),
            joinedload(Report.community),
        )
        .filter(
            Report.community_id == community.id,
            Report.routing_tier == "community_mod",
            or_(
                Report.target_user_id.is_(None),
                Report.target_user_id != community.owner_id,
            ),
        )
        .order_by(Report.created_at.desc())
        .all()
    )
    return [serialize_report(r) for r in rows]


def resolve_community_report(
    db: Session,
    community: Community,
    actor: User,
    report_id: uuid.UUID,
    payload: CommunityReportResolveRequest,
) -> ReportOut:
    role = get_user_community_role(db, community, actor.id)
    if role not in ("owner", "moderator"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only community owners and moderators can review community reports.",
        )

    report = (
        db.query(Report)
        .options(
            joinedload(Report.reporter).joinedload(User.profile),
            joinedload(Report.target_user).joinedload(User.profile),
            joinedload(Report.community),
        )
        .filter(
            Report.id == report_id,
            Report.community_id == community.id,
            Report.routing_tier == "community_mod",
        )
        .first()
    )
    if not report:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Community report not found or routed to Platform Safety.",
        )

    if report.target_user_id == community.owner_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Reports involving the community owner are handled exclusively by Platform Safety.",
        )

    now = utc_now()
    report.resolution_notes = payload.notes.strip()

    if payload.decision == "escalate":
        report.routing_tier = "platform_safety"
        report.status = "escalated"
    elif payload.decision == "dismiss":
        report.status = "dismissed"
        report.resolved_at = now
    elif payload.decision == "remove_content":
        if report.target_type == "post":
            post = db.query(Post).filter(Post.id == report.target_id).first()
            if post and post.status == "active":
                post.status = "removed"
                post.removed_by = actor.id
                post.removal_reason = payload.notes.strip()
        elif report.target_type == "comment":
            comment = (
                db.query(Comment).filter(Comment.id == report.target_id).first()
            )
            if comment and comment.status == "active":
                comment.status = "removed"
                comment.removed_by = actor.id

        report.status = "action_taken"
        report.resolved_at = now

    db.commit()
    db.refresh(report)
    return serialize_report(report)


# ---------------- PLATFORM OWNER & STAFF CONTROL CENTER ---------------- #


def get_platform_overview(db: Session) -> PlatformOverviewOut:
    total_users = db.query(func.count(User.id)).scalar() or 0
    active_users = (
        db.query(func.count(User.id))
        .filter(User.status == "active")
        .scalar()
        or 0
    )
    suspended_users = (
        db.query(func.count(User.id))
        .filter(User.status == "suspended")
        .scalar()
        or 0
    )

    total_communities = db.query(func.count(Community.id)).scalar() or 0
    active_communities = (
        db.query(func.count(Community.id))
        .filter(Community.status == "active")
        .scalar()
        or 0
    )
    restricted_comms = (
        db.query(func.count(Community.id))
        .filter(Community.status.in_(["restricted", "suspended"]))
        .scalar()
        or 0
    )

    pending_reports = (
        db.query(func.count(Report.id))
        .filter(
            Report.routing_tier == "platform_safety",
            Report.status.in_(["pending", "under_review", "escalated"]),
        )
        .scalar()
        or 0
    )
    pending_appeals = (
        db.query(func.count(Appeal.id))
        .filter(Appeal.status == "pending")
        .scalar()
        or 0
    )
    pending_gender = (
        db.query(func.count(GenderCorrectionRequest.id))
        .filter(GenderCorrectionRequest.status == "pending")
        .scalar()
        or 0
    )

    return PlatformOverviewOut(
        total_users=total_users,
        active_users=active_users,
        suspended_users=suspended_users,
        total_communities=total_communities,
        active_communities=active_communities,
        restricted_or_suspended_communities=restricted_comms,
        pending_platform_reports=pending_reports,
        pending_appeals=pending_appeals,
        pending_gender_corrections=pending_gender,
    )


def list_platform_users(
    db: Session,
    search: str | None = None,
    status_filter: str | None = None,
    limit: int = 50,
) -> list[PlatformUserOut]:
    query = db.query(User).options(
        joinedload(User.profile),
        joinedload(User.entitlement),
        joinedload(User.platform_roles).joinedload(UserPlatformRole.role),
    )

    if status_filter:
        query = query.filter(User.status == status_filter)
    if search:
        pattern = f"%{search.strip()}%"
        query = query.join(UserProfile).filter(
            or_(
                User.email.ilike(pattern),
                UserProfile.full_name.ilike(pattern),
                UserProfile.city.ilike(pattern),
            )
        )

    users = query.order_by(User.created_at.desc()).limit(limit).all()
    results: list[PlatformUserOut] = []
    for u in users:
        owned_count = (
            db.query(func.count(Community.id))
            .filter(
                Community.owner_id == u.id,
                Community.status != "archived",
            )
            .scalar()
            or 0
        )
        results.append(
            PlatformUserOut(
                id=u.id,
                email=u.email,
                full_name=u.profile.full_name if u.profile else "Unknown",
                city=u.profile.city if u.profile else "",
                preferred_language=(
                    u.profile.preferred_language if u.profile else ""
                ),
                gender=u.profile.gender if u.profile else "",
                status=u.status,
                is_email_verified=u.is_email_verified,
                can_create_communities=(
                    u.entitlement.can_create_communities if u.entitlement else True
                ),
                max_created_communities=(
                    u.entitlement.max_created_communities if u.entitlement else 4
                ),
                max_joined_communities=(
                    u.entitlement.max_joined_communities if u.entitlement else 6
                ),
                owned_communities_count=owned_count,
                platform_roles=[
                    upr.role.code for upr in u.platform_roles if upr.role
                ],
                created_at=u.created_at,
            )
        )
    return results


def execute_platform_user_action(
    db: Session,
    actor: User,
    target_user_id: uuid.UUID,
    payload: PlatformModerationRequest,
    ip_address: str | None = None,
) -> ModerationAction:
    target = (
        db.query(User)
        .options(
            joinedload(User.profile),
            joinedload(User.entitlement),
            joinedload(User.platform_roles).joinedload(UserPlatformRole.role),
        )
        .filter(User.id == target_user_id)
        .first()
    )
    if not target:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Target user not found.",
        )

    # Protect Platform Owners from being suspended by lower-level staff
    target_roles = {upr.role.code for upr in target.platform_roles if upr.role}
    if "platform_owner" in target_roles and target.id != actor.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Cannot execute moderation actions against a Platform Owner.",
        )

    now = utc_now()
    action = payload.action_type

    if action == "suspend_user":
        target.status = "suspended"
        # Immediately revoke all active sessions
        db.query(UserSession).filter(
            UserSession.user_id == target.id,
            UserSession.revoked_at.is_(None),
        ).update({"revoked_at": now})

    elif action == "unsuspend_user":
        target.status = "active"

    elif action == "revoke_creator":
        if target.entitlement:
            target.entitlement.can_create_communities = False

    elif action == "restore_creator":
        if target.entitlement:
            target.entitlement.can_create_communities = True

    elif action in ("warn_user", "warn_creator"):
        pass  # Formal warning recorded & user notified

    else:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Action '{action}' is not valid for a user target.",
        )

    mod_action = ModerationAction(
        report_id=payload.report_id,
        actor_id=actor.id,
        target_type="user",
        target_id=target.id,
        target_user_id=target.id,
        action_type=action,
        reason=payload.reason.strip(),
    )
    db.add(mod_action)
    db.flush()

    create_notification(
        db,
        user_id=target.id,
        notification_type="platform_moderation_notice",
        title=f"Platform Safety Notice: {action.replace('_', ' ').title()}",
        body=payload.reason.strip()[:200],
        link_url="/app/settings",
    )

    write_audit_log(
        db,
        actor=actor,
        action=f"platform.{action}",
        resource_type="user",
        resource_id=str(target.id),
        details={"reason": payload.reason.strip(), "target_email": target.email},
        ip_address=ip_address,
    )

    db.commit()
    db.refresh(mod_action)
    return mod_action


def list_platform_communities(
    db: Session,
    search: str | None = None,
    status_filter: str | None = None,
    limit: int = 50,
) -> list[PlatformCommunityOut]:
    query = db.query(Community).options(
        joinedload(Community.owner).joinedload(User.profile)
    )
    if status_filter:
        query = query.filter(Community.status == status_filter)
    if search:
        pattern = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Community.name.ilike(pattern),
                Community.city.ilike(pattern),
                Community.category.ilike(pattern),
            )
        )

    comms = query.order_by(Community.created_at.desc()).limit(limit).all()
    results: list[PlatformCommunityOut] = []
    for c in comms:
        member_count = (
            db.query(func.count(CommunityMember.id))
            .filter(
                CommunityMember.community_id == c.id,
                CommunityMember.status == "active",
            )
            .scalar()
            or 0
        ) + 1
        results.append(
            PlatformCommunityOut(
                id=c.id,
                name=c.name,
                city=c.city,
                primary_language=c.primary_language,
                category=c.category,
                visibility=c.visibility,
                gender_eligibility=c.gender_eligibility,
                status=c.status,
                owner_id=c.owner_id,
                owner_name=(
                    c.owner.profile.full_name
                    if c.owner and c.owner.profile
                    else "Unknown"
                ),
                owner_email=c.owner.email if c.owner else "",
                member_count=member_count,
                created_at=c.created_at,
            )
        )
    return results


def execute_platform_community_action(
    db: Session,
    actor: User,
    community_id: uuid.UUID,
    payload: PlatformModerationRequest,
    ip_address: str | None = None,
) -> ModerationAction:
    comm = (
        db.query(Community)
        .options(joinedload(Community.owner).joinedload(User.profile))
        .filter(Community.id == community_id)
        .first()
    )
    if not comm:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Community not found.",
        )

    action = payload.action_type
    if action == "restrict_community":
        comm.status = "restricted"
    elif action == "suspend_community":
        comm.status = "suspended"
    elif action == "remove_community":
        comm.status = "archived"
    elif action == "restore_community":
        comm.status = "active"
    else:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Action '{action}' is not valid for a community target.",
        )

    mod_action = ModerationAction(
        report_id=payload.report_id,
        actor_id=actor.id,
        target_type="community",
        target_id=comm.id,
        target_user_id=comm.owner_id,
        action_type=action,
        reason=payload.reason.strip(),
    )
    db.add(mod_action)
    db.flush()

    create_notification(
        db,
        user_id=comm.owner_id,
        notification_type="community_moderation_notice",
        title=f"Community Status Updated: {comm.name}",
        body=f"Action: {action.replace('_', ' ')} — {payload.reason.strip()[:160]}",
        link_url="/creator",
    )

    write_audit_log(
        db,
        actor=actor,
        action=f"platform.{action}",
        resource_type="community",
        resource_id=str(comm.id),
        details={"community_name": comm.name, "reason": payload.reason.strip()},
        ip_address=ip_address,
    )

    db.commit()
    db.refresh(mod_action)
    return mod_action


def list_platform_reports(
    db: Session, status_filter: str | None = None, limit: int = 50
) -> list[ReportOut]:
    query = (
        db.query(Report)
        .options(
            joinedload(Report.reporter).joinedload(User.profile),
            joinedload(Report.target_user).joinedload(User.profile),
            joinedload(Report.community),
        )
        .filter(Report.routing_tier == "platform_safety")
    )
    if status_filter:
        query = query.filter(Report.status == status_filter)

    rows = query.order_by(Report.created_at.desc()).limit(limit).all()
    return [serialize_report(r) for r in rows]


def resolve_platform_report(
    db: Session,
    actor: User,
    report_id: uuid.UUID,
    payload: PlatformReportResolveRequest,
    ip_address: str | None = None,
) -> ReportOut:
    report = (
        db.query(Report)
        .options(
            joinedload(Report.reporter).joinedload(User.profile),
            joinedload(Report.target_user).joinedload(User.profile),
            joinedload(Report.community),
        )
        .filter(
            Report.id == report_id,
            Report.routing_tier == "platform_safety",
        )
        .first()
    )
    if not report:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Platform safety report not found.",
        )

    now = utc_now()
    report.status = payload.status
    report.assigned_staff_id = actor.id
    report.resolution_notes = payload.resolution_notes.strip()

    if payload.status in ("action_taken", "dismissed", "closed"):
        report.resolved_at = now

    # Optionally trigger a formal ModerationAction linked to this report
    if payload.moderation_action:
        mod_req = PlatformModerationRequest(
            action_type=payload.moderation_action,
            reason=payload.resolution_notes.strip(),
            report_id=report.id,
        )
        if payload.moderation_action in (
            "restrict_community",
            "suspend_community",
            "remove_community",
            "restore_community",
        ) and report.community_id:
            execute_platform_community_action(
                db, actor, report.community_id, mod_req, ip_address=ip_address
            )
        elif payload.moderation_action in (
            "warn_user",
            "suspend_user",
            "unsuspend_user",
            "warn_creator",
            "revoke_creator",
            "restore_creator",
        ) and report.target_user_id:
            execute_platform_user_action(
                db, actor, report.target_user_id, mod_req, ip_address=ip_address
            )

    write_audit_log(
        db,
        actor=actor,
        action="platform.resolve_report",
        resource_type="report",
        resource_id=str(report.id),
        details={
            "status": payload.status,
            "moderation_action": payload.moderation_action,
            "notes": payload.resolution_notes.strip(),
        },
        ip_address=ip_address,
    )

    db.commit()
    db.refresh(report)
    return serialize_report(report)


# ---------------- APPEALS WORKFLOW ---------------- #


def _serialize_appeal(appeal: Appeal) -> AppealOut:
    return AppealOut(
        id=appeal.id,
        moderation_action_id=appeal.moderation_action_id,
        action_type=(
            appeal.moderation_action.action_type
            if appeal.moderation_action
            else "moderation_action"
        ),
        action_reason=(
            appeal.moderation_action.reason
            if appeal.moderation_action
            else ""
        ),
        appellant_id=appeal.appellant_id,
        appellant_name=(
            appeal.appellant.profile.full_name
            if appeal.appellant and appeal.appellant.profile
            else "Member"
        ),
        reason=appeal.reason,
        status=appeal.status,
        decision_notes=appeal.decision_notes,
        created_at=appeal.created_at,
        reviewed_at=appeal.reviewed_at,
    )


def submit_appeal(
    db: Session, appellant: User, payload: AppealCreateRequest
) -> AppealOut:
    mod_action = (
        db.query(ModerationAction)
        .filter(ModerationAction.id == payload.moderation_action_id)
        .first()
    )
    if not mod_action:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Moderation action not found.",
        )

    if mod_action.target_user_id != appellant.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only appeal moderation actions issued against your account or community.",
        )

    existing = (
        db.query(Appeal)
        .filter(
            Appeal.moderation_action_id == mod_action.id,
            Appeal.appellant_id == appellant.id,
        )
        .first()
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An appeal has already been submitted for this moderation action.",
        )

    appeal = Appeal(
        moderation_action_id=mod_action.id,
        appellant_id=appellant.id,
        reason=payload.reason.strip(),
        status="pending",
    )
    db.add(appeal)
    if mod_action.report_id:
        report = (
            db.query(Report)
            .filter(Report.id == mod_action.report_id)
            .first()
        )
        if report:
            report.status = "appealed"

    db.commit()
    full_appeal = (
        db.query(Appeal)
        .options(
            joinedload(Appeal.moderation_action),
            joinedload(Appeal.appellant).joinedload(User.profile),
        )
        .filter(Appeal.id == appeal.id)
        .first()
    )
    return _serialize_appeal(full_appeal)


def list_my_moderation_actions(
    db: Session, user: User
) -> list[ModerationActionOut]:
    rows = (
        db.query(ModerationAction)
        .options(
            joinedload(ModerationAction.actor).joinedload(User.profile),
            joinedload(ModerationAction.target_user).joinedload(User.profile),
        )
        .filter(ModerationAction.target_user_id == user.id)
        .order_by(ModerationAction.created_at.desc())
        .all()
    )
    return [
        ModerationActionOut(
            id=r.id,
            report_id=r.report_id,
            actor_name="Raahi Safety Team",
            target_type=r.target_type,
            target_id=r.target_id,
            target_user_id=r.target_user_id,
            target_user_name=(
                r.target_user.profile.full_name
                if r.target_user and r.target_user.profile
                else None
            ),
            action_type=r.action_type,
            reason=r.reason,
            created_at=r.created_at,
        )
        for r in rows
    ]


def list_my_appeals(db: Session, user: User) -> list[AppealOut]:
    rows = (
        db.query(Appeal)
        .options(
            joinedload(Appeal.moderation_action),
            joinedload(Appeal.appellant).joinedload(User.profile),
        )
        .filter(Appeal.appellant_id == user.id)
        .order_by(Appeal.created_at.desc())
        .all()
    )
    return [_serialize_appeal(a) for a in rows]


def list_platform_appeals(
    db: Session, status_filter: str | None = None
) -> list[AppealOut]:
    query = db.query(Appeal).options(
        joinedload(Appeal.moderation_action),
        joinedload(Appeal.appellant).joinedload(User.profile),
    )
    if status_filter:
        query = query.filter(Appeal.status == status_filter)
    rows = query.order_by(Appeal.created_at.desc()).all()
    return [_serialize_appeal(a) for a in rows]


def review_appeal(
    db: Session,
    actor: User,
    appeal_id: uuid.UUID,
    payload: AppealReviewRequest,
    ip_address: str | None = None,
) -> AppealOut:
    appeal = (
        db.query(Appeal)
        .options(
            joinedload(Appeal.moderation_action),
            joinedload(Appeal.appellant).joinedload(User.profile),
        )
        .filter(Appeal.id == appeal_id)
        .first()
    )
    if not appeal:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Appeal not found.",
        )
    if appeal.status != "pending":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This appeal has already been reviewed.",
        )

    now = utc_now()
    appeal.status = payload.decision
    appeal.reviewed_by = actor.id
    appeal.decision_notes = payload.decision_notes.strip()
    appeal.reviewed_at = now

    # If appeal is approved, automatically reverse the restriction
    mod = appeal.moderation_action
    if payload.decision == "approved" and mod:
        if mod.action_type == "revoke_creator":
            ent = (
                db.query(UserEntitlement)
                .filter(UserEntitlement.user_id == appeal.appellant_id)
                .first()
            )
            if ent:
                ent.can_create_communities = True
        elif mod.action_type == "suspend_user":
            u = db.query(User).filter(User.id == appeal.appellant_id).first()
            if u:
                u.status = "active"
        elif mod.action_type in ("restrict_community", "suspend_community"):
            c = db.query(Community).filter(Community.id == mod.target_id).first()
            if c:
                c.status = "active"

    create_notification(
        db,
        user_id=appeal.appellant_id,
        notification_type="appeal_decision",
        title=f"Appeal {payload.decision.title()}",
        body=payload.decision_notes.strip()[:180],
        link_url="/app/settings",
    )

    write_audit_log(
        db,
        actor=actor,
        action="platform.review_appeal",
        resource_type="appeal",
        resource_id=str(appeal.id),
        details={
            "decision": payload.decision,
            "notes": payload.decision_notes.strip(),
        },
        ip_address=ip_address,
    )

    db.commit()
    db.refresh(appeal)
    return _serialize_appeal(appeal)


# ---------------- GENDER CORRECTIONS & STAFF RBAC ---------------- #


def list_platform_gender_corrections(
    db: Session, status_filter: str = "pending"
) -> list[GenderCorrectionAdminOut]:
    rows = (
        db.query(GenderCorrectionRequest, User, UserProfile)
        .join(User, User.id == GenderCorrectionRequest.user_id)
        .join(UserProfile, UserProfile.user_id == User.id)
        .filter(GenderCorrectionRequest.status == status_filter)
        .order_by(GenderCorrectionRequest.created_at.asc())
        .all()
    )
    return [
        GenderCorrectionAdminOut(
            id=req.id,
            user_id=user.id,
            user_name=profile.full_name,
            user_email=user.email,
            current_gender=req.current_gender,
            requested_gender=req.requested_gender,
            reason=req.reason,
            status=req.status,
            review_notes=req.review_notes,
            created_at=req.created_at,
            reviewed_at=req.reviewed_at,
        )
        for req, user, profile in rows
    ]


def decide_gender_correction(
    db: Session,
    actor: User,
    request_id: uuid.UUID,
    decision: str,
    review_notes: str,
    ip_address: str | None = None,
) -> None:
    req = (
        db.query(GenderCorrectionRequest)
        .filter(
            GenderCorrectionRequest.id == request_id,
            GenderCorrectionRequest.status == "pending",
        )
        .first()
    )
    if not req:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Pending gender correction request not found.",
        )

    now = utc_now()
    req.status = decision
    req.reviewed_by = actor.id
    req.review_notes = review_notes.strip()
    req.reviewed_at = now

    if decision == "approved":
        profile = (
            db.query(UserProfile)
            .filter(UserProfile.user_id == req.user_id)
            .first()
        )
        if profile:
            profile.gender = req.requested_gender

    create_notification(
        db,
        user_id=req.user_id,
        notification_type="gender_correction_decision",
        title=f"Gender Correction Request {decision.title()}",
        body=review_notes.strip()[:180],
        link_url="/app/profile",
    )

    write_audit_log(
        db,
        actor=actor,
        action=f"platform.gender_correction_{decision}",
        resource_type="gender_correction_request",
        resource_id=str(req.id),
        details={
            "user_id": str(req.user_id),
            "requested_gender": req.requested_gender,
            "notes": review_notes.strip(),
        },
        ip_address=ip_address,
    )

    db.commit()


def assign_platform_staff_role(
    db: Session,
    actor: User,
    email: str,
    role_code: str,
    ip_address: str | None = None,
) -> None:
    target_user = (
        db.query(User).filter(User.email == email.lower().strip()).first()
    )
    if not target_user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No user registered with email '{email}'.",
        )

    role = (
        db.query(PlatformRole).filter(PlatformRole.code == role_code).first()
    )
    if not role:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Platform role '{role_code}' does not exist.",
        )

    exists = (
        db.query(UserPlatformRole)
        .filter(
            UserPlatformRole.user_id == target_user.id,
            UserPlatformRole.role_id == role.id,
        )
        .first()
    )
    if exists:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="User already holds this platform role.",
        )

    db.add(
        UserPlatformRole(
            user_id=target_user.id,
            role_id=role.id,
            assigned_by=actor.id,
        )
    )

    write_audit_log(
        db,
        actor=actor,
        action="platform.assign_staff_role",
        resource_type="user",
        resource_id=str(target_user.id),
        details={"target_email": target_user.email, "role_code": role_code},
        ip_address=ip_address,
    )
    db.commit()


def revoke_platform_staff_role(
    db: Session,
    actor: User,
    target_user_id: uuid.UUID,
    role_code: str,
    ip_address: str | None = None,
) -> None:
    role = (
        db.query(PlatformRole).filter(PlatformRole.code == role_code).first()
    )
    if not role:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Platform role not found.",
        )

    assignment = (
        db.query(UserPlatformRole)
        .filter(
            UserPlatformRole.user_id == target_user_id,
            UserPlatformRole.role_id == role.id,
        )
        .first()
    )
    if not assignment:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Staff role assignment not found.",
        )

    # Prevent locking out the entire platform by removing the last Platform Owner
    if role_code == "platform_owner":
        owner_count = (
            db.query(func.count(UserPlatformRole.user_id))
            .filter(UserPlatformRole.role_id == role.id)
            .scalar()
            or 0
        )
        if owner_count <= 1:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot remove the last remaining Platform Owner.",
            )

    db.delete(assignment)
    write_audit_log(
        db,
        actor=actor,
        action="platform.revoke_staff_role",
        resource_type="user",
        resource_id=str(target_user_id),
        details={"role_code": role_code},
        ip_address=ip_address,
    )
    db.commit()


def list_audit_logs(db: Session, limit: int = 100) -> list[AuditLogOut]:
    rows = (
        db.query(AuditLog)
        .options(joinedload(AuditLog.actor).joinedload(User.profile))
        .order_by(AuditLog.created_at.desc())
        .limit(limit)
        .all()
    )
    return [
        AuditLogOut(
            id=log.id,
            actor_id=log.actor_id,
            actor_name=(
                log.actor.profile.full_name
                if log.actor and log.actor.profile
                else "System"
            ),
            actor_role=log.actor_role,
            action=log.action,
            resource_type=log.resource_type,
            resource_id=log.resource_id,
            details=log.details,
            ip_address=log.ip_address,
            created_at=log.created_at,
        )
        for log in rows
    ]