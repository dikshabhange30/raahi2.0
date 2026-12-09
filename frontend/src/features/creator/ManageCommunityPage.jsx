import { useEffect, useRef, useState, useCallback } from 'react';
import { useParams, useNavigate, useSearchParams, Link } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  X,
  UserCheck,
  Archive,
  Users,
  MessageSquare,
  Settings,
  Camera,
  Trash2,
  ShieldCheck,
} from 'lucide-react';
import apiClient from '../../api/client';
import { getMediaUrl } from '../../utils/media';
import Card from '../../components/ui/Card';
import Input from '../../components/ui/Input';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import CommunityGroupChat from '../../components/chat/CommunityGroupChat';

export default function ManageCommunityPage() {
  const { communityId } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') || 'chat';
  const coverInputRef = useRef(null);

  const [community, setCommunity] = useState(null);
  const [pendingRequests, setPendingRequests] = useState([]);
  const [activeMembers, setActiveMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState({ type: '', text: '' });
  const [uploadingCover, setUploadingCover] = useState(false);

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

  const handleCoverSelected = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFeedback({ type: '', text: '' });
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setFeedback({
        type: 'error',
        text: 'Please choose a JPG, PNG, or WebP cover image.',
      });
      e.target.value = '';
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setFeedback({
        type: 'error',
        text: 'Cover photo must be smaller than 8 MB.',
      });
      e.target.value = '';
      return;
    }

    setUploadingCover(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await apiClient.post(
        `/communities/${communityId}/cover`,
        formData,
        { headers: { 'Content-Type': 'multipart/form-data' } }
      );
      setCommunity(res.data);
      setFeedback({ type: 'success', text: 'Community cover photo updated.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.detail || 'Failed to upload cover photo.',
      });
    } finally {
      setUploadingCover(false);
      e.target.value = '';
    }
  };

  const handleRemoveCover = async () => {
    if (!window.confirm('Remove this community cover photo?')) return;
    setUploadingCover(true);
    setFeedback({ type: '', text: '' });
    try {
      const res = await apiClient.delete(`/communities/${communityId}/cover`);
      setCommunity(res.data);
      setFeedback({ type: 'success', text: 'Community cover photo removed.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.detail || 'Failed to remove cover photo.',
      });
    } finally {
      setUploadingCover(false);
    }
  };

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
        <p className="text-sm text-terracotta-dark">
          {feedback.text || 'Community not found.'}
        </p>
      </Card>
    );
  }

  const coverUrl = getMediaUrl(community.image_url);

  const tabs = [
    { id: 'chat', label: 'Group Chat & Members', icon: MessageSquare },
    { id: 'settings', label: 'Cover Photo & Settings', icon: Settings },
    {
      id: 'requests',
      label: `Join Requests (${pendingRequests.length})`,
      icon: ShieldCheck,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header & Navigation */}
      <div className="space-y-3">
        <Link
          to="/creator"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-coffee-brown hover:text-deep-jamun"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Your Communities
        </Link>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-3xl font-semibold text-deep-jamun">
              {community.name}
            </h1>
            <p className="text-xs text-coffee-brown mt-0.5">
              {community.city} • {community.primary_language} •{' '}
              {community.active_member_count} active members
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {tabs.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setSearchParams({ tab: id })}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  activeTab === id
                    ? 'bg-terracotta text-surface'
                    : 'border border-sandstone bg-surface text-deep-jamun hover:border-terracotta'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            ))}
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

      {/* TAB 1 (DEFAULT): WHATSAPP-STYLE GROUP CHAT & MEMBERS */}
      {activeTab === 'chat' && <CommunityGroupChat community={community} />}

      {/* TAB 2: COVER PHOTO & COMMUNITY SETTINGS */}
      {activeTab === 'settings' && (
        <div className="space-y-6">
          {/* Cover Photo Upload Card */}
          <Card className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-sandstone pb-3">
              <div>
                <h2 className="font-display text-xl font-semibold text-deep-jamun">
                  Community Cover Photo
                </h2>
                <p className="text-xs text-coffee-brown">
                  Upload a JPG, PNG, or WebP banner (up to 8 MB). Automatically
                  cropped to a crisp 1200×400 widescreen cover.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <input
                  ref={coverInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleCoverSelected}
                  className="hidden"
                />
                <Button
                  type="button"
                  variant="primary"
                  className="text-xs py-2 px-3.5"
                  disabled={uploadingCover}
                  onClick={() => coverInputRef.current?.click()}
                >
                  <Camera className="h-3.5 w-3.5" />
                  {uploadingCover
                    ? 'Uploading...'
                    : coverUrl
                    ? 'Change Cover'
                    : 'Upload Cover'}
                </Button>
                {coverUrl && (
                  <Button
                    type="button"
                    variant="outline"
                    className="text-xs py-2 px-3"
                    disabled={uploadingCover}
                    onClick={handleRemoveCover}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-terracotta" />
                    Remove
                  </Button>
                )}
              </div>
            </div>

            <div className="h-44 w-full rounded-xl overflow-hidden border border-sandstone bg-old-paper">
              {coverUrl ? (
                <img
                  src={coverUrl}
                  alt={community.name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="h-full w-full flex flex-col items-center justify-center text-coffee-brown text-xs gap-1">
                  <Camera className="h-6 w-6 text-terracotta/70" />
                  <span>No cover photo uploaded yet</span>
                </div>
              )}
            </div>
          </Card>

          {/* Edit Details & Rules */}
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
                    setEditForm({
                      ...editForm,
                      primary_language: e.target.value,
                    })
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

          {/* Archive Community */}
          <Card className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-terracotta/40">
            <div>
              <h3 className="font-display text-lg font-semibold text-deep-jamun">
                Archive Community
              </h3>
              <p className="text-xs text-coffee-brown">
                Archiving hides this community from discovery and frees 1 of your creator slots.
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
      )}

      {/* TAB 3: JOIN REQUESTS & OWNERSHIP TRANSFER */}
      {activeTab === 'requests' && (
        <div className="space-y-6">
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

          <Card className="space-y-4">
            <div className="flex items-center gap-2 border-b border-sandstone pb-3">
              <Users className="h-5 w-5 text-terracotta" />
              <h2 className="font-display text-xl font-semibold text-deep-jamun">
                Active Members &amp; Ownership Transfer ({activeMembers.length})
              </h2>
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
                      onClick={() =>
                        handleTransferOwnership(m.user_id, m.full_name)
                      }
                    >
                      <UserCheck className="h-3.5 w-3.5 text-terracotta" />
                      Transfer Ownership
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}