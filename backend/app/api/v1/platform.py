import uuid
from fastapi import APIRouter, Depends, Query, Request, status
from sqlalchemy.orm import Session, joinedload

from app.api.deps import require_platform_permission
from app.db.session import get_db
from app.models.user import User
from app.models.rbac import PlatformRole, UserPlatformRole
from app.schemas.safety import (
    PlatformOverviewOut,
    PlatformUserOut,
    PlatformCommunityOut,
    PlatformModerationRequest,
    ModerationActionOut,
    ReportOut,
    PlatformReportResolveRequest,
    AppealOut,
    AppealReviewRequest,
    PlatformRoleOut,
    StaffAssignRequest,
    GenderCorrectionAdminOut,
    GenderCorrectionDecisionRequest,
    AuditLogOut,
)
from app.services import safety_service

router = APIRouter(prefix="/platform", tags=["Platform Owner & Staff Control"])


@router.get("/overview", response_model=PlatformOverviewOut)
def platform_overview(
    _: User = Depends(require_platform_permission("users.view")),
    db: Session = Depends(get_db),
):
    return safety_service.get_platform_overview(db)


@router.get("/users", response_model=list[PlatformUserOut])
def platform_list_users(
    search: str | None = Query(default=None),
    status_filter: str | None = Query(default=None),
    _: User = Depends(require_platform_permission("users.view")),
    db: Session = Depends(get_db),
):
    return safety_service.list_platform_users(
        db, search=search, status_filter=status_filter
    )


@router.post(
    "/users/{target_user_id}/moderate",
    response_model=ModerationActionOut,
)
def platform_moderate_user(
    target_user_id: uuid.UUID,
    payload: PlatformModerationRequest,
    request: Request,
    actor: User = Depends(require_platform_permission("users.suspend")),
    db: Session = Depends(get_db),
):
    ip_addr = request.client.host if request.client else None
    action = safety_service.execute_platform_user_action(
        db, actor, target_user_id, payload, ip_address=ip_addr
    )
    return ModerationActionOut(
        id=action.id,
        report_id=action.report_id,
        actor_name=actor.profile.full_name if actor.profile else "Staff",
        target_type=action.target_type,
        target_id=action.target_id,
        target_user_id=action.target_user_id,
        target_user_name=None,
        action_type=action.action_type,
        reason=action.reason,
        created_at=action.created_at,
    )


@router.get("/communities", response_model=list[PlatformCommunityOut])
def platform_list_communities(
    search: str | None = Query(default=None),
    status_filter: str | None = Query(default=None),
    _: User = Depends(require_platform_permission("communities.view")),
    db: Session = Depends(get_db),
):
    return safety_service.list_platform_communities(
        db, search=search, status_filter=status_filter
    )


@router.post(
    "/communities/{community_id}/moderate",
    response_model=ModerationActionOut,
)
def platform_moderate_community(
    community_id: uuid.UUID,
    payload: PlatformModerationRequest,
    request: Request,
    actor: User = Depends(require_platform_permission("communities.restrict")),
    db: Session = Depends(get_db),
):
    ip_addr = request.client.host if request.client else None
    action = safety_service.execute_platform_community_action(
        db, actor, community_id, payload, ip_address=ip_addr
    )
    return ModerationActionOut(
        id=action.id,
        report_id=action.report_id,
        actor_name=actor.profile.full_name if actor.profile else "Staff",
        target_type=action.target_type,
        target_id=action.target_id,
        target_user_id=action.target_user_id,
        target_user_name=None,
        action_type=action.action_type,
        reason=action.reason,
        created_at=action.created_at,
    )


@router.get("/reports", response_model=list[ReportOut])
def platform_list_reports(
    status_filter: str | None = Query(default=None),
    _: User = Depends(require_platform_permission("reports.view_all")),
    db: Session = Depends(get_db),
):
    return safety_service.list_platform_reports(db, status_filter=status_filter)


@router.patch("/reports/{report_id}", response_model=ReportOut)
def platform_resolve_report(
    report_id: uuid.UUID,
    payload: PlatformReportResolveRequest,
    request: Request,
    actor: User = Depends(require_platform_permission("reports.resolve")),
    db: Session = Depends(get_db),
):
    ip_addr = request.client.host if request.client else None
    return safety_service.resolve_platform_report(
        db, actor, report_id, payload, ip_address=ip_addr
    )


