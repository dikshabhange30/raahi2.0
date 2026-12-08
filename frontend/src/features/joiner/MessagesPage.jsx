import { useEffect, useState, useCallback } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { Users, User, MessageSquare } from 'lucide-react';
import apiClient from '../../api/client';
import { useSocket } from '../../context/SocketContext';
import Card from '../../components/ui/Card';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import ChatPanel from '../../components/ui/ChatPanel';

export default function MessagesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { lastEvent } = useSocket();

  const [conversations, setConversations] = useState([]);
  const [selectedId, setSelectedId] = useState(
    searchParams.get('conversation') || null
  );
  const [loading, setLoading] = useState(true);

  const loadConversations = useCallback(async () => {
    try {
      const res = await apiClient.get('/conversations');
      setConversations(res.data);
      if (!selectedId && res.data.length > 0) {
        setSelectedId(res.data[0].id);
      }
    } finally {
      setLoading(false);
    }
  }, [selectedId]);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  // Refresh conversation previews when any new message arrives
  useEffect(() => {
    if (lastEvent?.type === 'new_message') {
      loadConversations();
    }
  }, [lastEvent, loadConversations]);

  const selectedConv =
    conversations.find((c) => c.id === selectedId) || conversations[0] || null;

  const handleSelect = (convId) => {
    setSelectedId(convId);
    setSearchParams({ conversation: convId });
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-terracotta">
          Conversations
        </p>
        <h1 className="font-display text-3xl font-semibold text-deep-jamun mt-1">
          Messages &amp; Community Chats
        </h1>
      </div>

      {loading ? (
        <div className="h-96 rounded-xl border border-sandstone bg-surface/60 animate-pulse" />
      ) : conversations.length === 0 ? (
        <Card className="py-12 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-muted-haldi/30 text-terracotta">
            <MessageSquare className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h2 className="font-display text-xl font-semibold text-deep-jamun">
              No active conversations yet
            </h2>
            <p className="text-sm text-coffee-brown max-w-md mx-auto">
              Join a community to participate in its group chat, or send a Help
              Request to a member to unlock a private 1-on-1 chat.
            </p>
          </div>
          <Link to="/app/discover" className="inline-block">
            <Button variant="primary">Discover Communities</Button>
          </Link>
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left Conversation List */}
          <div className="lg:col-span-4 space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
            {conversations.map((conv) => {
              const isSelected = selectedConv?.id === conv.id;
              const isCommunity = conv.conversation_type === 'community';

              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => handleSelect(conv.id)}
                  className={`w-full text-left rounded-xl border p-3.5 transition-colors cursor-pointer space-y-1.5 ${
                    isSelected
                      ? 'border-terracotta bg-surface shadow-xs'
                      : 'border-sandstone bg-surface/60 hover:bg-surface'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {isCommunity ? (
                        <Users className="h-4 w-4 text-sage-olive shrink-0" />
                      ) : (
                        <User className="h-4 w-4 text-terracotta shrink-0" />
                      )}
                      <span className="font-semibold text-sm text-deep-jamun truncate">
                        {conv.title}
                      </span>
                    </div>
                    {conv.unread_count > 0 && !isSelected && (
                      <Badge tone="terracotta" className="py-0 px-2 text-[11px]">
                        {conv.unread_count}
                      </Badge>
                    )}
                  </div>

                  <p className="text-[11px] text-coffee-brown truncate">
                    {conv.subtitle}
                  </p>

                  {conv.last_message_preview && (
                    <p className="text-xs text-dusty-stone truncate">
                      {conv.last_message_preview}
                    </p>
                  )}
                </button>
              );
            })}
          </div>

          {/* Right Active Chat Panel */}
          <div className="lg:col-span-8">
            {selectedConv && (
              <ChatPanel
                conversationId={selectedConv.id}
                title={selectedConv.title}
                subtitle={selectedConv.subtitle}
                heightClass="h-[540px]"
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}