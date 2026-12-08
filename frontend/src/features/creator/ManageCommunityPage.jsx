import { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  X,
  UserCheck,
  Archive,
  Users,
} from 'lucide-react';
import apiClient from '../../api/client';
import Card from '../../components/ui/Card';
import Input from '../../components/ui/Input';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';

export default function ManageCommunityPage() {
  const { communityId } = useParams();
  const navigate = useNavigate();

  const [community, setCommunity] = useState(null);
  const [pendingRequests, setPendingRequests] = useState([]);
  const [activeMembers, setActiveMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const [editForm, setEditForm] = useState({
    name: '',
    description: '',
    city: '',
    primary_language: '',
    category: '',
    visibility: 'public',
    rules_text: '',
  });
  const [saving, setSaving] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [commRes, pendingRes, activeRes] = await Promise.all([
        apiClient.get(`/communities/${communityId}`),
        apiClient.get(`/communities/${communityId}/members`, {
          params: { status_filter: 'pending' },
        }),
        apiClient.get(`/communities/${communityId}/members`, {
          params: { status_filter: 'active' },
        }),
      ]);
      const c = commRes.data;
      setCommunity(c);
      setEditForm({
        name: c.name,
        description: c.description,
        city: c.city,
        primary_language: c.primary_language,
        category: c.category,
        visibility: c.visibility,
        rules_text: c.rules_text || '',
      });
      setPendingRequests(pendingRes.data);
      setActiveMembers(activeRes.data);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.detail || 'Could not load community details.',
      });
    } finally {
      setLoading(false);
    }
  }, [communityId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSaveDetails = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFeedback({ type: '', text: '' });
    try {
      await apiClient.patch(`/communities/${communityId}`, editForm);
      setFeedback({ type: 'success', text: 'Community details updated.' });
      await loadAll();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.detail || 'Failed to update community.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDecision = async (memberRecordId, decision) => {
    setFeedback({ type: '', text: '' });
    try {
      const res = await apiClient.post(
        `/communities/${communityId}/requests/${memberRecordId}/decision`,
        { decision }
      );
      setFeedback({ type: 'success', text: res.data.message });
      await loadAll();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.detail || 'Action failed.',
      });
    }
  };

  const handleTransferOwnership = async (newOwnerUserId, memberName) => {
    const confirmed = window.confirm(
      `Transfer full ownership of "${community.name}" to ${memberName}? You will no longer be the owner.`
    );
    if (!confirmed) return;

    try {
      await apiClient.post(`/communities/${communityId}/transfer-ownership`, {
        new_owner_user_id: newOwnerUserId,
      });
      navigate('/creator');
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.detail || 'Ownership transfer failed.',
      });
    }
  };

  const handleArchive = async () => {
    const confirmed = window.confirm(
      `Archive "${community.name}"? This will free up 1 of your 4 creator slots.`
    );
    if (!confirmed) return;

    try {
      await apiClient.post(`/communities/${communityId}/archive`);
      navigate('/creator');
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.detail || 'Failed to archive community.',
      });
    }
  };

  if (loading) {
    return (
      <div className="h-64 rounded-xl border border-sandstone bg-surface/60 animate-pulse" />
    );
  }

  if (!community) {
    return (
      <Card>
        <p className="text-sm text-terracotta-dark">{feedback.text || 'Not found.'}</p>
      </Card>
    );
  }

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <Link
          to="/creator"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-coffee-brown hover:text-deep-jamun"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Creator Overview
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-display text-3xl font-semibold text-deep-jamun">
            Manage: {community.name}
          </h1>
          <div className="flex items-center gap-2">
            <Badge tone="terracotta">{community.city}</Badge>
            <Badge tone="sage">{community.active_member_count} members</Badge>
          </div>
        </div>
      </div>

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

      {/* Pending Join Requests Queue */}
      <Card className="space-y-4">
        <div className="flex items-center justify-between border-b border-sandstone pb-3">
          <div>
            <h2 className="font-display text-xl font-semibold text-deep-jamun">
              Pending Join Requests
            </h2>
            <p className="text-xs text-coffee-brown">
              Review members requesting access to this circle.
            </p>
          </div>
          <Badge tone="haldi">{pendingRequests.length} Pending</Badge>
        </div>

        {pendingRequests.length === 0 ? (
          <p className="text-sm text-coffee-brown py-2">
            No pending join requests right now.
          </p>
        ) : (
          <div className="space-y-3">
            {pendingRequests.map((req) => (
              <div
                key={req.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-lg border border-sandstone bg-old-paper/60 p-4"
              >
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-deep-jamun">
                    {req.full_name}{' '}
                    <span className="font-normal text-xs text-coffee-brown">
                      • {req.city} • {req.preferred_language}
                    </span>
                  </p>
                  {req.join_note && (
                    <p className="text-xs text-coffee-brown italic">
                      &ldquo;{req.join_note}&rdquo;
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    variant="sage"
                    className="py-1.5 px-3 text-xs"
                    onClick={() => handleDecision(req.id, 'approve')}
                  >
                    <Check className="h-3.5 w-3.5" />
                    Approve
                  </Button>
                  <Button
                    variant="outline"
                    className="py-1.5 px-3 text-xs"
                    onClick={() => handleDecision(req.id, 'reject')}
                  >
                    <X className="h-3.5 w-3.5" />
                    Reject
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Edit Community Settings & Rules */}
      <Card className="space-y-4">
        <h2 className="font-display text-xl font-semibold text-deep-jamun border-b border-sandstone pb-3">
          Community Settings &amp; Rules
        </h2>

        <form onSubmit={handleSaveDetails} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              id="edit-name"
              label="Community Name"
              value={editForm.name}
              onChange={(e) =>
                setEditForm({ ...editForm, name: e.target.value })
              }
              required
            />
            <Input
              id="edit-category"
              label="Category"
              value={editForm.category}
              onChange={(e) =>
                setEditForm({ ...editForm, category: e.target.value })
              }
              required
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              id="edit-city"
              label="City"
              value={editForm.city}
              onChange={(e) =>
                setEditForm({ ...editForm, city: e.target.value })
              }
              required
            />
            <Input
              id="edit-lang"
              label="Primary Language"
              value={editForm.primary_language}
              onChange={(e) =>
                setEditForm({ ...editForm, primary_language: e.target.value })
              }
              required
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-deep-jamun">
              Description
            </label>
            <textarea
              rows={3}
              value={editForm.description}
              onChange={(e) =>
                setEditForm({ ...editForm, description: e.target.value })
              }
              required
              className="w-full rounded-lg border border-sandstone bg-surface px-3.5 py-2.5 text-sm text-deep-jamun focus:border-terracotta focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-deep-jamun">
              Community Rules
            </label>
            <textarea
              rows={3}
              value={editForm.rules_text}
              onChange={(e) =>
                setEditForm({ ...editForm, rules_text: e.target.value })
              }
              className="w-full rounded-lg border border-sandstone bg-surface px-3.5 py-2.5 text-sm text-deep-jamun focus:border-terracotta focus:outline-none"
            />
          </div>

          <Button type="submit" variant="primary" disabled={saving}>
            {saving ? 'Saving...' : 'Save Community Changes'}
          </Button>
        </form>
      </Card>

      {/* Active Members & Ownership Transfer */}
      <Card className="space-y-4">
        <div className="flex items-center justify-between border-b border-sandstone pb-3">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-terracotta" />
            <h2 className="font-display text-xl font-semibold text-deep-jamun">
              Active Members ({activeMembers.length})
            </h2>
          </div>
        </div>

        {activeMembers.length === 0 ? (
          <p className="text-sm text-coffee-brown">
            No other members have joined yet. Once members join, you can transfer
            ownership here if needed.
          </p>
        ) : (
          <div className="space-y-2.5">
            {activeMembers.map((m) => (
              <div
                key={m.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-sandstone bg-old-paper/50 px-4 py-3 text-sm"
              >
                <div>
                  <p className="font-medium text-deep-jamun">{m.full_name}</p>
                  <p className="text-xs text-coffee-brown">
                    {m.city} • {m.preferred_language} • Role: {m.role}
                  </p>
                </div>
                <Button
                  variant="outline"
                  className="py-1.5 px-3 text-xs self-start sm:self-auto"
                  onClick={() => handleTransferOwnership(m.user_id, m.full_name)}
                >
                  <UserCheck className="h-3.5 w-3.5 text-terracotta" />
                  Transfer Ownership
                </Button>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Archive Community */}
      <Card className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-terracotta/40">
        <div>
          <h3 className="font-display text-lg font-semibold text-deep-jamun">
            Archive Community
          </h3>
          <p className="text-xs text-coffee-brown">
            Archiving hides this community from discovery and frees 1 of your 4 creator slots.
          </p>
        </div>
        <Button
          variant="outline"
          className="border-terracotta text-terracotta-dark hover:bg-terracotta/10 shrink-0"
          onClick={handleArchive}
        >
          <Archive className="h-4 w-4" />
          Archive Circle
        </Button>
      </Card>
    </div>
  );
}