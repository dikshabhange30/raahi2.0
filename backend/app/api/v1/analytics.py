import uuid
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_platform_permission
from app.db.session import get_db
from app.models.user import User
from app.schemas.analytics import (
    CommunityAnalyticsOut,
    PlatformAnalyticsOut,
)
from app.services import community_service, analytics_service

router = APIRouter(tags=["Analytics & Insights"])


@router.get(
    "/communities/{community_id}/analytics",
    response_model=CommunityAnalyticsOut,
)
def get_community_analytics(
    community_id: uuid.UUID,
    days: int = Query(default=30, ge=7, le=90),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    community = community_service.get_community_by_id(db, community_id)
    return analytics_service.compute_community_analytics(
        db, community, current_user, days=days
    )


@router.get(
    "/platform/analytics",
    response_model=PlatformAnalyticsOut,
)
def get_platform_analytics(
    days: int = Query(default=30, ge=7, le=90),
    _: User = Depends(require_platform_permission("analytics.view_platform")),
    db: Session = Depends(get_db),
):
    return analytics_service.compute_platform_analytics(db, days=days)