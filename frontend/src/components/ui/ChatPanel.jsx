import { useEffect, useRef, useState, useCallback } from 'react';
import { Send, Trash2, ShieldBan, MessageSquare } from 'lucide-react';
import apiClient from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import Badge from './Badge';
import Button from './Button';

function formatTime(isoString) {
  if (!isoString) return '';
  return new Date(isoString).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function ChatPanel({
  conversationId,
  title,
  subtitle,
  canModerate = false,
  heightClass = 'h-[460px]',
}) {
  const { user } = useAuth();
  const { lastEvent } = useSocket();

  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const bottomRef = useRef(null);

  const loadMessages = useCallback(async () => {
    if (!conversationId) return;
    setLoading(true);
    setError('');
    try {
      const res = await apiClient.get(
        `/conversations/${conversationId}/messages`
      );
      setMessages(res.data);
    } catch (err) {
      setError(
        err.response?.data?.detail || 'Unable to load messages for this chat.'
      );
    } finally {
      setLoading(false);
    }
  }, [conversationId]);

  useEffect(() => {
    loadMessages();
  }, [loadMessages]);

  // Append incoming WebSocket messages in real time
  useEffect(() => {
    if (
      lastEvent?.type === 'new_message' &&
      lastEvent.conversation_id === conversationId &&
      lastEvent.message
    ) {
      setMessages((prev) => {
        if (prev.some((m) => m.id === lastEvent.message.id)) {
          return prev;
        }
        return [...prev, lastEvent.message];
      });
    }
  }, [lastEvent, conversationId]);

  // Auto-scroll to newest message
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = async (e) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || sending) return;

    setSending(true);
    setError('');
    try {
      const res = await apiClient.post(
        `/conversations/${conversationId}/messages`,
        { content: trimmed }
      );
      setMessages((prev) => {
        if (prev.some((m) => m.id === res.data.id)) return prev;
        return [...prev, res.data];
      });
      setText('');
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to send message.');
    } finally {
      setSending(false);
    }
  };

  const handleDelete = async (messageId) => {
    if (!window.confirm('Delete this message?')) return;
    try {
      await apiClient.delete(`/messages/${messageId}`);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId
            ? { ...m, is_deleted: true, content: '[Message deleted]' }
            : m
        )
      );
    } catch (err) {
      setError(err.response?.data?.detail || 'Could not delete message.');
    }
  };

  return (
    <div
      className={`flex flex-col rounded-xl border border-sandstone bg-surface overflow-hidden ${heightClass}`}
    >
      {/* Header */}
      <div className="border-b border-sandstone bg-old-paper/70 px-5 py-3.5 flex items-center justify-between">
        <div>
          <h3 className="font-display text-lg font-semibold text-deep-jamun">
            {title}
          </h3>
          {subtitle && (
            <p className="text-xs text-coffee-brown">{subtitle}</p>
          )}
        </div>
        <Badge tone="sage">Live Chat</Badge>
      </div>

      {/* Messages Feed */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-old-paper/35">
        {loading ? (
          <p className="text-xs text-coffee-brown animate-pulse text-center py-8">
            Loading conversation...
          </p>
        ) : error ? (
          <div className="rounded-lg border border-terracotta bg-terracotta/10 p-3 text-xs text-terracotta-dark">
            {error}
          </div>
        ) : messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-2">
            <MessageSquare className="h-7 w-7 text-terracotta/70" />
            <p className="font-display text-base font-medium text-deep-jamun">
              Start the conversation
            </p>
            <p className="text-xs text-coffee-brown max-w-xs">
              Say hello, introduce yourself, or share a local tip with the group.
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isMine = msg.sender_id === user?.id;
            const canRemove =
              !msg.is_deleted && (isMine || canModerate);

            return (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  isMine ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-[82%] sm:max-w-[70%] rounded-xl px-3.5 py-2.5 text-sm shadow-2xs ${
                    isMine
                      ? 'bg-terracotta text-surface'
                      : 'border border-sandstone bg-surface text-deep-jamun'
                  }`}
                >
                  {/* Sender Label (shown for other members) */}
                  {!isMine && (
                    <div className="flex items-center gap-1.5 mb-1 text-[11px]">
                      <span className="font-semibold text-deep-jamun">
                        {msg.sender_name}
                      </span>
                      {msg.sender_role === 'owner' && (
                        <Badge
                          tone="terracotta"
                          className="py-0 px-1.5 text-[10px]"
                        >
                          Creator
                        </Badge>
                      )}
                      {msg.sender_role === 'moderator' && (
                        <Badge tone="sage" className="py-0 px-1.5 text-[10px]">
                          Mod
                        </Badge>
                      )}
                    </div>
                  )}

                  {/* Message Content */}
                  {msg.is_sender_blocked ? (
                    <p className="flex items-center gap-1.5 text-xs italic text-dusty-stone">
                      <ShieldBan className="h-3.5 w-3.5" />
                      Message hidden (blocked member)
                    </p>
                  ) : (
                    <p
                      className={`whitespace-pre-line break-words leading-relaxed ${
                        msg.is_deleted ? 'italic opacity-75 text-xs' : ''
                      }`}
                    >
                      {msg.content}
                    </p>
                  )}

                  {/* Timestamp & Delete Button */}
                  <div
                    className={`mt-1 flex items-center justify-end gap-2 text-[10px] ${
                      isMine ? 'text-old-paper/80' : 'text-dusty-stone'
                    }`}
                  >
                    <span>{formatTime(msg.created_at)}</span>
                    {canRemove && (
                      <button
                        type="button"
                        onClick={() => handleDelete(msg.id)}
                        title="Delete message"
                        className="hover:opacity-100 opacity-75 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Message Composer */}
      <form
        onSubmit={handleSend}
        className="border-t border-sandstone bg-surface p-3 flex items-center gap-2"
      >
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Write a message..."
          maxLength={4000}
          className="flex-1 rounded-lg border border-sandstone bg-old-paper/60 px-3.5 py-2 text-sm text-deep-jamun placeholder:text-dusty-stone focus:border-terracotta focus:bg-surface focus:outline-none"
        />
        <Button
          type="submit"
          variant="primary"
          disabled={sending || !text.trim()}
          className="py-2 px-4 text-xs shrink-0"
        >
          <Send className="h-3.5 w-3.5" />
          Send
        </Button>
      </form>
    </div>
  );
}