import uuid
from pydantic import BaseModel


# ---------------- COMMUNITY CREATOR ANALYTICS ---------------- #


class CommunityAnalyticsSummaryOut(BaseModel):
    total_active_members: int
    active_contributors: int
    engagement_rate_pct: float
    retention_rate_pct: float
    posts_count: int
    comments_count: int
    reactions_count: int
    health_score: float
    activity_trend_slope: float


class CommunityDailyPointOut(BaseModel):
    date: str
    new_members: int
    posts: int
    comments: int
    reactions: int
    rolling_7d_interactions: float


class PeakHourPointOut(BaseModel):
    hour: int
    label: str
    activity_count: int


class PostTypeCountOut(BaseModel):
    post_type: str
    count: int


class TopContributorOut(BaseModel):
    user_id: str
    full_name: str
    posts_count: int
    comments_count: int
    score: int


class CommunityAnalyticsOut(BaseModel):
    community_id: uuid.UUID
    community_name: str
    window_days: int
    summary: CommunityAnalyticsSummaryOut
    daily_series: list[CommunityDailyPointOut]
    peak_hours: list[PeakHourPointOut]
    post_type_breakdown: list[PostTypeCountOut]
    top_contributors: list[TopContributorOut]


# ---------------- PLATFORM OWNER ANALYTICS ---------------- #


class PlatformAnalyticsOverviewOut(BaseModel):
    total_users: int
    community_creators: int
    joiner_only_users: int
    active_communities: int
    total_posts: int
    total_comments: int
    active_subscriptions: int
    total_captured_revenue_paise: int


class HelpRequestFunnelOut(BaseModel):
    total_sent: int
    accepted: int
    pending: int
    rejected: int
    acceptance_rate_pct: float


class ReportCategoryCountOut(BaseModel):
    category: str
    count: int


class PlatformSafetyMetricsOut(BaseModel):
    total_reports: int
    median_resolution_hours: float
    p90_resolution_hours: float
    by_category: list[ReportCategoryCountOut]


class CityCountOut(BaseModel):
    city: str
    user_count: int


class LanguageCountOut(BaseModel):
    language: str
    user_count: int


class PlatformDailyGrowthPointOut(BaseModel):
    date: str
    new_users: int
    new_communities: int
    posts_created: int
    help_requests: int


class PlatformAnalyticsOut(BaseModel):
    window_days: int
    overview: PlatformAnalyticsOverviewOut
    help_request_funnel: HelpRequestFunnelOut
    safety_metrics: PlatformSafetyMetricsOut
    top_cities: list[CityCountOut]
    top_languages: list[LanguageCountOut]
    daily_growth: list[PlatformDailyGrowthPointOut]