import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  MapPin,
  Languages,
  PlusCircle,
  AlertCircle,
  Compass,
  Sparkles,
  Users,
  ArrowRight,
} from 'lucide-react';
import apiClient from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import Card from '../../components/ui/Card';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';

export default function JoinerHomePage() {
  const { user } = useAuth();
  const profile = user?.profile;

  const [capacity, setCapacity] = useState(null);
  const [recommended, setRecommended] = useState([]);
  const [busyId, setBusyId] = useState(null);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const loadDashboard = useCallback(async () => {
    try {
      const [capRes, recRes] = await Promise.all([
        apiClient.get('/communities/my/capacity'),
        apiClient.get('/users/me/recommended-communities', {
          params: { limit: 6 },
        }),
      ]);
      setCapacity(capRes.data);
      setRecommended(recRes.data);
    } catch {
      // Ignore silent dashboard fetch failure
    }
  }, []);

  // Re-fetch recommendations whenever user updates interests, cities, or languages
  useEffect(() => {
    loadDashboard();
  }, [
    loadDashboard,
    profile?.onboarding_completed,
    profile?.interests?.length,
    profile?.preferred_cities?.length,
    profile?.languages?.length,
  ]);

  const handleJoin = async (communityId) => {
    setBusyId(communityId);
    setFeedback({ type: '', text: '' });
    try {
      const res = await apiClient.post(`/communities/${communityId}/join`, {});
      setFeedback({ type: 'success', text: res.data.message });
      await loadDashboard();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.detail || 'Unable to join community.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const displayCities = profile?.preferred_cities?.length
    ? profile.preferred_cities.join(', ')
    : profile?.city;

  const displayLanguages = profile?.languages?.length
    ? profile.languages.join(', ')
    : profile?.preferred_language;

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
            Exploring circles across{' '}
            <strong className="text-deep-jamun">{displayCities}</strong> in{' '}
            <strong className="text-deep-jamun">{displayLanguages}</strong>.
          </p>
        </div>

        <Link to="/creator/create">
          <Button variant="secondary">
            <PlusCircle className="h-4 w-4 text-muted-haldi" />
            Start a Community
          </Button>
        </Link>
      </div>

      {/* Gentle Reminder if Onboarding Popup was Dismissed */}
      {profile && !profile.onboarding_completed && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-terracotta/40 bg-terracotta/10 p-4">
          <div className="flex items-start gap-3">
            <Sparkles className="h-5 w-5 text-terracotta shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-deep-jamun">
                Complete your interests, languages &amp; preferred cities
              </p>
              <p className="text-xs text-coffee-brown">
                Pick at least 3 interests so Raahi can match you with the most relevant
                communities near you.
              </p>
            </div>
          </div>
          <Link to="/app/profile" className="shrink-0">
            <Button variant="primary" className="text-xs py-2 px-4">
              Complete Profile
            </Button>
          </Link>
        </div>
      )}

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

      {/* Live Account Capacity & Preferences Summary */}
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
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-coffee-brown">
              Your Interests
            </span>
            <Link
              to="/app/profile"
              className="text-xs font-semibold text-terracotta hover:underline"
            >
              Edit
            </Link>
          </div>
          {profile?.interests?.length ? (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {profile.interests.slice(0, 5).map((interest) => (
                <Badge key={interest} tone="sandstone" className="text-[11px]">
                  {interest}
                </Badge>
              ))}
              {profile.interests.length > 5 && (
                <Badge tone="haldi" className="text-[11px]">
                  +{profile.interests.length - 5} more
                </Badge>
              )}
            </div>
          ) : (
            <div className="pt-1 space-y-1.5 text-xs text-coffee-brown">
              <p className="flex items-center gap-1.5 text-deep-jamun font-medium">
                <MapPin className="h-3.5 w-3.5 text-terracotta" />
                {displayCities}
              </p>
              <p className="flex items-center gap-1.5 text-deep-jamun font-medium">
                <Languages className="h-3.5 w-3.5 text-sage-olive" />
                {displayLanguages}
              </p>
            </div>
          )}
        </Card>
      </div>

      {/* Interest-Based Recommended Communities */}
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-semibold text-deep-jamun">
              {profile?.interests?.length
                ? 'Recommended for Your Interests'
                : `Circles in ${profile?.city}`}
            </h2>
            <p className="text-xs text-coffee-brown">
              Ranked by your selected interests, preferred cities, and languages.
            </p>
          </div>
          <Link to="/app/discover">
            <Button variant="outline" className="text-xs py-2 px-3.5">
              <Compass className="h-3.5 w-3.5" />
              Explore All
            </Button>
          </Link>
        </div>

        {feedback.text && (
          <div
            className={`rounded-xl border p-3 text-xs ${
              feedback.type === 'error'
                ? 'border-terracotta bg-terracotta/10 text-terracotta-dark'
                : 'border-sage-olive/50 bg-sage-olive/15 text-deep-jamun'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {recommended.length === 0 ? (
          <Card className="py-8 text-center space-y-3">
            <p className="text-sm text-coffee-brown">
              No matching circles found yet — be the first to start one or browse all
              communities!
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
              <Card
                key={comm.id}
                className="flex flex-col justify-between space-y-4"
              >
                <div className="space-y-2.5">
                  {/* Match Reason Badges */}
                  {comm.match_reasons?.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {comm.match_reasons.map((reason) => (
                        <Badge
                          key={reason}
                          tone="haldi"
                          className="text-[10px] py-0.5 px-2"
                        >
                          <Sparkles className="h-2.5 w-2.5" />
                          {reason}
                        </Badge>
                      ))}
                    </div>
                  )}

                  <div>
                    <Link
                      to={`/app/communities/${comm.id}`}
                      className="font-display text-xl font-semibold text-deep-jamun hover:text-terracotta transition-colors"
                    >
                      {comm.name}
                    </Link>
                    <p className="text-xs text-coffee-brown mt-1 line-clamp-2 leading-relaxed">
                      {comm.description}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-coffee-brown pt-1">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3 w-3 text-terracotta" />
                      {comm.city}
                    </span>
                    <span>•</span>
                    <span className="inline-flex items-center gap-1">
                      <Languages className="h-3 w-3 text-sage-olive" />
                      {comm.primary_language}
                    </span>
                    <span>•</span>
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3 w-3" />
                      {comm.active_member_count}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-sandstone">
                  {comm.is_owner || comm.is_joined ? (
                    <Link
                      to={`/app/communities/${comm.id}`}
                      className="w-full"
                    >
                      <Button variant="outline" className="w-full py-2 text-xs">
                        {comm.is_owner ? 'Manage Circle' : 'Open Circle'}
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    </Link>
                  ) : (
                    <>
                      <Button
                        variant="primary"
                        className="flex-1 py-2 text-xs"
                        disabled={busyId === comm.id}
                        onClick={() => handleJoin(comm.id)}
                      >
                        {busyId === comm.id
                          ? 'Joining...'
                          : comm.visibility === 'private'
                          ? 'Request Join'
                          : 'Join Circle'}
                      </Button>
                      <Link to={`/app/communities/${comm.id}`}>
                        <Button variant="ghost" className="py-2 px-2.5 text-xs">
                          View
                        </Button>
                      </Link>
                    </>
                  )}
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}