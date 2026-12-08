import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  X,
  MessageSquare,
  HandHelping,
  MapPin,
} from 'lucide-react';
import apiClient from '../../api/client';
import Card from '../../components/ui/Card';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';

export default function HelpRequestsPage() {
  const [direction, setDirection] = useState('incoming');
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const loadRequests = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get('/help-requests', {
        params: { direction },
      });
      setRequests(res.data);
    } finally {
      setLoading(false);
    }
  }, [direction]);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  const handleDecision = async (requestId, decision) => {
    setFeedback({ type: '', text: '' });
    try {
      await apiClient.patch(`/help-requests/${requestId}`, { decision });
      setFeedback({
        type: 'success',
        text:
          decision === 'accept'
            ? 'Help request accepted! Private chat is now unlocked.'
            : 'Help request declined.',
      });
      await loadRequests();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.detail || 'Action failed.',
      });
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-terracotta">
          Consent-Based Connections
        </p>
        <h1 className="font-display text-3xl font-semibold text-deep-jamun mt-1">
          Help Requests
        </h1>
        <p className="text-sm text-coffee-brown mt-1">
          Private 1-on-1 chats only open when a help request is mutually accepted.
        </p>
      </div>

      {/* Incoming / Outgoing Switcher */}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setDirection('incoming')}
          className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors cursor-pointer ${
            direction === 'incoming'
              ? 'bg-deep-jamun text-old-paper'
              : 'bg-surface text-coffee-brown border border-sandstone hover:text-deep-jamun'
          }`}
        >
          Incoming Requests
        </button>
        <button
          type="button"
          onClick={() => setDirection('outgoing')}
          className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors cursor-pointer ${
            direction === 'outgoing'
              ? 'bg-deep-jamun text-old-paper'
              : 'bg-surface text-coffee-brown border border-sandstone hover:text-deep-jamun'
          }`}
        >
          Sent by Me
        </button>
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

      {loading ? (
        <div className="h-44 rounded-xl border border-sandstone bg-surface/60 animate-pulse" />
      ) : requests.length === 0 ? (
        <Card className="py-12 text-center space-y-3">
          <HandHelping className="h-8 w-8 text-terracotta mx-auto" />
          <h2 className="font-display text-xl font-semibold text-deep-jamun">
            {direction === 'incoming'
              ? 'No incoming help requests'
              : 'No outgoing help requests yet'}
          </h2>
          <p className="text-sm text-coffee-brown max-w-md mx-auto">
            Open any community&apos;s Members tab to connect with fellow
            newcomers, students, or local mentors.
          </p>
        </Card>
      ) : (
        <div className="space-y-4">
          {requests.map((req) => (
            <Card key={req.id} className="space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-lg font-semibold text-deep-jamun">
                      {direction === 'incoming'
                        ? req.sender_name
                        : `To: ${req.receiver_name}`}
                    </span>
                    {direction === 'incoming' && (
                      <Badge tone="sandstone">
                        <MapPin className="h-3 w-3" />
                        {req.sender_city}
                      </Badge>
                    )}
                    {req.community_name && (
                      <Badge tone="sage">via {req.community_name}</Badge>
                    )}
                  </div>
                  <p className="text-xs text-dusty-stone">
                    {new Date(req.created_at).toLocaleString('en-IN')}
                  </p>
                </div>

                <Badge
                  tone={
                    req.status === 'accepted'
                      ? 'sage'
                      : req.status === 'rejected' || req.status === 'cancelled'
                      ? 'terracotta'
                      : 'haldi'
                  }
                  className="capitalize"
                >
                  {req.status}
                </Badge>
              </div>

              <p className="rounded-lg border border-sandstone bg-old-paper/60 p-3.5 text-sm text-deep-jamun">
                &ldquo;{req.message}&rdquo;
              </p>

              <div className="flex items-center gap-2.5 pt-1">
                {direction === 'incoming' && req.status === 'pending' && (
                  <>
                    <Button
                      variant="sage"
                      className="py-1.5 px-4 text-xs"
                      onClick={() => handleDecision(req.id, 'accept')}
                    >
                      <Check className="h-3.5 w-3.5" />
                      Accept &amp; Open Chat
                    </Button>
                    <Button
                      variant="outline"
                      className="py-1.5 px-3.5 text-xs"
                      onClick={() => handleDecision(req.id, 'reject')}
                    >
                      <X className="h-3.5 w-3.5" />
                      Decline
                    </Button>
                  </>
                )}

                {req.status === 'accepted' && req.conversation_id && (
                  <Link
                    to={`/app/messages?conversation=${req.conversation_id}`}
                  >
                    <Button variant="primary" className="py-1.5 px-4 text-xs">
                      <MessageSquare className="h-3.5 w-3.5" />
                      Open Private Chat
                    </Button>
                  </Link>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}