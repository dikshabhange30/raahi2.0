import uuid
from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_current_verified_user
from app.db.session import get_db
from app.models.user import User
from app.schemas.safety import (
    ReportCreateRequest,
    ReportOut,
    CommunityReportResolveRequest,
    AppealCreateRequest,
    AppealOut,
    ModerationActionOut,
)
from app.services import community_service, safety_service

router = APIRouter(tags=["Safety, Reporting & Appeals"])


@router.post(
    "/reports",
    response_model=ReportOut,
    status_code=status.HTTP_201_CREATED,
)
def submit_report(
    payload: ReportCreateRequest,
    current_user: User = Depends(get_current_verified_user),
    db: Session = Depends(get_db),
):
    report = safety_service.submit_report(db, current_user, payload)
    return safety_service.serialize_report(report)


@router.get("/reports/my", response_model=list[ReportOut])
def get_my_reports(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return safety_service.list_my_submitted_reports(db, current_user)


@router.get(
    "/communities/{community_id}/reports",
    response_model=list[ReportOut],
)
def get_community_reports(
    community_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    community = community_service.get_community_by_id(db, community_id)
    return safety_service.list_community_reports(db, community, current_user)


@router.patch(
    "/communities/{community_id}/reports/{report_id}",
    response_model=ReportOut,
)
def resolve_community_report(
    community_id: uuid.UUID,
    report_id: uuid.UUID,
    payload: CommunityReportResolveRequest,
    current_user: User = Depends(get_current_verified_user),
    db: Session = Depends(get_db),
):
    community = community_service.get_community_by_id(db, community_id)
    return safety_service.resolve_community_report(
        db, community, current_user, report_id, payload
    )


@router.get(
    "/users/me/moderation-actions",
    response_model=list[ModerationActionOut],
)
def get_my_moderation_actions(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return safety_service.list_my_moderation_actions(db, current_user)


@router.post(
    "/appeals",
    response_model=AppealOut,
    status_code=status.HTTP_201_CREATED,
)
def submit_appeal(
    payload: AppealCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return safety_service.submit_appeal(db, current_user, payload)


@router.get("/appeals/my", response_model=list[AppealOut])
def get_my_appeals(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return safety_service.list_my_appeals(db, current_user)