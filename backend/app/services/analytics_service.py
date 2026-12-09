import uuid
from datetime import date, datetime, timedelta, timezone
import numpy as np
import pandas as pd
from fastapi import HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload

from app.models.user import User, UserProfile
from app.models.community import Community, CommunityMember
from app.models.discussion import Post, Comment, Reaction
from app.models.communication import HelpRequest
from app.models.safety import Report
from app.models.billing import Subscription, Payment
from app.models.analytics import CommunityDailyMetric, PlatformDailyMetric


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _to_utc_series(values: list) -> pd.Series:
    """Safely converts a list of datetimes to a UTC-aware Pandas Series."""
    if not values:
        return pd.Series(dtype="datetime64[ns, UTC]")
    return pd.to_datetime(pd.Series(values), utc=True)


def _compute_health_score(
    total_members: int,
    active_contributors_30d: int,
    posts_30d: int,
    comments_30d: int,
    retention_rate_pct: float,
) -> float:
    """
    Computes a composite 0-100 Community Health Score using NumPy:
      - Contributor Participation Ratio (40 pts)
      - Discussion & Reply Depth (30 pts)
      - Member Retention Rate (30 pts)
    """
    if total_members <= 0:
        return 0.0

    participation_ratio = min(active_contributors_30d / total_members, 1.0)
    participation_score = participation_ratio * 40.0

    interactions_per_member = (posts_30d + comments_30d) / max(total_members, 1)
    activity_score = float(np.clip(interactions_per_member / 3.0, 0.0, 1.0)) * 30.0

    retention_score = float(np.clip(retention_rate_pct / 100.0, 0.0, 1.0)) * 30.0

    total_score = participation_score + activity_score + retention_score
    return round(float(np.clip(total_score, 0.0, 100.0)), 1)


