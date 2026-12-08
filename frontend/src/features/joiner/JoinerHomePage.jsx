import { Link } from 'react-router-dom';
import { MapPin, Languages, Users, PlusCircle, AlertCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import Card from '../../components/ui/Card';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';

export default function JoinerHomePage() {
  const { user } = useAuth();
  const profile = user?.profile;
  const entitlement = user?.entitlement;

  return (
    <div className="space-y-8">
      {/* Welcome Banner */}
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-widest text-terracotta">
          Joiner Home
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-deep-jamun">
          Namaste, {profile?.full_name}
        </h1>
        <p className="text-sm text-coffee-brown">
          Exploring communities in <strong className="text-deep-jamun">{profile?.city}</strong>{' '}
          speaking <strong className="text-deep-jamun">{profile?.preferred_language}</strong>.
        </p>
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
                Email verification is required before creating or joining communities in Phase 4.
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

      {/* Account Entitlements & Local Context */}
      <div className="grid gap-6 md:grid-cols-3">
        <Card className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-coffee-brown">
              Joining Capacity
            </span>
            <Badge tone="sage">Free Plan</Badge>
          </div>
          <p className="font-display text-3xl font-semibold text-deep-jamun">
            0 <span className="text-base font-normal text-coffee-brown">/ {entitlement?.max_joined_communities ?? 6}</span>
          </p>
          <p className="text-xs text-coffee-brown">
            Active communities you have joined.
          </p>
        </Card>

        <Card className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-coffee-brown">
              Creator Capacity
            </span>
            <Badge tone="haldi">Free Plan</Badge>
          </div>
          <p className="font-display text-3xl font-semibold text-deep-jamun">
            0 <span className="text-base font-normal text-coffee-brown">/ {entitlement?.max_created_communities ?? 4}</span>
          </p>
          <p className="text-xs text-coffee-brown">
            Separate from your 6 joining slots.
          </p>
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

      {/* Next Phase Preview */}
      <Card className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-display text-xl font-semibold text-deep-jamun">
            Ready for Phase 4: Community Creation &amp; Discovery
          </h2>
          <p className="text-sm text-coffee-brown">
            Your identity, city/language preferences, and free slot limits (4 create / 6 join) are live.
          </p>
        </div>
        <div className="flex gap-3">
          <Link to="/app/profile">
            <Button variant="outline">
              <Users className="h-4 w-4" />
              Edit Profile
            </Button>
          </Link>
          <Link to="/app/discover">
            <Button variant="primary">
              <PlusCircle className="h-4 w-4" />
              Explore Circles
            </Button>
          </Link>
        </div>
      </Card>
    </div>
  );
}