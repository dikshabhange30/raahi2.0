import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PlusCircle, Users, Settings, Lock, Globe } from 'lucide-react';
import apiClient from '../../api/client';
import Card from '../../components/ui/Card';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';

export default function CreatorOverviewPage() {
  const [owned, setOwned] = useState([]);
  const [capacity, setCapacity] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadCreatorStats = async () => {
      try {
        const [ownedRes, capRes] = await Promise.all([
          apiClient.get('/communities/my/owned'),
          apiClient.get('/communities/my/capacity'),
        ]);
        setOwned(ownedRes.data);
        setCapacity(capRes.data);
      } finally {
        setLoading(false);
      }
    };
    loadCreatorStats();
  }, []);

  const totalMembersAcrossOwned = owned.reduce(
    (sum, c) => sum + c.active_member_count,
    0
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-terracotta">
            Creator Overview
          </p>
          <h1 className="font-display text-3xl font-semibold text-deep-jamun mt-1">
            Your Communities &amp; Stewardship
          </h1>
        </div>

        <Link to="/creator/create">
          <Button variant="primary">
            <PlusCircle className="h-4 w-4" />
            Create Community
          </Button>
        </Link>
      </div>

      {/* Creator Metrics */}
      <div className="grid gap-6 md:grid-cols-3">
        <Card className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-coffee-brown">
              Creation Slots
            </span>
            <Badge tone="haldi">Free Plan</Badge>
          </div>
          <p className="font-display text-3xl font-semibold text-deep-jamun">
            {capacity?.created_count ?? 0}{' '}
            <span className="text-base font-normal text-coffee-brown">
              / {capacity?.max_created_communities ?? 4}
            </span>
          </p>
          <p className="text-xs text-coffee-brown">
            Active communities you lead.
          </p>
        </Card>

        <Card className="space-y-2">
          <span className="text-xs font-medium uppercase tracking-wider text-coffee-brown">
            Total Community Reach
          </span>
          <p className="font-display text-3xl font-semibold text-deep-jamun">
            {totalMembersAcrossOwned}
          </p>
          <p className="text-xs text-coffee-brown">
            Active members across all your circles.
          </p>
        </Card>

        <Card className="space-y-2">
          <span className="text-xs font-medium uppercase tracking-wider text-coffee-brown">
            Authority Scope
          </span>
          <p className="font-display text-lg font-semibold text-deep-jamun pt-1">
            Community Admin
          </p>
          <p className="text-xs text-coffee-brown">
            You manage members, rules, and join approvals for your own circles.
          </p>
        </Card>
      </div>

      {/* Owned Communities Table / Cards */}
      <div className="space-y-4">
        <h2 className="font-display text-2xl font-semibold text-deep-jamun">
          Communities You Own
        </h2>

        {loading ? (
          <div className="h-40 rounded-xl border border-sandstone bg-surface/60 animate-pulse" />
        ) : owned.length === 0 ? (
          <Card className="py-12 text-center space-y-3">
            <h3 className="font-display text-xl font-semibold text-deep-jamun">
              You haven&apos;t created a community yet
            </h3>
            <p className="text-sm text-coffee-brown max-w-md mx-auto">
              Start a local circle for your neighborhood, college, language group, or
              shared interest. You can create up to 4 on the free plan.
            </p>
            <Link to="/creator/create" className="inline-block pt-1">
              <Button variant="primary">Create Your First Community</Button>
            </Link>
          </Card>
        ) : (
          <div className="space-y-3">
            {owned.map((comm) => (
              <Card
                key={comm.id}
                padding="p-5"
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-lg font-semibold text-deep-jamun">
                      {comm.name}
                    </h3>
                    <Badge tone="terracotta">{comm.city}</Badge>
                    <Badge tone="sage">{comm.primary_language}</Badge>
                    <span className="inline-flex items-center gap-1 text-xs text-coffee-brown">
                      {comm.visibility === 'private' ? (
                        <>
                          <Lock className="h-3.5 w-3.5 text-terracotta" /> Private
                        </>
                      ) : (
                        <>
                          <Globe className="h-3.5 w-3.5 text-sage-olive" /> Public
                        </>
                      )}
                    </span>
                  </div>
                  <p className="text-xs text-coffee-brown line-clamp-1">
                    {comm.description}
                  </p>
                </div>

                <div className="flex items-center gap-4 shrink-0">
                  <span className="flex items-center gap-1.5 text-xs font-medium text-deep-jamun">
                    <Users className="h-4 w-4 text-terracotta" />
                    {comm.active_member_count} members
                  </span>
                  <Link to={`/creator/communities/${comm.id}`}>
                    <Button variant="secondary" className="py-2 px-3.5 text-xs">
                      <Settings className="h-3.5 w-3.5" />
                      Manage
                    </Button>
                  </Link>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}