def compute_community_analytics(
    db: Session,
    community: Community,
    actor: User,
    days: int = 30,
) -> dict:
    """
    Generates analytics strictly for a single community owned by `actor`.
    Combines PostgreSQL queries with Pandas time-series resampling and
    NumPy statistical metrics, and persists today's daily snapshot.
    """
    if community.owner_id != actor.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only view analytics for communities you own.",
        )

    now = utc_now()
    cutoff = now - timedelta(days=days)
    today = now.date()

    # 1. Load memberships for this community
    memberships = (
        db.query(CommunityMember)
        .options(joinedload(CommunityMember.user).joinedload(User.profile))
        .filter(CommunityMember.community_id == community.id)
        .all()
    )

    active_members = [m for m in memberships if m.status == "active"]
    left_or_removed = [
        m for m in memberships if m.status in ("left", "removed")
    ]
    total_active_count = len(active_members) + 1  # Include community owner
    total_ever_joined = len(memberships) + 1
    retention_rate = round(
        (total_active_count / max(total_ever_joined, 1)) * 100.0, 1
    )

    # 2. Load posts & comments within window
    posts = (
        db.query(Post)
        .options(joinedload(Post.author).joinedload(User.profile))
        .filter(
            Post.community_id == community.id,
            Post.status == "active",
        )
        .all()
    )
    post_ids = [p.id for p in posts]

    comments = []
    if post_ids:
        comments = (
            db.query(Comment)
            .options(joinedload(Comment.author).joinedload(User.profile))
            .filter(
                Comment.post_id.in_(post_ids),
                Comment.status == "active",
            )
            .all()
        )
    comment_ids = [c.id for c in comments]

    # Reactions on posts and comments in this community
    reactions = []
    if post_ids or comment_ids:
        reactions = (
            db.query(Reaction)
            .filter(
                (
                    (Reaction.target_type == "post")
                    & (Reaction.target_id.in_(post_ids))
                )
                | (
                    (Reaction.target_type == "comment")
                    & (Reaction.target_id.in_(comment_ids))
                )
            )
            .all()
        )

    # 3. Filter 30-day window activity using Pandas
    # recent_posts = [
    #     p for p in posts if pd.Timestamp(p.created_at).tz_localize("UTC") if pd.Timestamp(p.created_at).tzinfo is None else pd.Timestamp(p.created_at) >= cutoff
    # ]
    # Normalize timezone cleanly via Pandas Series
    post_ts = _to_utc_series([p.created_at for p in posts])
    comment_ts = _to_utc_series([c.created_at for c in comments])
    reaction_ts = _to_utc_series([r.created_at for r in reactions])
    join_ts = _to_utc_series(
        [m.joined_at or m.created_at for m in active_members]
    )

    posts_in_window = [
        p for p, ts in zip(posts, post_ts) if ts >= cutoff
    ]
    comments_in_window = [
        c for c, ts in zip(comments, comment_ts) if ts >= cutoff
    ]
    reactions_in_window = [
        r for r, ts in zip(reactions, reaction_ts) if ts >= cutoff
    ]

    contributor_ids = {p.author_id for p in posts_in_window} | {
        c.author_id for c in comments_in_window
    }
    active_contributors_count = len(contributor_ids)

    engagement_rate = round(
        (active_contributors_count / max(total_active_count, 1)) * 100.0, 1
    )

    health_score = _compute_health_score(
        total_members=total_active_count,
        active_contributors_30d=active_contributors_count,
        posts_30d=len(posts_in_window),
        comments_30d=len(comments_in_window),
        retention_rate_pct=retention_rate,
    )

    # 4. Build daily time series with Pandas DataFrame + 7-day rolling average
    date_index = pd.date_range(
        end=pd.Timestamp(today, tz="UTC"), periods=days, freq="D"
    )
    df = pd.DataFrame(index=date_index)
    df.index.name = "date"

    def _daily_counts(ts_series: pd.Series) -> pd.Series:
        if ts_series.empty:
            return pd.Series(0, index=date_index)
        normalized = ts_series.dt.floor("D")
        counts = normalized.value_counts()
        return counts.reindex(date_index, fill_value=0)

    df["new_members"] = _daily_counts(join_ts)
    df["posts"] = _daily_counts(post_ts)
    df["comments"] = _daily_counts(comment_ts)
    df["reactions"] = _daily_counts(reaction_ts)
    df["total_interactions"] = df["posts"] + df["comments"] + df["reactions"]
    df["rolling_7d_interactions"] = (
        df["total_interactions"].rolling(window=7, min_periods=1).mean().round(2)
    )

    # Compute growth trend slope with NumPy polyfit
    x_vals = np.arange(len(df), dtype=float)
    y_vals = df["total_interactions"].to_numpy(dtype=float)
    slope = float(np.polyfit(x_vals, y_vals, 1)[0]) if len(df) > 1 else 0.0

    daily_series = [
        {
            "date": idx.strftime("%Y-%m-%d"),
            "new_members": int(row["new_members"]),
            "posts": int(row["posts"]),
            "comments": int(row["comments"]),
            "reactions": int(row["reactions"]),
            "rolling_7d_interactions": float(row["rolling_7d_interactions"]),
        }
        for idx, row in df.iterrows()
    ]

    # 5. Peak Activity Hours breakdown using Pandas dt.hour
    all_activity_ts = pd.concat([post_ts, comment_ts], ignore_index=True)
    if all_activity_ts.empty:
        peak_hours = []
    else:
        hour_counts = (
            all_activity_ts.dt.hour.value_counts()
            .sort_index()
        )
        peak_hours = [
            {"hour": int(hr), "label": f"{int(hr):02d}:00", "activity_count": int(cnt)}
            for hr, cnt in hour_counts.items()
        ]

    # 6. Post Type Breakdown using Pandas value_counts
    if posts_in_window:
        type_series = pd.Series([p.post_type for p in posts_in_window]).value_counts()
        post_type_breakdown = [
            {"post_type": str(k), "count": int(v)}
            for k, v in type_series.items()
        ]
    else:
        post_type_breakdown = []

    # 7. Top Contributors Leaderboard using Pandas DataFrame groupby
    contrib_records = []
    for p in posts_in_window:
        contrib_records.append(
            {
                "user_id": str(p.author_id),
                "full_name": p.author.profile.full_name if p.author and p.author.profile else "Member",
                "posts": 1,
                "comments": 0,
            }
        )
    for c in comments_in_window:
        contrib_records.append(
            {
                "user_id": str(c.author_id),
                "full_name": c.author.profile.full_name if c.author and c.author.profile else "Member",
                "posts": 0,
                "comments": 1,
            }
        )

    if contrib_records:
        cdf = pd.DataFrame(contrib_records)
        grouped = (
            cdf.groupby(["user_id", "full_name"], as_index=False)[["posts", "comments"]]
            .sum()
        )
        grouped["total_contributions"] = grouped["posts"] * 2 + grouped["comments"]
        grouped = grouped.sort_values("total_contributions", ascending=False).head(5)
        top_contributors = [
            {
                "user_id": row["user_id"],
                "full_name": row["full_name"],
                "posts_count": int(row["posts"]),
                "comments_count": int(row["comments"]),
                "score": int(row["total_contributions"]),
            }
            for _, row in grouped.iterrows()
        ]
    else:
        top_contributors = []

    # 8. Upsert today's snapshot into community_daily_metrics
    today_row = df.iloc[-1]
    snapshot = (
        db.query(CommunityDailyMetric)
        .filter(
            CommunityDailyMetric.community_id == community.id,
            CommunityDailyMetric.metric_date == today,
        )
        .first()
    )
    if not snapshot:
        snapshot = CommunityDailyMetric(
            community_id=community.id,
            metric_date=today,
        )
        db.add(snapshot)

    snapshot.total_active_members = total_active_count
    snapshot.new_members_joined = int(today_row["new_members"])
    snapshot.members_left = len(left_or_removed)
    snapshot.posts_created = int(today_row["posts"])
    snapshot.comments_created = int(today_row["comments"])
    snapshot.reactions_created = int(today_row["reactions"])
    snapshot.active_contributors = active_contributors_count
    snapshot.health_score = health_score
    snapshot.computed_at = now
    db.commit()

    return {
        "community_id": community.id,
        "community_name": community.name,
        "window_days": days,
        "summary": {
            "total_active_members": total_active_count,
            "active_contributors": active_contributors_count,
            "engagement_rate_pct": engagement_rate,
            "retention_rate_pct": retention_rate,
            "posts_count": len(posts_in_window),
            "comments_count": len(comments_in_window),
            "reactions_count": len(reactions_in_window),
            "health_score": health_score,
            "activity_trend_slope": round(slope, 3),
        },
        "daily_series": daily_series,
        "peak_hours": peak_hours,
        "post_type_breakdown": post_type_breakdown,
        "top_contributors": top_contributors,
    }


