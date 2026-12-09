import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  MapPin,
  Languages,
  PlusCircle,
  AlertCircle,
  Compass,
} from 'lucide-react';
import apiClient from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import Card from '../../components/ui/Card';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import CommunityCard from '../../components/ui/CommunityCard';

export default function JoinerHomePage() {
  const { user } = useAuth();
  const profile = user?.profile;

  const [capacity, setCapacity] = useState(null);
  const [recommended, setRecommended] = useState([]);
  const [busyId, setBusyId] = useState(null);
  const [feedback, setFeedback] = useState('');

  const loadDashboard = async () => {
    try {
      const [capRes, commRes] = await Promise.all([
        apiClient.get('/communities/my/capacity'),
        apiClient.get('/communities', {
          params: { city: profile?.city, limit: 3 },
        }),
      ]);
      setCapacity(capRes.data);
      setRecommended(commRes.data);
    } catch {
      // Ignore silent dashboard fetch failure
    }
  };

  useEffect(() => {
    loadDashboard();
  }, [profile?.city]);

  const handleJoin = async (communityId, joinNote) => {
    setBusyId(communityId);
    setFeedback('');
    try {
      const res = await apiClient.post(`/communities/${communityId}/join`, {
        join_note: joinNote || null,
      });
      setFeedback(res.data.message);
      await loadDashboard();
    } catch (err) {
      setFeedback(err.response?.data?.detail || 'Unable to join community.');
    } finally {
      setBusyId(null);
    }
  };

  const handleLeave = async (communityId) => {
    setBusyId(communityId);
    setFeedback('');
    try {
      const res = await apiClient.delete(`/communities/${communityId}/leave`);
      setFeedback(res.data.message);
      await loadDashboard();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-8">
      {/* Welcome Banner */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-widest text-terracotta">
            Joiner Home
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-deep-jamun">
            Namaste, {profile?.full_name}
          </h1>
          <p className="text-sm text-coffee-brown">
            Exploring communities in{' '}
            <strong className="text-deep-jamun">{profile?.city}</strong> speaking{' '}
            <strong className="text-deep-jamun">
              {profile?.preferred_language}
            </strong>
            .
          </p>
        </div>

        <Link to="/creator/create">
          <Button variant="secondary">
            <PlusCircle className="h-4 w-4 text-muted-haldi" />
            Start a Community
          </Button>
        </Link>
      </div>

      {/* Email Verification Alert if unverified */}
      {!user?.is_email_verified && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-muted-haldi bg-muted-haldi/25 p-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="h-5 w-5 text-terracotta-dark shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-deep-jamun">
                Verify your email address
              </p>
              <p className="text-xs text-coffee-brown">
                Email verification is required before joining or creating communities.
              </p>
            </div>
          </div>
          <Link to="/app/profile">
            <Button variant="secondary" className="shrink-0">
              View Profile
            </Button>
          </Link>
        </div>
      )}

      {/* Live Account Capacity & Local Context */}
      <div className="grid gap-6 md:grid-cols-3">
        <Card className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-coffee-brown">
              Joining Capacity
            </span>
            <Badge tone="sage">Slots</Badge>
          </div>
          <p className="font-display text-3xl font-semibold text-deep-jamun">
            {capacity?.joined_count ?? 0}{' '}
            <span className="text-base font-normal text-coffee-brown">
              / {capacity?.max_joined_communities ?? 6}
            </span>
          </p>
          <p className="text-xs text-coffee-brown">
            Active communities you have joined.
          </p>
          <Link
            to="/app/subscription"
            className="inline-block text-xs font-semibold text-terracotta hover:underline pt-1"
          >
            Expand capacity →
          </Link>
        </Card>

        <Card className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-coffee-brown">
              Creator Capacity
            </span>
            <Badge tone="haldi">Slots</Badge>
          </div>
          <p className="font-display text-3xl font-semibold text-deep-jamun">
            {capacity?.created_count ?? 0}{' '}
            <span className="text-base font-normal text-coffee-brown">
              / {capacity?.max_created_communities ?? 4}
            </span>
          </p>
          <p className="text-xs text-coffee-brown">
            Separate from your 6 joining slots.
          </p>
          <Link
            to="/creator/subscription"
            className="inline-block text-xs font-semibold text-terracotta hover:underline pt-1"
          >
            Expand creator slots →
          </Link>
        </Card>

        <Card className="space-y-2">
          <span className="text-xs font-medium uppercase tracking-wider text-coffee-brown">
            Your Discovery Defaults
          </span>
          <div className="pt-1 space-y-1.5 text-sm">
            <p className="flex items-center gap-2 text-deep-jamun font-medium">
              <MapPin className="h-4 w-4 text-terracotta" />
              {profile?.city}
            </p>
            <p className="flex items-center gap-2 text-deep-jamun font-medium">
              <Languages className="h-4 w-4 text-sage-olive" />
              {profile?.preferred_language}
            </p>
          </div>
        </Card>
      </div>

      {/* Local Recommendations */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-2xl font-semibold text-deep-jamun">
              Circles in {profile?.city}
            </h2>
            <p className="text-xs text-coffee-brown">
              Active communities near you right now.
            </p>
          </div>
          <Link to="/app/discover">
            <Button variant="outline" className="text-xs py-2 px-3.5">
              <Compass className="h-3.5 w-3.5" />
              Explore All
            </Button>
          </Link>
        </div>

        {feedback && (
          <div className="rounded-xl border border-sage-olive/50 bg-sage-olive/15 p-3 text-xs text-deep-jamun">
            {feedback}
          </div>
        )}

        {recommended.length === 0 ? (
          <Card className="py-8 text-center space-y-3">
            <p className="text-sm text-coffee-brown">
              No circles listed in {profile?.city} yet—be the first to start one or
              browse all cities!
            </p>
            <div className="flex justify-center gap-3">
              <Link to="/app/discover">
                <Button variant="outline">Browse All Cities</Button>
              </Link>
              <Link to="/creator/create">
                <Button variant="primary">Create a Circle</Button>
              </Link>
            </div>
          </Card>
        ) : (
          <div className="grid gap-6 md:grid-cols-3">
            {recommended.map((comm) => (
              <CommunityCard
                key={comm.id}
                community={comm}
                onJoin={handleJoin}
                onLeave={handleLeave}
                busy={busyId === comm.id}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}