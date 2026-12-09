import { useEffect, useRef, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Send,
  Users,
  MessageCircle,
  Check,
  X,
  Clock,
  Shield,
  ArrowRight,
  Lock,
} from 'lucide-react';
import apiClient from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { getMediaUrl } from '../../utils/media';
import Avatar from '../ui/Avatar';
import Badge from '../ui/Badge';
import Button from '../ui/Button';

function formatTime(isoString) {
  if (!isoString) return '';
  return new Date(isoString).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function CommunityGroupChat({ community }) {
  const { user } = useAuth();
  const bottomRef = useRef(null);

  const [conversationId, setConversationId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [members, setMembers] = useState([]);
  const [showMembers, setShowMembers] = useState(true);

  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  // Inline private-chat request composer state
  const [requestTargetId, setRequestTargetId] = useState(null);
  const [requestMessage, setRequestMessage] = useState('');
  const [busyMemberId, setBusyMemberId] = useState(null);

  const loadChatAndMembers = useCallback(
    async (silent = false) => {
      if (!community?.id) return;
      if (!silent) setLoading(true);
      try {
        const [roomRes, membersRes] = await Promise.all([
          apiClient.get(`/communities/${community.id}/chat`),
          apiClient.get(`/communities/${community.id}/chat/members`),
        ]);
        const convId = roomRes.data.id;
        setConversationId(convId);
        setMembers(membersRes.data);

        const msgsRes = await apiClient.get(
          `/conversations/${convId}/messages`,
          { params: { limit: 80 } }
        );
        setMessages(msgsRes.data);
      } catch (err) {
        if (!silent) {
          setFeedback({
            type: 'error',
            text:
              err.response?.data?.detail ||
              'Unable to load community group chat.',
          });
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [community?.id]
  );

  useEffect(() => {
    loadChatAndMembers(false);
  }, [loadChatAndMembers]);

  // Keep messages and member request statuses synced in near real-time
  useEffect(() => {
    if (!community?.id) return;
    const interval = setInterval(() => {
      loadChatAndMembers(true);
    }, 5000);
    return () => clearInterval(interval);
  }, [community?.id, loadChatAndMembers]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleSendMessage = async (e) => {
    e.preventDefault();
    const content = draft.trim();
    if (!content || !conversationId || sending) return;

    setSending(true);
    setFeedback({ type: '', text: '' });
    try {
      const res = await apiClient.post(
        `/conversations/${conversationId}/messages`,
        { content }
      );
      setMessages((prev) => [...prev, res.data]);
      setDraft('');
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.detail || 'Could not send message.',
      });
    } finally {
      setSending(false);
    }
  };

  const handleOpenPrivateRequest = (member) => {
    setRequestTargetId(member.user_id);
    setRequestMessage(
      `Hi ${member.full_name}! We're both in ${community.name}. Would love to connect privately.`
    );
    setFeedback({ type: '', text: '' });
  };

  const handleSendPrivateRequest = async (receiverId) => {
    if (!requestMessage.trim() || requestMessage.trim().length < 5) {
      setFeedback({
        type: 'error',
        text: 'Please write a short introduction (at least 5 characters).',
      });
      return;
    }

    setBusyMemberId(receiverId);
    setFeedback({ type: '', text: '' });
    try {
      await apiClient.post('/help-requests', {
        receiver_id: receiverId,
        community_id: community.id,
        message: requestMessage.trim(),
      });
      setRequestTargetId(null);
      setRequestMessage('');
      setFeedback({
        type: 'success',
        text: 'Private chat request sent! They can accept or decline it.',
      });
      await loadChatAndMembers(true);
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err.response?.data?.detail ||
          'Could not send private chat request.',
      });
    } finally {
      setBusyMemberId(null);
    }
  };

  const handleRespondToRequest = async (member, decision) => {
    if (!member.help_request_id) return;
    setBusyMemberId(member.user_id);
    setFeedback({ type: '', text: '' });
    try {
      await apiClient.patch(`/help-requests/${member.help_request_id}`, {
        decision,
      });
      setFeedback({
        type: 'success',
        text:
          decision === 'accept'
            ? `Private chat unlocked with ${member.full_name}!`
            : `Declined private chat request from ${member.full_name}.`,
      });
      await loadChatAndMembers(true);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.detail || 'Action failed.',
      });
    } finally {
      setBusyMemberId(null);
    }
  };

  const coverUrl = getMediaUrl(community?.image_url);

  return (
    <div className="rounded-2xl border border-sandstone bg-surface overflow-hidden shadow-sm flex flex-col h-[680px]">
      {/* WhatsApp-Style Top Group Header */}
      <div className="bg-deep-jamun text-old-paper px-4 py-3 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          {coverUrl ? (
            <img
              src={coverUrl}
              alt={community.name}
              className="h-10 w-10 rounded-full object-cover border border-muted-haldi/50 shrink-0"
            />
          ) : (
            <div className="h-10 w-10 rounded-full bg-terracotta text-surface font-display font-semibold flex items-center justify-center shrink-0">
              {community.name?.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <h2 className="font-display text-lg font-semibold leading-tight truncate">
              {community.name}
            </h2>
            <p className="text-[11px] text-old-paper/80 truncate">
              {community.city} • {community.primary_language} •{' '}
              {members.length} group members
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowMembers((prev) => !prev)}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
            showMembers
              ? 'bg-muted-haldi text-deep-jamun'
              : 'bg-surface/10 text-old-paper hover:bg-surface/20'
          }`}
        >
          <Users className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Group Members</span>
          <span>({members.length})</span>
        </button>
      </div>

      {feedback.text && (
        <div
          className={`px-4 py-2 text-xs border-b border-sandstone shrink-0 ${
            feedback.type === 'error'
              ? 'bg-terracotta/15 text-terracotta-dark'
              : 'bg-sage-olive/15 text-deep-jamun'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Split Workspace: Group Chat + Group Members Drawer */}
      <div className="flex flex-1 min-h-0">
        {/* Chat Column */}
        <div className="flex-1 flex flex-col min-w-0 bg-old-paper/75">
          {/* Messages Scroll Area */}
          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
            {loading ? (
              <p className="text-xs text-coffee-brown text-center py-8 animate-pulse">
                Loading group messages...
              </p>
            ) : messages.length === 0 ? (
              <div className="mx-auto max-w-sm rounded-xl border border-sandstone bg-surface/90 p-5 text-center space-y-1.5 my-8">
                <MessageCircle className="h-6 w-6 text-terracotta mx-auto" />
                <p className="font-display text-base font-semibold text-deep-jamun">
                  Welcome to {community.name}
                </p>
                <p className="text-xs text-coffee-brown">
                  Start the conversation! Both the creator and all active group
                  members can chat here.
                </p>
              </div>
            ) : (
              messages.map((msg) => {
                const isMine = msg.sender_id === user?.id;
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${
                      isMine ? 'items-end' : 'items-start'
                    }`}
                  >
                    <div
                      className={`max-w-[82%] sm:max-w-[70%] rounded-2xl px-3.5 py-2.5 shadow-xs ${
                        isMine
                          ? 'bg-terracotta text-surface rounded-br-sm'
                          : 'bg-surface border border-sandstone text-deep-jamun rounded-bl-sm'
                      }`}
                    >
                      {!isMine && (
                        <div className="flex items-center gap-1.5 mb-1">
                          <span className="text-xs font-semibold text-terracotta-dark">
                            {msg.sender_name}
                          </span>
                          {msg.sender_role === 'owner' && (
                            <span className="rounded bg-muted-haldi/60 px-1.5 py-0.5 text-[9px] font-bold uppercase text-deep-jamun">
                              Creator
                            </span>
                          )}
                          {msg.sender_role === 'moderator' && (
                            <span className="rounded bg-sage-olive/25 px-1.5 py-0.5 text-[9px] font-bold uppercase text-deep-jamun">
                              Mod
                            </span>
                          )}
                        </div>
                      )}

                      <p
                        className={`text-sm whitespace-pre-wrap break-words leading-relaxed ${
                          msg.is_deleted || msg.is_sender_blocked
                            ? 'italic opacity-75'
                            : ''
                        }`}
                      >
                        {msg.content}
                      </p>

                      <p
                        className={`text-[10px] text-right mt-1 ${
                          isMine ? 'text-surface/75' : 'text-dusty-stone'
                        }`}
                      >
                        {formatTime(msg.created_at)}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={bottomRef} />
          </div>

          {/* Bottom Message Input Bar */}
          <form
            onSubmit={handleSendMessage}
            className="border-t border-sandstone bg-surface p-3 flex items-center gap-2 shrink-0"
          >
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={`Message ${community.name}...`}
              maxLength={2000}
              className="flex-1 rounded-full border border-sandstone bg-old-paper/60 px-4 py-2.5 text-sm text-deep-jamun placeholder:text-dusty-stone focus:border-terracotta focus:bg-surface focus:outline-none"
            />
            <Button
              type="submit"
              variant="primary"
              disabled={sending || !draft.trim()}
              className="rounded-full px-4 py-2.5 shrink-0"
            >
              <Send className="h-4 w-4" />
              <span className="hidden sm:inline">Send</span>
            </Button>
          </form>
        </div>

        {/* Right Group Members Panel */}
        {showMembers && (
          <aside className="w-72 sm:w-80 border-l border-sandstone bg-surface flex flex-col shrink-0">
            <div className="border-b border-sandstone px-4 py-3 space-y-0.5 shrink-0">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-semibold text-deep-jamun">
                  Group Members ({members.length})
                </h3>
                <button
                  type="button"
                  onClick={() => setShowMembers(false)}
                  className="md:hidden text-coffee-brown hover:text-deep-jamun"
                  aria-label="Close members list"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="text-[11px] text-coffee-brown flex items-center gap-1">
                <Lock className="h-3 w-3 text-sage-olive shrink-0" />
                Private chats require approval from the receiver.
              </p>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-sandstone/60">
              {members.map((m) => (
                <div key={m.user_id} className="p-3.5 space-y-2.5">
                  <div className="flex items-center gap-2.5">
                    <Avatar src={m.avatar_url} name={m.full_name} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <p className="text-xs font-semibold text-deep-jamun truncate">
                          {m.full_name}
                          {m.connection_status === 'self' && ' (You)'}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span className="text-[11px] text-coffee-brown truncate">
                          {m.city}
                        </span>
                        {m.role === 'owner' && (
                          <Badge tone="haldi" className="text-[9px] py-0 px-1.5">
                            <Shield className="h-2.5 w-2.5" />
                            Creator
                          </Badge>
                        )}
                        {m.role === 'moderator' && (
                          <Badge tone="sage" className="text-[9px] py-0 px-1.5">
                            Mod
                          </Badge>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Private Chat Action Controls */}
                  {m.connection_status === 'none' && (
                    <>
                      {requestTargetId === m.user_id ? (
                        <div className="space-y-2 rounded-lg border border-sandstone bg-old-paper/70 p-2.5">
                          <textarea
                            rows={2}
                            value={requestMessage}
                            onChange={(e) => setRequestMessage(e.target.value)}
                            placeholder="Write a brief message..."
                            className="w-full rounded border border-sandstone bg-surface p-2 text-xs text-deep-jamun focus:border-terracotta focus:outline-none"
                          />
                          <div className="flex items-center gap-1.5">
                            <Button
                              type="button"
                              variant="primary"
                              className="flex-1 py-1.5 text-[11px]"
                              disabled={busyMemberId === m.user_id}
                              onClick={() => handleSendPrivateRequest(m.user_id)}
                            >
                              {busyMemberId === m.user_id
                                ? 'Sending...'
                                : 'Send Request'}
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              className="py-1.5 px-2 text-[11px]"
                              onClick={() => setRequestTargetId(null)}
                            >
                              Cancel
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <Button
                          type="button"
                          variant="outline"
                          className="w-full py-1.5 text-[11px]"
                          onClick={() => handleOpenPrivateRequest(m)}
                        >
                          <MessageCircle className="h-3 w-3 text-terracotta" />
                          Request Private Chat
                        </Button>
                      )}
                    </>
                  )}

                  {m.connection_status === 'pending_sent' && (
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-coffee-brown bg-old-paper rounded-md px-2.5 py-1">
                      <Clock className="h-3 w-3 text-terracotta" />
                      Private request sent — awaiting reply
                    </div>
                  )}

                  {m.connection_status === 'pending_received' && (
                    <div className="space-y-1.5 rounded-lg border border-muted-haldi bg-muted-haldi/20 p-2">
                      <p className="text-[11px] font-semibold text-deep-jamun">
                        Sent you a private chat request
                      </p>
                      <div className="flex items-center gap-1.5">
                        <Button
                          type="button"
                          variant="sage"
                          className="flex-1 py-1 text-[11px]"
                          disabled={busyMemberId === m.user_id}
                          onClick={() => handleRespondToRequest(m, 'accept')}
                        >
                          <Check className="h-3 w-3" />
                          Accept
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          className="flex-1 py-1 text-[11px]"
                          disabled={busyMemberId === m.user_id}
                          onClick={() => handleRespondToRequest(m, 'reject')}
                        >
                          <X className="h-3 w-3" />
                          Reject
                        </Button>
                      </div>
                    </div>
                  )}

                  {m.connection_status === 'connected' && (
                    <Link
                      to={
                        m.conversation_id
                          ? `/app/messages?conversation=${m.conversation_id}`
                          : '/app/messages'
                      }
                      className="block"
                    >
                      <Button
                        type="button"
                        variant="sage"
                        className="w-full py-1.5 text-[11px]"
                      >
                        Open Private Chat
                        <ArrowRight className="h-3 w-3" />
                      </Button>
                    </Link>
                  )}

                  {m.connection_status === 'blocked' && (
                    <Badge tone="terracotta" className="text-[10px]">
                      Blocked
                    </Badge>
                  )}
                </div>
              ))}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}