def compute_platform_analytics(db: Session, days: int = 30) -> dict:
    """
    Generates platform-wide intelligence for Platform Owners & authorized staff.
    Uses Pandas for geographic/language distribution, help-request conversion funnels,
    and NumPy percentiles for safety report resolution SLAs.
    """
    now = utc_now()
    today = now.date()

    users = db.query(User).options(joinedload(User.profile)).all()
    communities = db.query(Community).all()
    posts = db.query(Post).filter(Post.status == "active").all()
    comments = db.query(Comment).filter(Comment.status == "active").all()
    help_requests = db.query(HelpRequest).all()
    reports = db.query(Report).all()
    subscriptions = db.query(Subscription).all()
    captured_payments = (
        db.query(Payment).filter(Payment.status == "captured").all()
    )

    # 1. City & Language Distribution via Pandas
    profiles = [u.profile for u in users if u.profile]
    if profiles:
        pdf = pd.DataFrame(
            [
                {
                    "city": p.city.strip().title(),
                    "language": p.preferred_language.strip().title(),
                }
                for p in profiles
            ]
        )
        top_cities = [
            {"city": str(k), "user_count": int(v)}
            for k, v in pdf["city"].value_counts().head(8).items()
        ]
        top_languages = [
            {"language": str(k), "user_count": int(v)}
            for k, v in pdf["language"].value_counts().head(8).items()
        ]
    else:
        top_cities = []
        top_languages = []

    # 2. Creator vs Joiner Ratio
    owner_ids = {
        c.owner_id for c in communities if c.status != "archived"
    }
    total_users = len(users)
    creator_count = len(owner_ids)
    joiner_only_count = max(total_users - creator_count, 0)

    # 3. Help Request Conversion Funnel
    total_hr = len(help_requests)
    accepted_hr = sum(1 for h in help_requests if h.status == "accepted")
    pending_hr = sum(1 for h in help_requests if h.status == "pending")
    rejected_hr = sum(1 for h in help_requests if h.status == "rejected")
    hr_acceptance_rate = round(
        (accepted_hr / max(total_hr, 1)) * 100.0, 1
    )

    # 4. Safety Report Resolution SLA (Median & P90 hours via NumPy)
    resolution_hours = []
    for r in reports:
        if r.resolved_at and r.created_at:
            start_ts = pd.Timestamp(r.created_at)
            end_ts = pd.Timestamp(r.resolved_at)
            if start_ts.tzinfo is None:
                start_ts = start_ts.tz_localize("UTC")
            if end_ts.tzinfo is None:
                end_ts = end_ts.tz_localize("UTC")
            diff_hrs = max((end_ts - start_ts).total_seconds() / 3600.0, 0.0)
            resolution_hours.append(diff_hrs)

    if resolution_hours:
        arr = np.array(resolution_hours, dtype=float)
        median_resolution_hrs = round(float(np.median(arr)), 2)
        p90_resolution_hrs = round(float(np.percentile(arr, 90)), 2)
    else:
        median_resolution_hrs = 0.0
        p90_resolution_hrs = 0.0

    if reports:
        cat_counts = pd.Series([r.category for r in reports]).value_counts()
        report_categories = [
            {"category": str(k), "count": int(v)}
            for k, v in cat_counts.items()
        ]
    else:
        report_categories = []

    # 5. Daily Growth Time Series via Pandas
    date_index = pd.date_range(
        end=pd.Timestamp(today, tz="UTC"), periods=days, freq="D"
    )

    def _series_counts(dt_list: list) -> pd.Series:
        s = _to_utc_series(dt_list)
        if s.empty:
            return pd.Series(0, index=date_index)
        return s.dt.floor("D").value_counts().reindex(date_index, fill_value=0)

    growth_df = pd.DataFrame(index=date_index)
    growth_df["new_users"] = _series_counts([u.created_at for u in users])
    growth_df["new_communities"] = _series_counts(
        [c.created_at for c in communities]
    )
    growth_df["posts_created"] = _series_counts([p.created_at for p in posts])
    growth_df["help_requests"] = _series_counts(
        [h.created_at for h in help_requests]
    )

    daily_growth = [
        {
            "date": idx.strftime("%Y-%m-%d"),
            "new_users": int(row["new_users"]),
            "new_communities": int(row["new_communities"]),
            "posts_created": int(row["posts_created"]),
            "help_requests": int(row["help_requests"]),
        }
        for idx, row in growth_df.iterrows()
    ]

    # 6. Monetization Summary
    active_subs_count = sum(1 for s in subscriptions if s.status == "active")
    total_revenue_paise = sum(
        (p.amount_paise or 0) for p in captured_payments
    )

    # 7. Persist today's snapshot into platform_daily_metrics
    today_row = growth_df.iloc[-1]
    plat_snap = (
        db.query(PlatformDailyMetric)
        .filter(PlatformDailyMetric.metric_date == today)
        .first()
    )
    if not plat_snap:
        plat_snap = PlatformDailyMetric(metric_date=today)
        db.add(plat_snap)

    plat_snap.total_users = total_users
    plat_snap.new_users = int(today_row["new_users"])
    plat_snap.active_communities = sum(
        1 for c in communities if c.status == "active"
    )
    plat_snap.new_communities = int(today_row["new_communities"])
    plat_snap.posts_created = int(today_row["posts_created"])
    plat_snap.comments_created = len(comments)
    plat_snap.help_requests_sent = total_hr
    plat_snap.help_requests_accepted = accepted_hr
    plat_snap.reports_opened = len(reports)
    plat_snap.reports_resolved = sum(
        1 for r in reports if r.status in ("action_taken", "dismissed", "closed")
    )
    plat_snap.active_subscriptions = active_subs_count
    plat_snap.captured_revenue_paise = total_revenue_paise
    plat_snap.computed_at = now
    db.commit()

    return {
        "window_days": days,
        "overview": {
            "total_users": total_users,
            "community_creators": creator_count,
            "joiner_only_users": joiner_only_count,
            "active_communities": sum(
                1 for c in communities if c.status == "active"
            ),
            "total_posts": len(posts),
            "total_comments": len(comments),
            "active_subscriptions": active_subs_count,
            "total_captured_revenue_paise": total_revenue_paise,
        },
        "help_request_funnel": {
            "total_sent": total_hr,
            "accepted": accepted_hr,
            "pending": pending_hr,
            "rejected": rejected_hr,
            "acceptance_rate_pct": hr_acceptance_rate,
        },
        "safety_metrics": {
            "total_reports": len(reports),
            "median_resolution_hours": median_resolution_hrs,
            "p90_resolution_hours": p90_resolution_hrs,
            "by_category": report_categories,
        },
        "top_cities": top_cities,
        "top_languages": top_languages,
        "daily_growth": daily_growth,
    }