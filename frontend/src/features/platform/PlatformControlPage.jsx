import { useEffect, useState, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ShieldAlert,
  UserX,
  UserCheck,
  Ban,
  CheckCircle2,
  KeyRound,
  Trash2,
  IndianRupee,
  PlusCircle,
  RotateCcw,
  Link2,
} from 'lucide-react';
import apiClient from '../../api/client';
import Card from '../../components/ui/Card';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';

export default function PlatformControlPage() {
  const [searchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') || 'overview';

  const [overview, setOverview] = useState(null);
  const [platformAnalytics, setPlatformAnalytics] = useState(null);
  const [analyticsDays, setAnalyticsDays] = useState(30);

  const [reports, setReports] = useState([]);
  const [appeals, setAppeals] = useState([]);
  const [users, setUsers] = useState([]);
  const [communities, setCommunities] = useState([]);
  const [genderRequests, setGenderRequests] = useState([]);
  const [plans, setPlans] = useState([]);
  const [payments, setPayments] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [rolesList, setRolesList] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);

  const [userSearch, setUserSearch] = useState('');
  const [commSearch, setCommSearch] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffRoleCode, setStaffRoleCode] = useState('safety_moderator');

  const [newPlan, setNewPlan] = useState({
    code: '',
    name: '',
    description: '',
    entitlement_type: 'joiner_slots',
    extra_creator_slots: 0,
    extra_joiner_slots: 6,
    billing_interval: 'monthly',
    price_inr: '',
  });

  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const loadSectionData = useCallback(async () => {
    setLoading(true);
    setFeedback({ type: '', text: '' });
    try {
      if (activeTab === 'overview') {
        const res = await apiClient.get('/platform/overview');
        setOverview(res.data);
      } else if (activeTab === 'analytics') {
        const res = await apiClient.get('/platform/analytics', {
          params: { days: analyticsDays },
        });
        setPlatformAnalytics(res.data);
      } else if (activeTab === 'reports') {
        const res = await apiClient.get('/platform/reports');
        setReports(res.data);
      } else if (activeTab === 'appeals') {
        const res = await apiClient.get('/platform/appeals');
        setAppeals(res.data);
      } else if (activeTab === 'users') {
        const res = await apiClient.get('/platform/users', {
          params: userSearch.trim() ? { search: userSearch.trim() } : {},
        });
        setUsers(res.data);
      } else if (activeTab === 'communities') {
        const res = await apiClient.get('/platform/communities', {
          params: commSearch.trim() ? { search: commSearch.trim() } : {},
        });
        setCommunities(res.data);
      } else if (activeTab === 'gender') {
        const res = await apiClient.get('/platform/gender-corrections');
        setGenderRequests(res.data);
      } else if (activeTab === 'plans') {
        const res = await apiClient.get('/platform/billing/plans');
        setPlans(res.data);
      } else if (activeTab === 'payments') {
        const res = await apiClient.get('/platform/billing/payments');
        setPayments(res.data);
      } else if (activeTab === 'staff') {
        const [staffRes, rolesRes] = await Promise.all([
          apiClient.get('/platform/staff'),
          apiClient.get('/platform/roles'),
        ]);
        setStaffList(staffRes.data);
        setRolesList(rolesRes.data);
      } else if (activeTab === 'audit') {
        const res = await apiClient.get('/platform/audit-logs');
        setAuditLogs(res.data);
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err.response?.data?.detail ||
          'You do not have permission to view this section.',
      });
    } finally {
      setLoading(false);
    }
  }, [activeTab, userSearch, commSearch, analyticsDays]);

  useEffect(() => {
    loadSectionData();
  }, [loadSectionData]);

  const handleResolveReport = async (
    reportId,
    statusVal,
    moderationAction = null
  ) => {
    const notes = window.prompt(
      'Enter resolution notes for the safety record (min 3 chars):'
    );
    if (!notes || notes.trim().length < 3) return;

    try {
      await apiClient.patch(`/platform/reports/${reportId}`, {
        status: statusVal,
        resolution_notes: notes.trim(),
        moderation_action: moderationAction,
      });
      setFeedback({ type: 'success', text: 'Report updated and logged.' });
      await loadSectionData();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.detail || 'Failed to resolve report.',
      });
    }
  };

  const handleReviewAppeal = async (appealId, decision) => {
    const notes = window.prompt(
      `Enter decision notes for ${decision} appeal:`
    );
    if (!notes || notes.trim().length < 3) return;

    try {
      await apiClient.patch(`/platform/appeals/${appealId}`, {
        decision,
        decision_notes: notes.trim(),
      });
      setFeedback({ type: 'success', text: `Appeal ${decision}.` });
      await loadSectionData();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.detail || 'Failed to review appeal.',
      });
    }
  };

  const handleUserAction = async (userId, actionType, userLabel) => {
    const reason = window.prompt(
      `Enter mandatory reason for '${actionType.replace('_', ' ')}' on ${userLabel}:`
    );
    if (!reason || reason.trim().length < 5) return;

    try {
      await apiClient.post(`/platform/users/${userId}/moderate`, {
        action_type: actionType,
        reason: reason.trim(),
      });
      setFeedback({
        type: 'success',
        text: `Action '${actionType}' applied and recorded in audit logs.`,
      });
      await loadSectionData();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.detail || 'Moderation action failed.',
      });
    }
  };

  const handleCommunityAction = async (commId, actionType, commName) => {
    const reason = window.prompt(
      `Enter mandatory reason for '${actionType.replace('_', ' ')}' on "${commName}":`
    );
    if (!reason || reason.trim().length < 5) return;

    try {
      await apiClient.post(`/platform/communities/${commId}/moderate`, {
        action_type: actionType,
        reason: reason.trim(),
      });
      setFeedback({
        type: 'success',
        text: `Community action '${actionType}' applied.`,
      });
      await loadSectionData();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.detail || 'Community action failed.',
      });
    }
  };

  const handleGenderDecision = async (reqId, decision) => {
    const notes = window.prompt(
      `Enter notes for ${decision} this gender correction:`
    );
    if (!notes || notes.trim().length < 3) return;

    try {
      await apiClient.patch(`/platform/gender-corrections/${reqId}`, {
        decision,
        review_notes: notes.trim(),
      });
      setFeedback({
        type: 'success',
        text: `Gender correction request ${decision}.`,
      });
      await loadSectionData();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.detail || 'Failed to update request.',
      });
    }
  };

  const handleUpdatePlanPrice = async (plan) => {
    const currentInr =
      plan.price_paise !== null ? String(plan.price_paise / 100) : '';
    const input = window.prompt(
      `Enter price in INR (₹) for "${plan.name}" (e.g. 149 for ₹149):`,
      currentInr
    );
    if (input === null) return;
    const parsed = Number(input.trim());
    if (Number.isNaN(parsed) || parsed < 0) {
      setFeedback({
        type: 'error',
        text: 'Please enter a valid non-negative number.',
      });
      return;
    }

    try {
      await apiClient.patch(`/platform/billing/plans/${plan.id}`, {
        price_paise: Math.round(parsed * 100),
      });
      setFeedback({
        type: 'success',
        text: `Updated price for "${plan.name}" to ₹${parsed}.`,
      });
      await loadSectionData();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.detail || 'Could not update plan price.',
      });
    }
  };

  const handleTogglePlanActive = async (plan) => {
    try {
      await apiClient.patch(`/platform/billing/plans/${plan.id}`, {
        is_active: !plan.is_active,
      });
      setFeedback({
        type: 'success',
        text: `Plan "${plan.name}" ${!plan.is_active ? 'activated' : 'paused'}.`,
      });
      await loadSectionData();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.detail || 'Could not update plan status.',
      });
    }
  };

  const handleLinkRazorpayPlan = async (plan) => {
    const input = window.prompt(
      `Enter Razorpay Plan ID (e.g. plan_Q1a2b3c4d5) for auto-renewals on "${plan.name}", or leave empty to clear:`,
      plan.razorpay_plan_id || ''
    );
    if (input === null) return;

    try {
      await apiClient.patch(`/platform/billing/plans/${plan.id}`, {
        razorpay_plan_id: input.trim(),
      });
      setFeedback({
        type: 'success',
        text: input.trim()
          ? `Linked Razorpay auto-renewal plan '${input.trim()}' to "${plan.name}".`
          : `Cleared Razorpay Plan ID for "${plan.name}".`,
      });
      await loadSectionData();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.detail || 'Could not update Razorpay Plan ID.',
      });
    }
  };

  const handleRefundPayment = async (pay) => {
    const reason = window.prompt(
      `Enter mandatory refund reason for ${pay.user_email} (${pay.plan_name}):`
    );
    if (!reason || reason.trim().length < 5) return;

    try {
      await apiClient.post(`/platform/billing/payments/${pay.id}/refund`, {
        reason: reason.trim(),
        revoke_subscription: true,
      });
      setFeedback({
        type: 'success',
        text: 'Payment refunded and subscription bonus slots reverted.',
      });
      await loadSectionData();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.detail || 'Refund failed.',
      });
    }
  };

  const handleCreatePlan = async (e) => {
    e.preventDefault();
    try {
      const pricePaise =
        newPlan.price_inr.trim() !== ''
          ? Math.round(Number(newPlan.price_inr) * 100)
          : null;

      await apiClient.post('/platform/billing/plans', {
        code: newPlan.code.trim(),
        name: newPlan.name.trim(),
        description: newPlan.description.trim() || null,
        entitlement_type: newPlan.entitlement_type,
        extra_creator_slots: Number(newPlan.extra_creator_slots) || 0,
        extra_joiner_slots: Number(newPlan.extra_joiner_slots) || 0,
        billing_interval: newPlan.billing_interval,
        price_paise: pricePaise,
      });
      setNewPlan({
        code: '',
        name: '',
        description: '',
        entitlement_type: 'joiner_slots',
        extra_creator_slots: 0,
        extra_joiner_slots: 6,
        billing_interval: 'monthly',
        price_inr: '',
      });
      setFeedback({ type: 'success', text: 'New subscription plan created.' });
      await loadSectionData();
    } catch (err) {
      const detail = err.response?.data?.detail;
      setFeedback({
        type: 'error',
        text: Array.isArray(detail)
          ? detail[0]?.msg
          : detail || 'Failed to create plan.',
      });
    }
  };

  const handleAssignStaff = async (e) => {
    e.preventDefault();
    try {
      const res = await apiClient.post('/platform/staff/assign', {
        email: staffEmail.trim(),
        role_code: staffRoleCode,
      });
      setStaffEmail('');
      setFeedback({ type: 'success', text: res.data.message });
      await loadSectionData();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.detail || 'Could not assign role.',
      });
    }
  };

  const handleRevokeStaff = async (userId, roleCode) => {
    if (!window.confirm(`Revoke '${roleCode}' from this staff member?`)) return;
    try {
      const res = await apiClient.delete(
        `/platform/staff/${userId}/roles/${roleCode}`
      );
      setFeedback({ type: 'success', text: res.data.message });
      await loadSectionData();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.detail || 'Could not revoke role.',
      });
    }
  };

  return (
    <div className="space-y-6">
      {feedback.text && (
        <div
          className={`rounded-xl border p-3.5 text-sm ${
            feedback.type === 'error'
              ? 'border-terracotta bg-terracotta/10 text-terracotta-dark'
              : 'border-sage-olive/50 bg-sage-olive/15 text-deep-jamun'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* 1. OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-terracotta">
              Company Operations
            </p>
            <h1 className="font-display text-3xl font-semibold text-deep-jamun mt-1">
              Platform Control Overview
            </h1>
          </div>

          {loading || !overview ? (
            <div className="h-48 rounded-xl border border-sandstone bg-surface/60 animate-pulse" />
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              <Card className="space-y-1.5">
                <span className="text-xs uppercase tracking-wider text-coffee-brown">
                  Registered Users
                </span>
                <p className="font-display text-3xl font-semibold text-deep-jamun">
                  {overview.total_users}
                </p>
                <p className="text-xs text-coffee-brown">
                  {overview.active_users} active • {overview.suspended_users}{' '}
                  suspended
                </p>
              </Card>

              <Card className="space-y-1.5">
                <span className="text-xs uppercase tracking-wider text-coffee-brown">
                  Communities
                </span>
                <p className="font-display text-3xl font-semibold text-deep-jamun">
                  {overview.total_communities}
                </p>
                <p className="text-xs text-coffee-brown">
                  {overview.active_communities} active •{' '}
                  {overview.restricted_or_suspended_communities}{' '}
                  restricted/suspended
                </p>
              </Card>

              <Card className="space-y-1.5 border-terracotta/40">
                <span className="text-xs uppercase tracking-wider text-terracotta font-semibold">
                  Pending Safety Reports
                </span>
                <p className="font-display text-3xl font-semibold text-terracotta-dark">
                  {overview.pending_platform_reports}
                </p>
                <p className="text-xs text-coffee-brown">
                  Includes escalated &amp; community-owner reports
                </p>
              </Card>

              <Card className="space-y-1.5">
                <span className="text-xs uppercase tracking-wider text-coffee-brown">
                  Pending Appeals
                </span>
                <p className="font-display text-3xl font-semibold text-deep-jamun">
                  {overview.pending_appeals}
                </p>
                <p className="text-xs text-coffee-brown">
                  Awaiting independent staff review
                </p>
              </Card>

              <Card className="space-y-1.5">
                <span className="text-xs uppercase tracking-wider text-coffee-brown">
                  Gender Correction Requests
                </span>
                <p className="font-display text-3xl font-semibold text-deep-jamun">
                  {overview.pending_gender_corrections}
                </p>
                <p className="text-xs text-coffee-brown">
                  Controlled profile verification queue
                </p>
              </Card>
            </div>
          )}
        </div>
      )}

      {/* 1B. PLATFORM INTELLIGENCE (PANDAS & NUMPY ANALYTICS) */}
      {activeTab === 'analytics' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-terracotta">
                Pandas &amp; NumPy Intelligence
              </p>
              <h1 className="font-display text-3xl font-semibold text-deep-jamun mt-1">
                Platform Growth, Cities &amp; Safety SLA
              </h1>
            </div>
            <select
              value={analyticsDays}
              onChange={(e) => setAnalyticsDays(Number(e.target.value))}
              className="rounded-lg border border-sandstone bg-surface px-3.5 py-2 text-sm text-deep-jamun focus:border-terracotta focus:outline-none"
            >
              <option value={7}>Last 7 days</option>
              <option value={14}>Last 14 days</option>
              <option value={30}>Last 30 days</option>
              <option value={90}>Last 90 days</option>
            </select>
          </div>

          {loading || !platformAnalytics ? (
            <div className="h-64 rounded-xl border border-sandstone bg-surface/60 animate-pulse" />
          ) : (
            <>
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                <Card className="space-y-1">
                  <span className="text-xs uppercase tracking-wider text-coffee-brown">
                    Creators vs. Joiners
                  </span>
                  <p className="font-display text-2xl font-semibold text-deep-jamun">
                    {platformAnalytics.overview.community_creators} /{' '}
                    {platformAnalytics.overview.joiner_only_users}
                  </p>
                  <p className="text-xs text-coffee-brown">
                    Creators vs. joiner-only accounts
                  </p>
                </Card>

                <Card className="space-y-1">
                  <span className="text-xs uppercase tracking-wider text-coffee-brown">
                    Help Request Conversion
                  </span>
                  <p className="font-display text-2xl font-semibold text-sage-olive">
                    {platformAnalytics.help_request_funnel.acceptance_rate_pct}%
                  </p>
                  <p className="text-xs text-coffee-brown">
                    {platformAnalytics.help_request_funnel.accepted} accepted of{' '}
                    {platformAnalytics.help_request_funnel.total_sent} sent
                  </p>
                </Card>

                <Card className="space-y-1">
                  <span className="text-xs uppercase tracking-wider text-coffee-brown">
                    Safety Resolution SLA
                  </span>
                  <p className="font-display text-2xl font-semibold text-deep-jamun">
                    {platformAnalytics.safety_metrics.median_resolution_hours}h
                  </p>
                  <p className="text-xs text-coffee-brown">
                    Median (P90:{' '}
                    {platformAnalytics.safety_metrics.p90_resolution_hours}h)
                  </p>
                </Card>

                <Card className="space-y-1">
                  <span className="text-xs uppercase tracking-wider text-coffee-brown">
                    Captured Revenue
                  </span>
                  <p className="font-display text-2xl font-semibold text-terracotta">
                    ₹
                    {(
                      platformAnalytics.overview
                        .total_captured_revenue_paise / 100
                    ).toFixed(2)}
                  </p>
                  <p className="text-xs text-coffee-brown">
                    {platformAnalytics.overview.active_subscriptions} active
                    passes
                  </p>
                </Card>
              </div>

              <div className="grid gap-6 md:grid-cols-2">
                <Card className="space-y-4">
                  <h2 className="font-display text-xl font-semibold text-deep-jamun border-b border-sandstone pb-2.5">
                    Top Cities
                  </h2>
                  {platformAnalytics.top_cities.length === 0 ? (
                    <p className="text-xs text-coffee-brown">No city data yet.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {platformAnalytics.top_cities.map((c) => {
                        const maxCity = Math.max(
                          1,
                          platformAnalytics.top_cities[0].user_count
                        );
                        const pct = Math.round((c.user_count / maxCity) * 100);
                        return (
                          <div key={c.city} className="space-y-1 text-xs">
                            <div className="flex justify-between font-medium text-deep-jamun">
                              <span>{c.city}</span>
                              <span>{c.user_count} members</span>
                            </div>
                            <div className="h-2 w-full rounded-full bg-old-paper overflow-hidden">
                              <div
                                className="h-full rounded-full bg-terracotta"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </Card>

                <Card className="space-y-4">
                  <h2 className="font-display text-xl font-semibold text-deep-jamun border-b border-sandstone pb-2.5">
                    Top Preferred Languages
                  </h2>
                  {platformAnalytics.top_languages.length === 0 ? (
                    <p className="text-xs text-coffee-brown">
                      No language data yet.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {platformAnalytics.top_languages.map((l) => {
                        const maxLang = Math.max(
                          1,
                          platformAnalytics.top_languages[0].user_count
                        );
                        const pct = Math.round((l.user_count / maxLang) * 100);
                        return (
                          <div key={l.language} className="space-y-1 text-xs">
                            <div className="flex justify-between font-medium text-deep-jamun">
                              <span>{l.language}</span>
                              <span>{l.user_count} members</span>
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
              </div>

              <div className="grid gap-6 md:grid-cols-2">
                <Card className="space-y-3">
                  <h2 className="font-display text-xl font-semibold text-deep-jamun border-b border-sandstone pb-2.5">
                    Help Request Funnel
                  </h2>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="rounded-lg border border-sandstone bg-old-paper/60 p-3">
                      <p className="text-coffee-brown">Total Sent</p>
                      <p className="font-display text-xl font-semibold text-deep-jamun mt-0.5">
                        {platformAnalytics.help_request_funnel.total_sent}
                      </p>
                    </div>
                    <div className="rounded-lg border border-sandstone bg-old-paper/60 p-3">
                      <p className="text-coffee-brown">Accepted (Chat Opened)</p>
                      <p className="font-display text-xl font-semibold text-sage-olive mt-0.5">
                        {platformAnalytics.help_request_funnel.accepted}
                      </p>
                    </div>
                    <div className="rounded-lg border border-sandstone bg-old-paper/60 p-3">
                      <p className="text-coffee-brown">Pending Review</p>
                      <p className="font-display text-xl font-semibold text-deep-jamun mt-0.5">
                        {platformAnalytics.help_request_funnel.pending}
                      </p>
                    </div>
                    <div className="rounded-lg border border-sandstone bg-old-paper/60 p-3">
                      <p className="text-coffee-brown">Declined</p>
                      <p className="font-display text-xl font-semibold text-terracotta mt-0.5">
                        {platformAnalytics.help_request_funnel.rejected}
                      </p>
                    </div>
                  </div>
                </Card>

                <Card className="space-y-3">
                  <h2 className="font-display text-xl font-semibold text-deep-jamun border-b border-sandstone pb-2.5">
                    Safety Reports by Category
                  </h2>
                  {platformAnalytics.safety_metrics.by_category.length === 0 ? (
                    <p className="text-xs text-coffee-brown">
                      No safety reports filed across the platform.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {platformAnalytics.safety_metrics.by_category.map(
                        (cat) => (
                          <Badge
                            key={cat.category}
                            tone="terracotta"
                            className="capitalize py-1 px-3"
                          >
                            {cat.category.replace('_', ' ')}: {cat.count}
                          </Badge>
                        )
                      )}
                    </div>
                  )}
                </Card>
              </div>
            </>
          )}
        </div>
      )}

      {/* 2. SAFETY REPORTS */}
      {activeTab === 'reports' && (
        <div className="space-y-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-terracotta">
              Independent Safety Queue
            </p>
            <h1 className="font-display text-3xl font-semibold text-deep-jamun mt-1">
              Platform Safety Reports
            </h1>
            <p className="text-sm text-coffee-brown mt-1">
              Complaints against community owners, communities, private
              messages, and escalated issues.
            </p>
          </div>

          {loading ? (
            <div className="h-48 rounded-xl border border-sandstone bg-surface/60 animate-pulse" />
          ) : reports.length === 0 ? (
            <Card className="py-10 text-center text-sm text-coffee-brown">
              No platform-level safety reports found.
            </Card>
          ) : (
            <div className="space-y-4">
              {reports.map((rep) => (
                <Card key={rep.id} className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone="terracotta" className="capitalize">
                          Target: {rep.target_type.replace('_', ' ')}
                        </Badge>
                        <Badge tone="haldi" className="capitalize">
                          {rep.category.replace('_', ' ')}
                        </Badge>
                        {rep.community_name && (
                          <Badge tone="sandstone">
                            Circle: {rep.community_name}
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-coffee-brown">
                        Reported by <strong>{rep.reporter_name}</strong>
                        {rep.target_user_name && (
                          <>
                            {' '}
                            against <strong>{rep.target_user_name}</strong>
                          </>
                        )}{' '}
                        • {new Date(rep.created_at).toLocaleString('en-IN')}
                      </p>
                    </div>
                    <Badge
                      tone={
                        rep.status === 'action_taken'
                          ? 'terracotta'
                          : rep.status === 'dismissed'
                          ? 'sandstone'
                          : 'haldi'
                      }
                      className="capitalize"
                    >
                      {rep.status.replace('_', ' ')}
                    </Badge>
                  </div>

                  <p className="rounded-lg border border-sandstone bg-old-paper/60 p-3 text-sm text-deep-jamun">
                    {rep.description}
                  </p>

                  {rep.resolution_notes && (
                    <p className="text-xs text-sage-olive font-medium">
                      Resolution: {rep.resolution_notes}
                    </p>
                  )}

                  {['pending', 'under_review', 'escalated'].includes(
                    rep.status
                  ) && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <Button
                        variant="secondary"
                        className="py-1.5 px-3 text-xs"
                        onClick={() =>
                          handleResolveReport(
                            rep.id,
                            'action_taken',
                            'warn_creator'
                          )
                        }
                      >
                        Warn Target
                      </Button>
                      <Button
                        variant="primary"
                        className="py-1.5 px-3 text-xs"
                        onClick={() =>
                          handleResolveReport(
                            rep.id,
                            'action_taken',
                            'revoke_creator'
                          )
                        }
                      >
                        Revoke Creator Rights
                      </Button>
                      <Button
                        variant="primary"
                        className="py-1.5 px-3 text-xs"
                        onClick={() =>
                          handleResolveReport(
                            rep.id,
                            'action_taken',
                            'suspend_user'
                          )
                        }
                      >
                        Suspend User
                      </Button>
                      <Button
                        variant="outline"
                        className="py-1.5 px-3 text-xs"
                        onClick={() => handleResolveReport(rep.id, 'dismissed')}
                      >
                        Dismiss
                      </Button>
                    </div>
                  )}
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 3. APPEALS & DISPUTES */}
      {activeTab === 'appeals' && (
        <div className="space-y-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-terracotta">
              Due Process
            </p>
            <h1 className="font-display text-3xl font-semibold text-deep-jamun mt-1">
              Appeals &amp; Disputes
            </h1>
          </div>

          {loading ? (
            <div className="h-40 rounded-xl border border-sandstone bg-surface/60 animate-pulse" />
          ) : appeals.length === 0 ? (
            <Card className="py-10 text-center text-sm text-coffee-brown">
              No appeals submitted yet.
            </Card>
          ) : (
            <div className="space-y-4">
              {appeals.map((ap) => (
                <Card key={ap.id} className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-semibold text-deep-jamun">
                        {ap.appellant_name} • Appealing{' '}
                        <span className="text-terracotta">
                          {ap.action_type.replace('_', ' ')}
                        </span>
                      </p>
                      <p className="text-xs text-coffee-brown">
                        Original reason: {ap.action_reason}
                      </p>
                    </div>
                    <Badge
                      tone={
                        ap.status === 'approved'
                          ? 'sage'
                          : ap.status === 'rejected'
                          ? 'terracotta'
                          : 'haldi'
                      }
                      className="capitalize"
                    >
                      {ap.status}
                    </Badge>
                  </div>

                  <p className="rounded-lg border border-sandstone bg-old-paper/60 p-3 text-sm text-deep-jamun">
                    Appellant statement: &ldquo;{ap.reason}&rdquo;
                  </p>

                  {ap.status === 'pending' && (
                    <div className="flex items-center gap-2">
                      <Button
                        variant="sage"
                        className="py-1.5 px-3.5 text-xs"
                        onClick={() => handleReviewAppeal(ap.id, 'approved')}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Approve &amp; Restore Access
                      </Button>
                      <Button
                        variant="outline"
                        className="py-1.5 px-3.5 text-xs"
                        onClick={() => handleReviewAppeal(ap.id, 'rejected')}
                      >
                        Reject Appeal
                      </Button>
                    </div>
                  )}
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 4. USERS & CREATORS */}
      {activeTab === 'users' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-terracotta">
                Member &amp; Creator Governance
              </p>
              <h1 className="font-display text-3xl font-semibold text-deep-jamun mt-1">
                Users &amp; Community Creators
              </h1>
            </div>
            <div className="w-full sm:w-72">
              <Input
                placeholder="Search name, email, or city..."
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
              />
            </div>
          </div>

          {loading ? (
            <div className="h-48 rounded-xl border border-sandstone bg-surface/60 animate-pulse" />
          ) : (
            <div className="space-y-3">
              {users.map((u) => (
                <Card
                  key={u.id}
                  padding="p-4"
                  className="flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-deep-jamun">
                        {u.full_name}
                      </span>
                      <span className="text-xs text-coffee-brown">
                        ({u.email})
                      </span>
                      <Badge
                        tone={u.status === 'active' ? 'sage' : 'terracotta'}
                        className="capitalize"
                      >
                        {u.status}
                      </Badge>
                      {!u.can_create_communities && (
                        <Badge tone="terracotta">Creator Revoked</Badge>
                      )}
                      {u.platform_roles.map((r) => (
                        <Badge key={r} tone="haldi">
                          {r}
                        </Badge>
                      ))}
                    </div>
                    <p className="text-xs text-coffee-brown">
                      {u.city} • {u.preferred_language} • Owns{' '}
                      {u.owned_communities_count}/{u.max_created_communities}{' '}
                      communities • Join limit: {u.max_joined_communities}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {u.can_create_communities ? (
                      <Button
                        variant="outline"
                        className="py-1.5 px-3 text-xs"
                        onClick={() =>
                          handleUserAction(u.id, 'revoke_creator', u.full_name)
                        }
                      >
                        <ShieldAlert className="h-3.5 w-3.5 text-terracotta" />
                        Revoke Creator
                      </Button>
                    ) : (
                      <Button
                        variant="outline"
                        className="py-1.5 px-3 text-xs"
                        onClick={() =>
                          handleUserAction(u.id, 'restore_creator', u.full_name)
                        }
                      >
                        <UserCheck className="h-3.5 w-3.5 text-sage-olive" />
                        Restore Creator
                      </Button>
                    )}

                    {u.status === 'active' ? (
                      <Button
                        variant="primary"
                        className="py-1.5 px-3 text-xs"
                        onClick={() =>
                          handleUserAction(u.id, 'suspend_user', u.full_name)
                        }
                      >
                        <UserX className="h-3.5 w-3.5" />
                        Suspend User
                      </Button>
                    ) : (
                      <Button
                        variant="sage"
                        className="py-1.5 px-3 text-xs"
                        onClick={() =>
                          handleUserAction(u.id, 'unsuspend_user', u.full_name)
                        }
                      >
                        Unsuspend
                      </Button>
                    )}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 5. COMMUNITIES */}
      {activeTab === 'communities' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-terracotta">
                Circle Oversight
              </p>
              <h1 className="font-display text-3xl font-semibold text-deep-jamun mt-1">
                All Platform Communities
              </h1>
            </div>
            <div className="w-full sm:w-72">
              <Input
                placeholder="Search community, city, or category..."
                value={commSearch}
                onChange={(e) => setCommSearch(e.target.value)}
              />
            </div>
          </div>

          {loading ? (
            <div className="h-48 rounded-xl border border-sandstone bg-surface/60 animate-pulse" />
          ) : (
            <div className="space-y-3">
              {communities.map((c) => (
                <Card
                  key={c.id}
                  padding="p-4"
                  className="flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-lg font-semibold text-deep-jamun">
                        {c.name}
                      </span>
                      <Badge
                        tone={c.status === 'active' ? 'sage' : 'terracotta'}
                        className="capitalize"
                      >
                        {c.status}
                      </Badge>
                      <Badge tone="sandstone">{c.city}</Badge>
                    </div>
                    <p className="text-xs text-coffee-brown">
                      Owner: <strong>{c.owner_name}</strong> ({c.owner_email}) •{' '}
                      {c.member_count} members • {c.visibility}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {c.status === 'active' ? (
                      <>
                        <Button
                          variant="outline"
                          className="py-1.5 px-3 text-xs"
                          onClick={() =>
                            handleCommunityAction(
                              c.id,
                              'restrict_community',
                              c.name
                            )
                          }
                        >
                          Restrict
                        </Button>
                        <Button
                          variant="primary"
                          className="py-1.5 px-3 text-xs"
                          onClick={() =>
                            handleCommunityAction(
                              c.id,
                              'suspend_community',
                              c.name
                            )
                          }
                        >
                          <Ban className="h-3.5 w-3.5" />
                          Suspend
                        </Button>
                      </>
                    ) : (
                      <Button
                        variant="sage"
                        className="py-1.5 px-3 text-xs"
                        onClick={() =>
                          handleCommunityAction(
                            c.id,
                            'restore_community',
                            c.name
                          )
                        }
                      >
                        Restore Active
                      </Button>
                    )}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 6. GENDER CORRECTIONS */}
      {activeTab === 'gender' && (
        <div className="space-y-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-terracotta">
              Controlled Verification
            </p>
            <h1 className="font-display text-3xl font-semibold text-deep-jamun mt-1">
              Pending Gender Correction Requests
            </h1>
          </div>

          {loading ? (
            <div className="h-40 rounded-xl border border-sandstone bg-surface/60 animate-pulse" />
          ) : genderRequests.length === 0 ? (
            <Card className="py-10 text-center text-sm text-coffee-brown">
              No pending gender correction requests.
            </Card>
          ) : (
            <div className="space-y-3">
              {genderRequests.map((req) => (
                <Card
                  key={req.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <p className="font-semibold text-deep-jamun">
                      {req.user_name} ({req.user_email})
                    </p>
                    <p className="text-xs text-coffee-brown">
                      Change requested: <strong>{req.current_gender}</strong> →{' '}
                      <strong className="text-terracotta">
                        {req.requested_gender}
                      </strong>
                    </p>
                    <p className="text-xs text-deep-jamun italic">
                      &ldquo;{req.reason}&rdquo;
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      variant="sage"
                      className="py-1.5 px-3 text-xs"
                      onClick={() => handleGenderDecision(req.id, 'approved')}
                    >
                      Approve
                    </Button>
                    <Button
                      variant="outline"
                      className="py-1.5 px-3 text-xs"
                      onClick={() => handleGenderDecision(req.id, 'rejected')}
                    >
                      Reject
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 7. SUBSCRIPTION PLANS & PRICING */}
      {activeTab === 'plans' && (
        <div className="space-y-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-terracotta">
              Monetization &amp; Entitlements
            </p>
            <h1 className="font-display text-3xl font-semibold text-deep-jamun mt-1">
              Subscription Plans &amp; Pricing
            </h1>
            <p className="text-sm text-coffee-brown mt-1">
              Configure add-on tiers and set INR prices when you are ready to
              enable live billing.
            </p>
          </div>

          <div className="space-y-3">
            {plans.map((p) => (
              <Card
                key={p.id}
                padding="p-4"
                className="flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-lg font-semibold text-deep-jamun">
                      {p.name}
                    </span>
                    <Badge tone="sandstone" className="font-mono text-[11px]">
                      {p.code}
                    </Badge>
                    <Badge tone={p.is_active ? 'sage' : 'terracotta'}>
                      {p.is_active ? 'Active' : 'Inactive'}
                    </Badge>
                  </div>
                  <p className="text-xs text-coffee-brown">
                    +{p.extra_creator_slots} creator slots • +
                    {p.extra_joiner_slots} joiner slots • {p.billing_interval} •{' '}
                    <strong className="text-deep-jamun">
                      {p.price_paise !== null
                        ? `₹${(p.price_paise / 100).toFixed(2)}`
                        : 'Price TBD'}
                    </strong>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Button
                    variant="outline"
                    className="py-1.5 px-3 text-xs"
                    onClick={() => handleUpdatePlanPrice(p)}
                  >
                    <IndianRupee className="h-3.5 w-3.5 text-terracotta" />
                    Set Price
                    <Button
                    variant="outline"
                    className="py-1.5 px-3 text-xs"
                    onClick={() => handleLinkRazorpayPlan(p)}
                  >
                    <Link2 className="h-3.5 w-3.5 text-sage-olive" />
                    {p.razorpay_plan_id ? `RZP: ${p.razorpay_plan_id}` : 'Link Razorpay Plan'}
                  </Button>
                  </Button>
                  <Button
                    variant="ghost"
                    className="py-1.5 px-3 text-xs"
                    onClick={() => handleTogglePlanActive(p)}
                  >
                    {p.is_active ? 'Deactivate' : 'Activate'}
                  </Button>
                </div>
              </Card>
            ))}
          </div>

          <Card className="space-y-4">
            <h2 className="font-display text-xl font-semibold text-deep-jamun">
              Create New Add-on Plan
            </h2>
            <form onSubmit={handleCreatePlan} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Unique Plan Code"
                  placeholder="e.g. creator_pro_yearly"
                  value={newPlan.code}
                  onChange={(e) =>
                    setNewPlan({ ...newPlan, code: e.target.value })
                  }
                  required
                />
                <Input
                  label="Display Name"
                  placeholder="e.g. Community Steward Pro (Yearly)"
                  value={newPlan.name}
                  onChange={(e) =>
                    setNewPlan({ ...newPlan, name: e.target.value })
                  }
                  required
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-4">
                <div className="space-y-1.5">
                  <label className="block text-sm font-medium text-deep-jamun">
                    Pass Type
                  </label>
                  <select
                    value={newPlan.entitlement_type}
                    onChange={(e) =>
                      setNewPlan({
                        ...newPlan,
                        entitlement_type: e.target.value,
                      })
                    }
                    className="w-full rounded-lg border border-sandstone bg-surface px-3 py-2.5 text-sm text-deep-jamun"
                  >
                    <option value="joiner_slots">Joiner Slots</option>
                    <option value="creator_slots">Creator Slots</option>
                    <option value="bundle">Combined Bundle</option>
                  </select>
                </div>

                <Input
                  label="Extra Creator Slots"
                  type="number"
                  min={0}
                  value={newPlan.extra_creator_slots}
                  onChange={(e) =>
                    setNewPlan({
                      ...newPlan,
                      extra_creator_slots: e.target.value,
                    })
                  }
                />

                <Input
                  label="Extra Joiner Slots"
                  type="number"
                  min={0}
                  value={newPlan.extra_joiner_slots}
                  onChange={(e) =>
                    setNewPlan({
                      ...newPlan,
                      extra_joiner_slots: e.target.value,
                    })
                  }
                />

                <Input
                  label="Price INR (optional)"
                  type="number"
                  min={0}
                  placeholder="Leave blank if TBD"
                  value={newPlan.price_inr}
                  onChange={(e) =>
                    setNewPlan({ ...newPlan, price_inr: e.target.value })
                  }
                />
              </div>

              <Button type="submit" variant="primary">
                <PlusCircle className="h-4 w-4" />
                Create Plan
              </Button>
            </form>
          </Card>
        </div>
      )}

      {/* 8. PAYMENTS LEDGER */}
      {activeTab === 'payments' && (
        <div className="space-y-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-terracotta">
              Transaction Monitoring
            </p>
            <h1 className="font-display text-3xl font-semibold text-deep-jamun mt-1">
              Platform Payments Ledger
            </h1>
          </div>

          {loading ? (
            <div className="h-48 rounded-xl border border-sandstone bg-surface/60 animate-pulse" />
          ) : payments.length === 0 ? (
            <Card className="py-10 text-center text-sm text-coffee-brown">
              No payment transactions recorded yet.
            </Card>
          ) : (
            <div className="space-y-2.5">
              {payments.map((pay) => (
                <Card
                  key={pay.id}
                  padding="p-4"
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-0.5">
                    <p className="font-semibold text-deep-jamun">
                      {pay.plan_name || 'Plan'} •{' '}
                      <span className="font-normal text-coffee-brown">
                        {pay.user_email}
                      </span>
                    </p>
                    <p className="font-mono text-[11px] text-dusty-stone">
                      Order: {pay.provider_order_id} • Gateway: {pay.provider}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-semibold text-deep-jamun">
                      {pay.amount_paise !== null
                        ? `₹${(pay.amount_paise / 100).toFixed(2)}`
                        : 'Sandbox'}
                    </span>
                    <Badge
                      tone={
                        pay.status === 'captured'
                          ? 'sage'
                          : pay.status === 'failed'
                          ? 'terracotta'
                          : 'haldi'
                      }
                      className="capitalize"
                    >
                      {pay.status}
                    </Badge>
                    {pay.status === 'captured' && (
                      <Button
                        variant="outline"
                        className="py-1 px-2.5 text-xs border-terracotta text-terracotta-dark"
                        onClick={() => handleRefundPayment(pay)}
                      >
                        <RotateCcw className="h-3 w-3" />
                        Refund
                      </Button>
                    )}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 9. PLATFORM STAFF (RBAC) */}
      {activeTab === 'staff' && (
        <div className="space-y-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-terracotta">
              Role-Based Access Control
            </p>
            <h1 className="font-display text-3xl font-semibold text-deep-jamun mt-1">
              Platform Staff &amp; Role Assignments
            </h1>
          </div>

          <Card className="space-y-4">
            <h2 className="font-display text-xl font-semibold text-deep-jamun">
              Assign Staff Role
            </h2>
            <form
              onSubmit={handleAssignStaff}
              className="grid gap-4 sm:grid-cols-3 items-end"
            >
              <Input
                label="Registered Staff Email"
                type="email"
                placeholder="staff@raahi.in"
                value={staffEmail}
                onChange={(e) => setStaffEmail(e.target.value)}
                required
              />
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-deep-jamun">
                  Platform Role
                </label>
                <select
                  value={staffRoleCode}
                  onChange={(e) => setStaffRoleCode(e.target.value)}
                  className="w-full rounded-lg border border-sandstone bg-surface px-3.5 py-2.5 text-sm text-deep-jamun focus:border-terracotta focus:outline-none"
                >
                  {rolesList.map((r) => (
                    <option key={r.id} value={r.code}>
                      {r.name} ({r.code})
                    </option>
                  ))}
                </select>
              </div>
              <Button type="submit" variant="primary">
                <KeyRound className="h-4 w-4" />
                Grant Role
              </Button>
            </form>
          </Card>

          <div className="space-y-3">
            {staffList.map((st) => (
              <Card
                key={st.id}
                padding="p-4"
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <p className="font-semibold text-deep-jamun">
                    {st.full_name} ({st.email})
                  </p>
                  <div className="flex flex-wrap gap-1.5 mt-1">
                    {st.platform_roles.map((r) => (
                      <Badge key={r} tone="haldi">
                        {r}
                      </Badge>
                    ))}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {st.platform_roles.map((r) => (
                    <Button
                      key={r}
                      variant="outline"
                      className="py-1 px-2.5 text-xs"
                      onClick={() => handleRevokeStaff(st.id, r)}
                    >
                      <Trash2 className="h-3 w-3 text-terracotta" />
                      Remove {r}
                    </Button>
                  ))}
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* 10. IMMUTABLE AUDIT LOGS */}
      {activeTab === 'audit' && (
        <div className="space-y-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-terracotta">
              Accountability Trail
            </p>
            <h1 className="font-display text-3xl font-semibold text-deep-jamun mt-1">
              Immutable Platform Audit Logs
            </h1>
          </div>

          {loading ? (
            <div className="h-48 rounded-xl border border-sandstone bg-surface/60 animate-pulse" />
          ) : auditLogs.length === 0 ? (
            <Card className="py-10 text-center text-sm text-coffee-brown">
              No administrative actions recorded yet.
            </Card>
          ) : (
            <div className="space-y-2.5">
              {auditLogs.map((log) => (
                <Card key={log.id} padding="p-4" className="text-xs space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-deep-jamun">
                        {log.actor_name}
                      </span>
                      <Badge tone="haldi">{log.actor_role}</Badge>
                      <Badge tone="terracotta">{log.action}</Badge>
                      <span className="text-coffee-brown">
                        Target: {log.resource_type} (
                        {log.resource_id.slice(0, 8)}…)
                      </span>
                    </div>
                    <span className="text-dusty-stone">
                      {new Date(log.created_at).toLocaleString('en-IN')}
                    </span>
                  </div>
                  {log.details && (
                    <p className="text-coffee-brown font-mono text-[11px]">
                      {JSON.stringify(log.details)}
                    </p>
                  )}
                </Card>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}