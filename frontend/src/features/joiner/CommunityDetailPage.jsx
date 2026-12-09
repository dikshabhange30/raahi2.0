import { useEffect, useState, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  MapPin,
  Languages,
  Users,
  Shield,
  BookOpen,
  PlusCircle,
  Search,
  Settings,
  UserMinus,
  Ban,
  History,
  ArrowLeft,
  HandHelping,
  ShieldBan,
  Flag,
  MessageSquare,
} from 'lucide-react';
import apiClient from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { getMediaUrl } from '../../utils/media';
import Card from '../../components/ui/Card';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import PostCard from '../../components/ui/PostCard';
import CommunityGroupChat from '../../components/chat/CommunityGroupChat';
import ReportModal from '../../components/ui/ReportModal';

const TABS = [
  { id: 'all', label: 'Overview & Feed', postType: null },
  { id: 'chat', label: 'Group Chat & Members', postType: null },
  { id: 'discussion', label: 'Discussions', postType: 'discussion' },
  { id: 'question', label: 'Q&A', postType: 'question' },
  { id: 'announcement', label: 'Announcements', postType: 'announcement' },
  { id: 'recommendation', label: 'Help & Recommendations', postType: 'recommendation' },
  { id: 'members', label: 'Members & Moderators', postType: null },
  { id: 'rules', label: 'Rules & Audit', postType: null },
];

