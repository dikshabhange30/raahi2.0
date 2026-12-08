import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Search, Sparkles } from 'lucide-react';
import apiClient from '../../api/client';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import CommunityCard from '../../components/ui/CommunityCard';

export default function MyCommunitiesPage() {
  const [joinedList, setJoinedList] = useState([]);
  const [capacity, setCapacity] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [message, setMessage] = useState('');

  const loadJoined = useCallback(async () => {
    setLoading(true);
    try {
      const [joinedRes, capRes] = await Promise.all([
        apiClient.get('/communities/my/joined'),
        apiClient.get('/communities/my/capacity'),
      ]);
      setJoinedList(joinedRes.data);
      setCapacity(capRes.data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadJoined();
  }, [loadJoined]);

  const handleLeave = async (communityId) => {
    setBusyId(communityId);
    setMessage('');
    try {
      const res = await apiClient.delete(`/communities/${communityId}/leave`);
      setMessage(res.data.message);
      await loadJoined();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-terracotta">
            Your Circles
          </p>
          <h1 className="font-display text-3xl font-semibold text-deep-jamun mt-1">
            My Joined Communities
          </h1>
        </div>

        <div className="flex items-center gap-3">
          {capacity && (
            <Badge tone="sage" className="py-1 px-3">
              {capacity.joined_count} / {capacity.max_joined_communities} Join Slots Used
            </Badge>
          )}
          <Link to="/app/discover">
            <Button variant="primary" className="py-2 px-4 text-xs">
              <Search className="h-3.5 w-3.5" />
              Find More
            </Button>
          </Link>
        </div>
      </div>

      {message && (
        <div className="rounded-xl border border-sage-olive/50 bg-sage-olive/15 p-3.5 text-sm text-deep-jamun">
          {message}
        </div>
      )}

      {loading ? (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2].map((n) => (
            <div
              key={n}
              className="h-52 rounded-xl border border-sandstone bg-surface/60 animate-pulse"
            />
          ))}
        </div>
      ) : joinedList.length === 0 ? (
        <Card className="py-12 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-muted-haldi/30 text-terracotta">
            <Sparkles className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h2 className="font-display text-xl font-semibold text-deep-jamun">
              You haven&apos;t joined any communities yet
            </h2>
            <p className="text-sm text-coffee-brown max-w-md mx-auto">
              Explore public and private circles in your city to ask questions, get
              local tips, and meet people speaking your language.
            </p>
          </div>
          <Link to="/app/discover" className="inline-block">
            <Button variant="primary">Browse Community Directory</Button>
          </Link>
        </Card>
      ) : (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {joinedList.map((comm) => (
            <CommunityCard
              key={comm.id}
              community={comm}
              onLeave={handleLeave}
              busy={busyId === comm.id}
            />
          ))}
        </div>
      )}
    </div>
  );
}