@router.get("/appeals", response_model=list[AppealOut])
def platform_list_appeals(
    status_filter: str | None = Query(default=None),
    _: User = Depends(require_platform_permission("appeals.review")),
    db: Session = Depends(get_db),
):
    return safety_service.list_platform_appeals(db, status_filter=status_filter)


@router.patch("/appeals/{appeal_id}", response_model=AppealOut)
def platform_review_appeal(
    appeal_id: uuid.UUID,
    payload: AppealReviewRequest,
    request: Request,
    actor: User = Depends(require_platform_permission("appeals.review")),
    db: Session = Depends(get_db),
):
    ip_addr = request.client.host if request.client else None
    return safety_service.review_appeal(
        db, actor, appeal_id, payload, ip_address=ip_addr
    )


@router.get(
    "/gender-corrections",
    response_model=list[GenderCorrectionAdminOut],
)
def platform_list_gender_corrections(
    status_filter: str = Query(default="pending"),
    _: User = Depends(require_platform_permission("users.gender_correction")),
    db: Session = Depends(get_db),
):
    return safety_service.list_platform_gender_corrections(
        db, status_filter=status_filter
    )


@router.patch(
    "/gender-corrections/{request_id}",
    status_code=status.HTTP_200_OK,
)
def platform_decide_gender_correction(
    request_id: uuid.UUID,
    payload: GenderCorrectionDecisionRequest,
    request: Request,
    actor: User = Depends(require_platform_permission("users.gender_correction")),
    db: Session = Depends(get_db),
):
    ip_addr = request.client.host if request.client else None
    safety_service.decide_gender_correction(
        db,
        actor,
        request_id,
        decision=payload.decision,
        review_notes=payload.review_notes,
        ip_address=ip_addr,
    )
    return {"message": f"Gender correction request {payload.decision}."}


@router.get("/roles", response_model=list[PlatformRoleOut])
def platform_list_roles(
    _: User = Depends(require_platform_permission("staff.manage")),
    db: Session = Depends(get_db),
):
    return db.query(PlatformRole).order_by(PlatformRole.name.asc()).all()


@router.get("/staff", response_model=list[PlatformUserOut])
def platform_list_staff(
    _: User = Depends(require_platform_permission("staff.manage")),
    db: Session = Depends(get_db),
):
    staff_user_ids = [
        row[0]
        for row in db.query(UserPlatformRole.user_id).distinct().all()
    ]
    if not staff_user_ids:
        return []
    all_users = safety_service.list_platform_users(db, limit=200)
    return [u for u in all_users if u.id in staff_user_ids]


@router.post("/staff/assign", status_code=status.HTTP_201_CREATED)
def platform_assign_staff(
    payload: StaffAssignRequest,
    request: Request,
    actor: User = Depends(require_platform_permission("staff.manage")),
    db: Session = Depends(get_db),
):
    ip_addr = request.client.host if request.client else None
    safety_service.assign_platform_staff_role(
        db, actor, payload.email, payload.role_code, ip_address=ip_addr
    )
    return {"message": f"Assigned role '{payload.role_code}' to {payload.email}."}


@router.delete(
    "/staff/{target_user_id}/roles/{role_code}",
    status_code=status.HTTP_200_OK,
)
def platform_revoke_staff(
    target_user_id: uuid.UUID,
    role_code: str,
    request: Request,
    actor: User = Depends(require_platform_permission("staff.manage")),
    db: Session = Depends(get_db),
):
    ip_addr = request.client.host if request.client else None
    safety_service.revoke_platform_staff_role(
        db, actor, target_user_id, role_code, ip_address=ip_addr
    )
    return {"message": f"Revoked role '{role_code}'."}


@router.get("/audit-logs", response_model=list[AuditLogOut])
def platform_audit_logs(
    limit: int = Query(default=100, ge=1, le=250),
    _: User = Depends(require_platform_permission("audit.view")),
    db: Session = Depends(get_db),
):
    return safety_service.list_audit_logs(db, limit=limit)