export default function CommunityDetailPage() {
  const { communityId } = useParams();
  const { user } = useAuth();

  const [community, setCommunity] = useState(null);
  const [activeTab, setActiveTab] = useState('all');
  const [posts, setPosts] = useState([]);
  const [members, setMembers] = useState([]);
  const [modLogs, setModLogs] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const [helpTarget, setHelpTarget] = useState(null);
  const [helpNote, setHelpNote] = useState('');
  const [sendingHelp, setSendingHelp] = useState(false);
  const [reportTarget, setReportTarget] = useState(null);

  const [showComposer, setShowComposer] = useState(false);
  const [postForm, setPostForm] = useState({
    post_type: 'discussion',
    title: '',
    content: '',
  });
  const [posting, setPosting] = useState(false);

  const currentRole = community?.current_user_role;
  const isOwner = currentRole === 'owner';
  const isModOrOwner = currentRole === 'owner' || currentRole === 'moderator';
  const isParticipant = Boolean(currentRole);

  const loadCommunityAndFeed = useCallback(
    async (tabId = activeTab, search = searchQuery) => {
      setLoading(true);
      setFeedback({ type: '', text: '' });
      try {
        const commRes = await apiClient.get(`/communities/${communityId}`);
        const commData = commRes.data;
        setCommunity(commData);

        const role = commData.current_user_role;
        const canMod = role === 'owner' || role === 'moderator';

        if (tabId === 'chat') {
          // CommunityGroupChat handles its own chat room & group members loading
        } else if (tabId === 'members') {
          const memRes = await apiClient.get(
            `/communities/${communityId}/members`,
            { params: { status_filter: 'active' } }
          );
          setMembers(memRes.data);
        } else if (tabId === 'rules') {
          if (canMod) {
            const logRes = await apiClient.get(
              `/communities/${communityId}/mod-logs`
            );
            setModLogs(logRes.data);
          }
        } else {
          const tabObj = TABS.find((t) => t.id === tabId);
          const params = {};
          if (tabObj?.postType) params.post_type = tabObj.postType;
          if (search.trim()) params.search = search.trim();

          const postsRes = await apiClient.get(
            `/communities/${communityId}/posts`,
            { params }
          );
          setPosts(postsRes.data);
        }
      } catch (err) {
        setFeedback({
          type: 'error',
          text:
            err.response?.data?.detail ||
            'Unable to load this community section.',
        });
      } finally {
        setLoading(false);
      }
    },
    [communityId, activeTab, searchQuery]
  );

  useEffect(() => {
    loadCommunityAndFeed(activeTab, searchQuery);
  }, [communityId, activeTab]);

  const handleJoin = async () => {
    try {
      const res = await apiClient.post(`/communities/${communityId}/join`);
      setFeedback({ type: 'success', text: res.data.message });
      await loadCommunityAndFeed(activeTab, searchQuery);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.detail || 'Could not join community.',
      });
    }
  };

  const handleCreatePost = async (e) => {
    e.preventDefault();
    setPosting(true);
    setFeedback({ type: '', text: '' });
    try {
      await apiClient.post(`/communities/${communityId}/posts`, postForm);
      setPostForm({ post_type: 'discussion', title: '', content: '' });
      setShowComposer(false);
      if (activeTab === 'chat' || activeTab === 'members' || activeTab === 'rules') {
        setActiveTab('all');
      } else {
        await loadCommunityAndFeed(activeTab, searchQuery);
      }
    } catch (err) {
      const detail = err.response?.data?.detail;
      setFeedback({
        type: 'error',
        text: Array.isArray(detail)
          ? detail[0]?.msg
          : detail || 'Failed to publish post.',
      });
    } finally {
      setPosting(false);
    }
  };

  const handleSendHelpRequest = async (e) => {
    e.preventDefault();
    if (!helpTarget) return;
    setSendingHelp(true);
    setFeedback({ type: '', text: '' });
    try {
      await apiClient.post('/help-requests', {
        receiver_id: helpTarget.user_id,
        community_id: community.id,
        message: helpNote.trim(),
      });
      setFeedback({
        type: 'success',
        text: `Private chat request sent to ${helpTarget.full_name}. Once accepted, private chat will unlock in Messages.`,
      });
      setHelpTarget(null);
      setHelpNote('');
    } catch (err) {
      const detail = err.response?.data?.detail;
      setFeedback({
        type: 'error',
        text: Array.isArray(detail)
          ? detail[0]?.msg
          : detail || 'Could not send private chat request.',
      });
    } finally {
      setSendingHelp(false);
    }
  };

  const handleBlockMember = async (targetUserId, targetName) => {
    if (
      !window.confirm(
        `Block ${targetName}? They will not be able to send you private chat requests or messages.`
      )
    ) {
      return;
    }
    try {
      const res = await apiClient.post(`/users/${targetUserId}/block`);
      setFeedback({ type: 'success', text: res.data.message });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.detail || 'Failed to block user.',
      });
    }
  };

  const handleToggleModerator = async (memberUserId, currentMemberRole) => {
    const nextRole =
      currentMemberRole === 'moderator' ? 'member' : 'moderator';
    try {
      const res = await apiClient.patch(
        `/communities/${communityId}/members/${memberUserId}/role`,
        { role: nextRole }
      );
      setFeedback({ type: 'success', text: res.data.message });
      await loadCommunityAndFeed('members');
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.detail || 'Failed to update role.',
      });
    }
  };

  const handleRemoveMember = async (memberUserId, memberName, ban = false) => {
    const reason = window.prompt(
      `Enter a reason for ${ban ? 'banning' : 'removing'} ${memberName}:`
    );
    if (!reason || reason.trim().length < 3) return;

    try {
      const res = await apiClient.post(
        `/communities/${communityId}/members/${memberUserId}/remove`,
        { reason: reason.trim(), ban_from_community: ban }
      );
      setFeedback({ type: 'success', text: res.data.message });
      await loadCommunityAndFeed('members');
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.detail || 'Failed to remove member.',
      });
    }
  };

  if (!community && loading) {
    return (
      <div className="h-64 rounded-xl border border-sandstone bg-surface/60 animate-pulse" />
    );
  }

  if (!community) {
    return (
      <Card className="space-y-3">
        <p className="text-sm text-terracotta-dark">
          {feedback.text || 'Community not found.'}
        </p>
        <Link to="/app/discover">
          <Button variant="outline">Back to Discover</Button>
        </Link>
      </Card>
    );
  }

  const isPostTab = !['chat', 'members', 'rules'].includes(activeTab);
  const coverUrl = getMediaUrl(community.image_url);

  return (
    <div className="space-y-6">
      <Link
        to="/app/discover"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-coffee-brown hover:text-deep-jamun"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Directory
      </Link>

      {/* Community Header Banner with Cover Photo */}
      <Card padding="p-0" className="overflow-hidden">
        {coverUrl && (
          <div className="h-44 sm:h-52 w-full bg-deep-jamun overflow-hidden border-b border-sandstone">
            <img
              src={coverUrl}
              alt={community.name}
              className="h-full w-full object-cover"
            />
          </div>
        )}

        <div className="p-6 space-y-4">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="terracotta">
                  <MapPin className="h-3 w-3" />
                  {community.city}
                </Badge>
                <Badge tone="sage">
                  <Languages className="h-3 w-3" />
                  {community.primary_language}
                </Badge>
                <Badge tone="sandstone">{community.category}</Badge>
                <Badge tone="haldi" className="capitalize">
                  {community.visibility}
                </Badge>
              </div>

              <h1 className="font-display text-3xl font-semibold text-deep-jamun">
                {community.name}
              </h1>

              <p className="text-sm text-coffee-brown max-w-2xl leading-relaxed">
                {community.description}
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-coffee-brown">
                <span className="flex items-center gap-1.5 font-medium text-deep-jamun">
                  <Users className="h-4 w-4 text-terracotta" />
                  {community.active_member_count} members
                </span>
                <span>•</span>
                <span>Led by {community.owner_name}</span>
                {currentRole && (
                  <>
                    <span>•</span>
                    <span className="font-semibold text-sage-olive capitalize">
                      Your Role: {currentRole}
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {isOwner && (
                <Link to={`/creator/communities/${community.id}`}>
                  <Button variant="secondary" className="text-xs py-2 px-3.5">
                    <Settings className="h-3.5 w-3.5" />
                    Creator Studio
                  </Button>
                </Link>
              )}

              {isParticipant && (
                <Button
                  variant={activeTab === 'chat' ? 'sage' : 'outline'}
                  className="text-xs py-2 px-3.5"
                  onClick={() => setActiveTab('chat')}
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                  Group Chat
                </Button>
              )}

              {isParticipant ? (
                <Button
                  variant="primary"
                  className="text-xs py-2 px-4"
                  onClick={() => setShowComposer((prev) => !prev)}
                >
                  <PlusCircle className="h-4 w-4" />
                  {showComposer ? 'Close Composer' : 'New Post'}
                </Button>
              ) : (
                community.is_current_user_eligible && (
                  <Button
                    variant="primary"
                    className="text-xs py-2 px-4"
                    onClick={handleJoin}
                  >
                    {community.visibility === 'private'
                      ? 'Request to Join'
                      : 'Join Community'}
                  </Button>
                )
              )}
            </div>
          </div>
        </div>
      </Card>

      {/* Feedback Alert */}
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

      {/* New Post Composer */}
      {showComposer && isParticipant && (
        <Card className="space-y-4 border-terracotta/50">
          <h2 className="font-display text-xl font-semibold text-deep-jamun">
            Share with {community.name}
          </h2>
          <form onSubmit={handleCreatePost} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-deep-jamun">
                  Post Category
                </label>
                <select
                  value={postForm.post_type}
                  onChange={(e) =>
                    setPostForm({ ...postForm, post_type: e.target.value })
                  }
                  className="w-full rounded-lg border border-sandstone bg-surface px-3 py-2 text-sm text-deep-jamun focus:border-terracotta focus:outline-none"
                >
                  <option value="discussion">Discussion</option>
                  <option value="question">Question (Q&amp;A)</option>
                  <option value="recommendation">Help &amp; Recommendation</option>
                  {isModOrOwner && (
                    <option value="announcement">Official Announcement</option>
                  )}
                </select>
              </div>

              <div className="sm:col-span-2 space-y-1.5">
                <label className="block text-xs font-medium text-deep-jamun">
                  Title
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  placeholder="Write a clear, helpful headline..."
                  value={postForm.title}
                  onChange={(e) =>
                    setPostForm({ ...postForm, title: e.target.value })
                  }
                  className="w-full rounded-lg border border-sandstone bg-surface px-3.5 py-2 text-sm text-deep-jamun focus:border-terracotta focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-deep-jamun">
                Details
              </label>
              <textarea
                rows={4}
                required
                minLength={5}
                placeholder="Share your question, local recommendation, or experience..."
                value={postForm.content}
                onChange={(e) =>
                  setPostForm({ ...postForm, content: e.target.value })
                }
                className="w-full rounded-lg border border-sandstone bg-surface px-3.5 py-2.5 text-sm text-deep-jamun focus:border-terracotta focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-3">
              <Button type="submit" variant="primary" disabled={posting}>
                {posting ? 'Publishing...' : 'Publish Post'}
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setShowComposer(false)}
              >
                Cancel
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* Community Section Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-sandstone pb-3">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`rounded-lg px-3.5 py-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
              activeTab === tab.id
                ? 'bg-deep-jamun text-old-paper'
                : 'bg-surface text-coffee-brown border border-sandstone hover:text-deep-jamun'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB CONTENT: WHATSAPP-STYLE GROUP CHAT & MEMBERS */}
      {activeTab === 'chat' && (
        <div>
          {!isParticipant ? (
            <Card className="py-10 text-center space-y-3">
              <h3 className="font-display text-xl font-semibold text-deep-jamun">
                Members-Only Group Chat
              </h3>
              <p className="text-sm text-coffee-brown max-w-md mx-auto">
                Join this community to chat in real time with fellow members, view
                all group members, and send private chat requests.
              </p>
              {community.is_current_user_eligible && (
                <Button variant="primary" onClick={handleJoin}>
                  {community.visibility === 'private'
                    ? 'Request to Join'
                    : 'Join Community'}
                </Button>
              )}
            </Card>
          ) : (
            <CommunityGroupChat community={community} />
          )}
        </div>
      )}

      {/* TAB CONTENT: POSTS FEED */}
      {isPostTab && (
        <div className="space-y-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadCommunityAndFeed(activeTab, searchQuery);
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search discussions, questions, and recommendations..."
              className="flex-1 rounded-lg border border-sandstone bg-surface px-3.5 py-2 text-sm text-deep-jamun placeholder:text-dusty-stone focus:border-terracotta focus:outline-none"
            />
            <Button type="submit" variant="outline" className="py-2 px-4 text-xs">
              <Search className="h-3.5 w-3.5" />
              Search
            </Button>
          </form>

          {loading ? (
            <div className="space-y-4">
              {[1, 2].map((n) => (
                <div
                  key={n}
                  className="h-44 rounded-xl border border-sandstone bg-surface/60 animate-pulse"
                />
              ))}
            </div>
          ) : posts.length === 0 ? (
            <Card className="py-12 text-center space-y-2">
              <h3 className="font-display text-xl font-semibold text-deep-jamun">
                No posts in this section yet
              </h3>
              <p className="text-sm text-coffee-brown">
                {isParticipant
                  ? 'Click "New Post" above to start the first thread!'
                  : 'Join this community to post questions and recommendations.'}
              </p>
            </Card>
          ) : (
            <div className="space-y-5">
              {posts.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  currentUserRole={currentRole}
                  onPostUpdated={() =>
                    loadCommunityAndFeed(activeTab, searchQuery)
                  }
                  onPostRemoved={(removedId) =>
                    setPosts((prev) => prev.filter((p) => p.id !== removedId))
                  }
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB CONTENT: MEMBERS, HELP REQUESTS, REPORTING & MODERATORS */}
      {activeTab === 'members' && (
        <div className="space-y-5">
          {helpTarget && (
            <Card className="space-y-3 border-terracotta">
              <h3 className="font-display text-lg font-semibold text-deep-jamun">
                Send Private Chat Request to {helpTarget.full_name}
              </h3>
              <p className="text-xs text-coffee-brown">
                Explain briefly why you would like to connect. Private 1-on-1 chat
                unlocks only if they accept.
              </p>
              <form onSubmit={handleSendHelpRequest} className="space-y-3">
                <textarea
                  rows={3}
                  required
                  minLength={5}
                  maxLength={1000}
                  value={helpNote}
                  onChange={(e) => setHelpNote(e.target.value)}
                  placeholder="e.g. Hi! I'm moving near your area next week and would love quick advice on good PGs and daily commute."
                  className="w-full rounded-lg border border-sandstone bg-surface px-3.5 py-2 text-sm text-deep-jamun focus:border-terracotta focus:outline-none"
                />
                <div className="flex items-center gap-2">
                  <Button
                    type="submit"
                    variant="primary"
                    className="py-2 px-4 text-xs"
                    disabled={sendingHelp}
                  >
                    {sendingHelp ? 'Sending...' : 'Send Request'}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    className="py-2 px-3 text-xs"
                    onClick={() => {
                      setHelpTarget(null);
                      setHelpNote('');
                    }}
                  >
                    Cancel
                  </Button>
                </div>
              </form>
            </Card>
          )}

          <Card className="space-y-4">
            <div className="flex items-center justify-between border-b border-sandstone pb-3">
              <div>
                <h2 className="font-display text-xl font-semibold text-deep-jamun">
                  Community Members &amp; Moderators
                </h2>
                <p className="text-xs text-coffee-brown">
                  Connect respectfully with group members via private chat requests.
                </p>
              </div>
              <Badge tone="sage">{community.active_member_count} Total</Badge>
            </div>

            {/* Community Owner Card */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-terracotta/30 bg-terracotta/5 p-3.5">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-deep-jamun">
                    {community.owner_name}
                  </span>
                  <Badge tone="terracotta">Community Creator</Badge>
                </div>
                <p className="text-xs text-coffee-brown">
                  Primary steward of {community.name}
                </p>
              </div>

              {user?.id !== community.owner_id && (
                <div className="flex items-center gap-2">
                  {isParticipant && (
                    <Button
                      variant="outline"
                      className="py-1.5 px-3 text-xs"
                      onClick={() =>
                        setHelpTarget({
                          user_id: community.owner_id,
                          full_name: community.owner_name,
                        })
                      }
                    >
                      <HandHelping className="h-3.5 w-3.5 text-terracotta" />
                      Private Chat Request
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    className="py-1.5 px-2.5 text-xs"
                    onClick={() =>
                      handleBlockMember(
                        community.owner_id,
                        community.owner_name
                      )
                    }
                    title="Block user"
                  >
                    <ShieldBan className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    className="py-1.5 px-2.5 text-xs text-terracotta-dark"
                    onClick={() =>
                      setReportTarget({
                        targetType: 'community_owner',
                        targetId: community.owner_id,
                        targetLabel: `${community.owner_name} (Community Owner)`,
                      })
                    }
                    title="Report community owner to Raahi Safety"
                  >
                    <Flag className="h-3.5 w-3.5" />
                  </Button>
                </div>
              )}
            </div>

            {/* Members List */}
            {loading ? (
              <p className="text-sm text-coffee-brown animate-pulse">
                Loading members...
              </p>
            ) : members.length === 0 ? (
              <p className="text-sm text-coffee-brown">
                No additional members have joined yet.
              </p>
            ) : (
              <div className="space-y-3">
                {members.map((m) => {
                  const isSelf = user?.id === m.user_id;
                  return (
                    <div
                      key={m.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-sandstone bg-old-paper/60 p-3.5"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-deep-jamun">
                            {m.full_name}
                          </span>
                          {m.role === 'moderator' && (
                            <Badge tone="sage">Moderator</Badge>
                          )}
                          {isSelf && <Badge tone="haldi">You</Badge>}
                        </div>
                        <p className="text-xs text-coffee-brown">
                          {m.city} • Speaks {m.preferred_language}
                        </p>
                      </div>

                      {!isSelf && (
                        <div className="flex flex-wrap items-center gap-2">
                          {isParticipant && (
                            <Button
                              variant="outline"
                              className="py-1.5 px-3 text-xs"
                              onClick={() =>
                                setHelpTarget({
                                  user_id: m.user_id,
                                  full_name: m.full_name,
                                })
                              }
                            >
                              <HandHelping className="h-3.5 w-3.5 text-terracotta" />
                              Private Chat Request
                            </Button>
                          )}

                          <Button
                            variant="ghost"
                            className="py-1.5 px-2.5 text-xs"
                            onClick={() =>
                              handleBlockMember(m.user_id, m.full_name)
                            }
                            title="Block user"
                          >
                            <ShieldBan className="h-3.5 w-3.5" />
                          </Button>

                          <Button
                            variant="ghost"
                            className="py-1.5 px-2.5 text-xs text-terracotta-dark"
                            onClick={() =>
                              setReportTarget({
                                targetType: 'user',
                                targetId: m.user_id,
                                targetLabel: m.full_name,
                              })
                            }
                            title="Report member"
                          >
                            <Flag className="h-3.5 w-3.5" />
                          </Button>

                          {isOwner && (
                            <Button
                              variant="outline"
                              className="py-1.5 px-2.5 text-xs"
                              onClick={() =>
                                handleToggleModerator(m.user_id, m.role)
                              }
                            >
                              <Shield className="h-3.5 w-3.5 text-sage-olive" />
                              {m.role === 'moderator'
                                ? 'Demote'
                                : 'Make Mod'}
                            </Button>
                          )}

                          {isModOrOwner &&
                            (isOwner || m.role === 'member') && (
                              <>
                                <Button
                                  variant="outline"
                                  className="py-1.5 px-2.5 text-xs"
                                  onClick={() =>
                                    handleRemoveMember(
                                      m.user_id,
                                      m.full_name,
                                      false
                                    )
                                  }
                                >
                                  <UserMinus className="h-3.5 w-3.5" />
                                  Remove
                                </Button>
                                <Button
                                  variant="outline"
                                  className="py-1.5 px-2.5 text-xs border-terracotta text-terracotta-dark"
                                  onClick={() =>
                                    handleRemoveMember(
                                      m.user_id,
                                      m.full_name,
                                      true
                                    )
                                  }
                                >
                                  <Ban className="h-3.5 w-3.5" />
                                  Ban
                                </Button>
                              </>
                            )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* TAB CONTENT: RULES & MODERATION AUDIT LOG */}
      {activeTab === 'rules' && (
        <div className="space-y-6">
          <Card className="space-y-3">
            <div className="flex items-center gap-2">
              <BookOpen className="h-5 w-5 text-terracotta" />
              <h2 className="font-display text-xl font-semibold text-deep-jamun">
                Community Guidelines &amp; Rules
              </h2>
            </div>
            <p className="text-sm text-deep-jamun/90 whitespace-pre-line leading-relaxed">
              {community.rules_text ||
                '1. Treat every member with respect and kindness.\n2. Share verified, helpful local information.\n3. No spam, harassment, or unsolicited promotions.'}
            </p>
          </Card>

          {isModOrOwner && (
            <Card className="space-y-4">
              <div className="flex items-center gap-2 border-b border-sandstone pb-3">
                <History className="h-5 w-5 text-sage-olive" />
                <div>
                  <h2 className="font-display text-xl font-semibold text-deep-jamun">
                    Community Moderation Audit Log
                  </h2>
                  <p className="text-xs text-coffee-brown">
                    Transparent record of moderator appointments, removals, and
                    pinned posts.
                  </p>
                </div>
              </div>

              {modLogs.length === 0 ? (
                <p className="text-sm text-coffee-brown">
                  No moderation actions logged in this community yet.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {modLogs.map((log) => (
                    <div
                      key={log.id}
                      className="rounded-lg border border-sandstone bg-old-paper/60 px-3.5 py-2.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div>
                        <span className="font-semibold text-deep-jamun">
                          {log.actor_name || 'Admin'}
                        </span>{' '}
                        performed{' '}
                        <Badge tone="sandstone" className="mx-1">
                          {log.action.replace('_', ' ')}
                        </Badge>
                        {log.target_user_name && (
                          <span>
                            on <strong>{log.target_user_name}</strong>
                          </span>
                        )}
                        {log.reason && (
                          <p className="text-coffee-brown mt-1">
                            Reason: {log.reason}
                          </p>
                        )}
                      </div>
                      <span className="text-dusty-stone shrink-0">
                        {new Date(log.created_at).toLocaleString('en-IN')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}
        </div>
      )}

      {reportTarget && (
        <ReportModal
          targetType={reportTarget.targetType}
          targetId={reportTarget.targetId}
          targetLabel={reportTarget.targetLabel}
          communityId={community.id}
          onClose={() => setReportTarget(null)}
          onSubmitted={(rep) =>
            setFeedback({
              type: 'success',
              text:
                rep.routing_tier === 'platform_safety'
                  ? 'Report routed directly to Raahi Platform Safety.'
                  : 'Report submitted to community moderators.',
            })
          }
        />
      )}
    </div>
  );
}