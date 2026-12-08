import { useEffect, useState, useCallback } from 'react';
import { Search, Filter, RotateCcw } from 'lucide-react';
import apiClient from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import Card from '../../components/ui/Card';
import Input from '../../components/ui/Input';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import CommunityCard from '../../components/ui/CommunityCard';

export default function DiscoverCommunitiesPage() {
  const { user } = useAuth();
  const [communities, setCommunities] = useState([]);
  const [capacity, setCapacity] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const [filters, setFilters] = useState({
    search: '',
    city: '',
    language: '',
    category: '',
  });

  const loadData = useCallback(async (activeFilters) => {
    setLoading(true);
    try {
      const params = {};
      if (activeFilters.search.trim()) params.search = activeFilters.search.trim();
      if (activeFilters.city.trim()) params.city = activeFilters.city.trim();
      if (activeFilters.language.trim()) params.language = activeFilters.language.trim();
      if (activeFilters.category.trim()) params.category = activeFilters.category.trim();

      const [commRes, capRes] = await Promise.all([
        apiClient.get('/communities', { params }),
        apiClient.get('/communities/my/capacity'),
      ]);
      setCommunities(commRes.data);
      setCapacity(capRes.data);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.detail || 'Could not load communities.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData(filters);
  }, [loadData]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setFeedback({ type: '', text: '' });
    loadData(filters);
  };

  const handleResetFilters = () => {
    const empty = { search: '', city: '', language: '', category: '' };
    setFilters(empty);
    setFeedback({ type: '', text: '' });
    loadData(empty);
  };

  const handleUseMyCityAndLang = () => {
    const preset = {
      search: '',
      city: user?.profile?.city || '',
      language: user?.profile?.preferred_language || '',
      category: '',
    };
    setFilters(preset);
    setFeedback({ type: '', text: '' });
    loadData(preset);
  };

  const handleJoin = async (communityId, joinNote) => {
    setBusyId(communityId);
    setFeedback({ type: '', text: '' });
    try {
      const res = await apiClient.post(`/communities/${communityId}/join`, {
        join_note: joinNote || null,
      });
      setFeedback({ type: 'success', text: res.data.message });
      await loadData(filters);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.detail || 'Unable to join community.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleLeave = async (communityId) => {
    setBusyId(communityId);
    setFeedback({ type: '', text: '' });
    try {
      const res = await apiClient.delete(`/communities/${communityId}/leave`);
      setFeedback({ type: 'success', text: res.data.message });
      await loadData(filters);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.detail || 'Unable to leave community.',
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Capacity Indicator */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-terracotta">
            City &amp; Language Directory
          </p>
          <h1 className="font-display text-3xl font-semibold text-deep-jamun mt-1">
            Discover Communities
          </h1>
        </div>
        {capacity && (
          <Badge tone="sage" className="self-start sm:self-auto py-1 px-3">
            Joined Slots: {capacity.joined_count} / {capacity.max_joined_communities}
          </Badge>
        )}
      </div>

      {/* Filter Bar */}
      <Card padding="p-5">
        <form onSubmit={handleSearchSubmit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Input
              id="filter-search"
              placeholder="Search name or topic..."
              value={filters.search}
              onChange={(e) => setFilters({ ...filters, search: e.target.value })}
            />
            <Input
              id="filter-city"
              placeholder="City (e.g. Pune)"
              value={filters.city}
              onChange={(e) => setFilters({ ...filters, city: e.target.value })}
            />
            <Input
              id="filter-lang"
              placeholder="Language (e.g. Marathi)"
              value={filters.language}
              onChange={(e) =>
                setFilters({ ...filters, language: e.target.value })
              }
            />
            <Input
              id="filter-cat"
              placeholder="Category (e.g. Students)"
              value={filters.category}
              onChange={(e) =>
                setFilters({ ...filters, category: e.target.value })
              }
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button type="submit" variant="primary" className="py-2 px-4 text-xs">
              <Search className="h-3.5 w-3.5" />
              Search Circles
            </Button>
            <Button
              type="button"
              variant="outline"
              className="py-2 px-3.5 text-xs"
              onClick={handleUseMyCityAndLang}
            >
              <Filter className="h-3.5 w-3.5 text-terracotta" />
              Match My City &amp; Language
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="py-2 px-3 text-xs"
              onClick={handleResetFilters}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </Button>
          </div>
        </form>
      </Card>

      {/* Action Feedback Banner */}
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

      {/* Results Grid */}
      {loading ? (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-56 rounded-xl border border-sandstone bg-surface/60 animate-pulse"
            />
          ))}
        </div>
      ) : communities.length === 0 ? (
        <Card className="py-12 text-center space-y-2">
          <h2 className="font-display text-xl font-semibold text-deep-jamun">
            No communities matched your filters
          </h2>
          <p className="text-sm text-coffee-brown max-w-md mx-auto">
            Try clearing your filters or switch to Creator Mode to start the first
            circle for your city and language!
          </p>
        </Card>
      ) : (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {communities.map((comm) => (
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
  );
}