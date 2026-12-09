import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart3,
  Users,
  Activity,
  MessageSquare,
  HeartHandshake,
  TrendingUp,
  Clock,
  Award,
  PlusCircle,
} from 'lucide-react';
import apiClient from '../../api/client';
import Card from '../../components/ui/Card';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';

const WINDOW_OPTIONS = [
  { value: 7, label: 'Last 7 days' },
  { value: 14, label: 'Last 14 days' },
  { value: 30, label: 'Last 30 days' },
  { value: 90, label: 'Last 90 days' },
];

const POST_TYPE_LABELS = {
  discussion: 'Discussions',
  question: 'Q&A Threads',
  announcement: 'Announcements',
  recommendation: 'Help & Recommendations',
};

export default function CreatorAnalyticsPage() {
  const [owned, setOwned] = useState([]);
  const [selectedCommId, setSelectedCommId] = useState('');
  const [days, setDays] = useState(30);
  const [analytics, setAnalytics] = useState(null);
  const [loadingOwned, setLoadingOwned] = useState(true);
  const [loadingStats, setLoadingStats] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    apiClient
      .get('/communities/my/owned')
      .then((res) => {
        setOwned(res.data);
        if (res.data.length > 0) {
          setSelectedCommId(res.data[0].id);
        }
      })
      .catch(() => setError('Could not load your communities.'))
      .finally(() => setLoadingOwned(false));
  }, []);

  const loadAnalytics = useCallback(async () => {
    if (!selectedCommId) return;
    setLoadingStats(true);
    setError('');
    try {
      const res = await apiClient.get(
        `/communities/${selectedCommId}/analytics`,
        { params: { days } }
      );
      setAnalytics(res.data);
    } catch (err) {
      setError(
        err.response?.data?.detail || 'Unable to compute community analytics.'
      );
    } finally {
      setLoadingStats(false);
    }
  }, [selectedCommId, days]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  if (loadingOwned) {
    return (
      <div className="h-48 rounded-xl border border-sandstone bg-surface/60 animate-pulse" />
    );
  }

  if (owned.length === 0) {
    return (
      <Card className="py-12 text-center space-y-4">
        <BarChart3 className="h-8 w-8 text-terracotta mx-auto" />
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-semibold text-deep-jamun">
            No Communities to Analyze Yet
          </h1>
          <p className="text-sm text-coffee-brown max-w-md mx-auto">
            Create your first community circle to track member growth, health
            scores, peak posting hours, and top contributors.
          </p>
        </div>
        <Link to="/creator/create" className="inline-block">
          <Button variant="primary">
            <PlusCircle className="h-4 w-4" />
            Create Community
          </Button>
        </Link>
      </Card>
    );
  }

  const summary = analytics?.summary;
  const dailySeries = analytics?.daily_series || [];
  const peakHours = analytics?.peak_hours || [];
  const postTypes = analytics?.post_type_breakdown || [];
  const topContributors = analytics?.top_contributors || [];

  // Compute SVG chart scales for daily interactions & 7-day rolling trend
  const maxDailyVal = Math.max(
    1,
    ...dailySeries.map((d) =>
      Math.max(
        d.posts + d.comments + d.reactions,
        d.rolling_7d_interactions
      )
    )
  );
  const maxHourVal = Math.max(1, ...peakHours.map((h) => h.activity_count));
  const totalTypedPosts = Math.max(
    1,
    postTypes.reduce((acc, item) => acc + item.count, 0)
  );

  const healthTone =
    (summary?.health_score ?? 0) >= 70
      ? 'sage'
      : (summary?.health_score ?? 0) >= 40
      ? 'haldi'
      : 'terracotta';

  const trendLabel =
    (summary?.activity_trend_slope ?? 0) > 0.02
      ? 'Upward Momentum'
      : (summary?.activity_trend_slope ?? 0) < -0.02
      ? 'Cooling Down'
      : 'Steady Pace';

  return (
    <div className="space-y-8">
      {/* Header & Controls */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-terracotta">
            Pandas &amp; NumPy Insights
          </p>
          <h1 className="font-display text-3xl font-semibold text-deep-jamun mt-1">
            Community Growth &amp; Health
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedCommId}
            onChange={(e) => setSelectedCommId(e.target.value)}
            className="rounded-lg border border-sandstone bg-surface px-3.5 py-2 text-sm font-medium text-deep-jamun focus:border-terracotta focus:outline-none"
          >
            {owned.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className="rounded-lg border border-sandstone bg-surface px-3.5 py-2 text-sm text-deep-jamun focus:border-terracotta focus:outline-none"
          >
            {WINDOW_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-terracotta bg-terracotta/10 p-3.5 text-sm text-terracotta-dark">
          {error}
        </div>
      )}

      {loadingStats || !summary ? (
        <div className="space-y-6">
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="h-28 rounded-xl border border-sandstone bg-surface/60 animate-pulse"
              />
            ))}
          </div>
          <div className="h-64 rounded-xl border border-sandstone bg-surface/60 animate-pulse" />
        </div>
      ) : (
        <>
          {/* Composite Health Score Banner */}
          <Card className="flex flex-col md:flex-row md:items-center justify-between gap-6 border-terracotta/35">
            <div className="space-y-1.5 max-w-xl">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={healthTone}>
                  Composite Health Score: {summary.health_score} / 100
                </Badge>
                <Badge tone="sandstone">
                  <TrendingUp className="h-3 w-3 text-terracotta" />
                  {trendLabel}
                </Badge>
              </div>
              <h2 className="font-display text-2xl font-semibold text-deep-jamun">
                {analytics.community_name}
              </h2>
              <p className="text-xs text-coffee-brown leading-relaxed">
                Calculated from contributor participation (40%), discussion &amp;
                reply depth (30%), and active member retention (30%) over the
                last {analytics.window_days} days.
              </p>
            </div>

            {/* Visual Score Bar */}
            <div className="w-full md:w-64 space-y-1.5">
              <div className="flex justify-between text-xs font-semibold text-deep-jamun">
                <span>Circle Vitality</span>
                <span>{summary.health_score}%</span>
              </div>
              <div className="h-3 w-full rounded-full bg-old-paper border border-sandstone overflow-hidden">
                <div
                  className="h-full rounded-full bg-terracotta transition-all duration-500"
                  style={{ width: `${Math.min(summary.health_score, 100)}%` }}
                />
              </div>
            </div>
          </Card>

          {/* 4 KPI Cards */}
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="space-y-1.5">
              <div className="flex items-center justify-between text-coffee-brown">
                <span className="text-xs font-medium uppercase tracking-wider">
                  Active Members
                </span>
                <Users className="h-4 w-4 text-terracotta" />
              </div>
              <p className="font-display text-3xl font-semibold text-deep-jamun">
                {summary.total_active_members}
              </p>
              <p className="text-xs text-sage-olive font-medium">
                {summary.retention_rate_pct}% member retention
              </p>
            </Card>

            <Card className="space-y-1.5">
              <div className="flex items-center justify-between text-coffee-brown">
                <span className="text-xs font-medium uppercase tracking-wider">
                  Contributors
                </span>
                <Activity className="h-4 w-4 text-sage-olive" />
              </div>
              <p className="font-display text-3xl font-semibold text-deep-jamun">
                {summary.active_contributors}
              </p>
              <p className="text-xs text-coffee-brown">
                {summary.engagement_rate_pct}% active participation
              </p>
            </Card>

            <Card className="space-y-1.5">
              <div className="flex items-center justify-between text-coffee-brown">
                <span className="text-xs font-medium uppercase tracking-wider">
                  Posts &amp; Replies
                </span>
                <MessageSquare className="h-4 w-4 text-terracotta" />
              </div>
              <p className="font-display text-3xl font-semibold text-deep-jamun">
                {summary.posts_count + summary.comments_count}
              </p>
              <p className="text-xs text-coffee-brown">
                {summary.posts_count} posts • {summary.comments_count} replies
              </p>
            </Card>

            <Card className="space-y-1.5">
              <div className="flex items-center justify-between text-coffee-brown">
                <span className="text-xs font-medium uppercase tracking-wider">
                  Appreciations
                </span>
                <HeartHandshake className="h-4 w-4 text-muted-haldi" />
              </div>
              <p className="font-display text-3xl font-semibold text-deep-jamun">
                {summary.reactions_count}
              </p>
              <p className="text-xs text-coffee-brown">
                Likes, helpful &amp; insightful votes
              </p>
            </Card>
          </div>

          {/* Daily Interactions & 7-Day Rolling Moving Average Chart */}
          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sandstone pb-3">
              <div>
                <h2 className="font-display text-xl font-semibold text-deep-jamun">
                  Daily Activity &amp; 7-Day Rolling Average
                </h2>
                <p className="text-xs text-coffee-brown">
                  Combined posts, comments, and reactions per day with smoothed
                  Pandas rolling trendline.
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs">
                <span className="flex items-center gap-1.5 text-coffee-brown">
                  <span className="h-2.5 w-2.5 rounded-xs bg-terracotta/75 inline-block" />
                  Daily Interactions
                </span>
                <span className="flex items-center gap-1.5 text-deep-jamun font-medium">
                  <span className="h-0.5 w-4 bg-deep-jamun inline-block" />
                  7-Day Rolling Avg
                </span>
              </div>
            </div>

            <div className="w-full overflow-x-auto">
              <svg
                viewBox={`0 0 ${Math.max(dailySeries.length * 24, 320)} 180`}
                className="w-full h-48 min-w-[420px]"
              >
                {/* Horizontal baseline */}
                <line
                  x1="0"
                  y1="150"
                  x2={Math.max(dailySeries.length * 24, 320)}
                  y2="150"
                  stroke="#D8C9B5"
                  strokeWidth="1"
                />

                {/* Daily Bars */}
                {dailySeries.map((pt, idx) => {
                  const total = pt.posts + pt.comments + pt.reactions;
                  const barHeight = (total / maxDailyVal) * 130;
                  const x = idx * 24 + 5;
                  const y = 150 - barHeight;
                  return (
                    <g key={pt.date}>
                      <rect
                        x={x}
                        y={y}
                        width="14"
                        height={Math.max(barHeight, 2)}
                        rx="3"
                        fill="#B96D50"
                        fillOpacity="0.78"
                      >
                        <title>
                          {`${pt.date}: ${total} interactions (${pt.posts} posts, ${pt.comments} comments, ${pt.reactions} reactions) | 7d Avg: ${pt.rolling_7d_interactions}`}
                        </title>
                      </rect>
                      {(idx === 0 ||
                        idx === dailySeries.length - 1 ||
                        idx % Math.ceil(dailySeries.length / 6) === 0) && (
                        <text
                          x={x + 7}
                          y="168"
                          textAnchor="middle"
                          fontSize="9"
                          fill="#684B43"
                        >
                          {pt.date.slice(5)}
                        </text>
                      )}
                    </g>
                  );
                })}

                {/* 7-Day Rolling Average Polyline */}
                {dailySeries.length > 1 && (
                  <polyline
                    fill="none"
                    stroke="#342A32"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={dailySeries
                      .map((pt, idx) => {
                        const x = idx * 24 + 12;
                        const y =
                          150 -
                          (pt.rolling_7d_interactions / maxDailyVal) * 130;
                        return `${x},${y}`;
                      })
                      .join(' ')}
                  />
                )}
              </svg>
            </div>
          </Card>

          {/* Bottom 3-Column Analytical Breakdown */}
          <div className="grid gap-6 lg:grid-cols-3">
            {/* Content Mix */}
            <Card className="space-y-4">
              <h3 className="font-display text-lg font-semibold text-deep-jamun border-b border-sandstone pb-2.5">
                Content Mix
              </h3>
              {postTypes.length === 0 ? (
                <p className="text-xs text-coffee-brown">
                  No posts published in this time window.
                </p>
              ) : (
                <div className="space-y-3">
                  {postTypes.map((item) => {
                    const pct = Math.round(
                      (item.count / totalTypedPosts) * 100
                    );
                    return (
                      <div key={item.post_type} className="space-y-1 text-xs">
                        <div className="flex justify-between font-medium text-deep-jamun">
                          <span>
                            {POST_TYPE_LABELS[item.post_type] ||
                              item.post_type}
                          </span>
                          <span>
                            {item.count} ({pct}%)
                          </span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-old-paper overflow-hidden">
                          <div
                            className="h-full rounded-full bg-sage-olive"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>

            {/* Peak Activity Hours */}
            <Card className="space-y-4">
              <div className="flex items-center gap-2 border-b border-sandstone pb-2.5">
                <Clock className="h-4 w-4 text-terracotta" />
                <h3 className="font-display text-lg font-semibold text-deep-jamun">
                  Peak Active Hours (UTC)
                </h3>
              </div>
              {peakHours.length === 0 ? (
                <p className="text-xs text-coffee-brown">
                  Not enough activity yet to detect peak hours.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {peakHours.slice(0, 6).map((hr) => {
                    const pct = Math.round(
                      (hr.activity_count / maxHourVal) * 100
                    );
                    return (
                      <div
                        key={hr.hour}
                        className="flex items-center gap-3 text-xs"
                      >
                        <span className="font-mono w-12 text-coffee-brown shrink-0">
                          {hr.label}
                        </span>
                        <div className="flex-1 h-2 rounded-full bg-old-paper overflow-hidden">
                          <div
                            className="h-full rounded-full bg-terracotta"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="font-semibold text-deep-jamun w-6 text-right">
                          {hr.activity_count}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>

            {/* Top Contributors Leaderboard */}
            <Card className="space-y-4">
              <div className="flex items-center gap-2 border-b border-sandstone pb-2.5">
                <Award className="h-4 w-4 text-muted-haldi" />
                <h3 className="font-display text-lg font-semibold text-deep-jamun">
                  Top Contributors
                </h3>
              </div>
              {topContributors.length === 0 ? (
                <p className="text-xs text-coffee-brown">
                  No contributor activity in this period.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {topContributors.map((c, idx) => (
                    <div
                      key={c.user_id}
                      className="flex items-center justify-between rounded-lg border border-sandstone bg-old-paper/60 px-3 py-2 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-deep-jamun">
                          #{idx + 1} {c.full_name}
                        </p>
                        <p className="text-coffee-brown">
                          {c.posts_count} posts • {c.comments_count} replies
                        </p>
                      </div>
                      <Badge tone="haldi">{c.score} pts</Badge>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}