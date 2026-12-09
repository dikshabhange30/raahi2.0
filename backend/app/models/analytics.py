import uuid
from datetime import date, datetime, timezone
from sqlalchemy import (
    Date,
    Integer,
    Float,
    DateTime,
    ForeignKey,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class CommunityDailyMetric(Base):
    """
    Pre-aggregated daily metrics per community for fast time-series
    charting, rolling averages, and retention tracking.
    """

    __tablename__ = "community_daily_metrics"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    community_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("communities.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    metric_date: Mapped[date] = mapped_column(Date, index=True, nullable=False)

    total_active_members: Mapped[int] = mapped_column(
        Integer, default=0, nullable=False
    )
    new_members_joined: Mapped[int] = mapped_column(
        Integer, default=0, nullable=False
    )
    members_left: Mapped[int] = mapped_column(
        Integer, default=0, nullable=False
    )
    posts_created: Mapped[int] = mapped_column(
        Integer, default=0, nullable=False
    )
    comments_created: Mapped[int] = mapped_column(
        Integer, default=0, nullable=False
    )
    reactions_created: Mapped[int] = mapped_column(
        Integer, default=0, nullable=False
    )
    active_contributors: Mapped[int] = mapped_column(
        Integer, default=0, nullable=False
    )
    health_score: Mapped[float] = mapped_column(
        Float, default=0.0, nullable=False
    )

    computed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )

    __table_args__ = (
        UniqueConstraint(
            "community_id",
            "metric_date",
            name="uq_community_daily_metric_date",
        ),
    )

    community: Mapped["Community"] = relationship(foreign_keys=[community_id])


class PlatformDailyMetric(Base):
    """
    Pre-aggregated platform-wide daily snapshot for the Platform Owner
    Control Center (user growth, community health, safety SLA, revenue).
    """

    __tablename__ = "platform_daily_metrics"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    metric_date: Mapped[date] = mapped_column(
        Date, unique=True, index=True, nullable=False
    )

    total_users: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    new_users: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    active_communities: Mapped[int] = mapped_column(
        Integer, default=0, nullable=False
    )
    new_communities: Mapped[int] = mapped_column(
        Integer, default=0, nullable=False
    )
    posts_created: Mapped[int] = mapped_column(
        Integer, default=0, nullable=False
    )
    comments_created: Mapped[int] = mapped_column(
        Integer, default=0, nullable=False
    )
    help_requests_sent: Mapped[int] = mapped_column(
        Integer, default=0, nullable=False
    )
    help_requests_accepted: Mapped[int] = mapped_column(
        Integer, default=0, nullable=False
    )
    reports_opened: Mapped[int] = mapped_column(
        Integer, default=0, nullable=False
    )
    reports_resolved: Mapped[int] = mapped_column(
        Integer, default=0, nullable=False
    )
    active_subscriptions: Mapped[int] = mapped_column(
        Integer, default=0, nullable=False
    )
    captured_revenue_paise: Mapped[int] = mapped_column(
        Integer, default=0, nullable=False
    )

    computed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )