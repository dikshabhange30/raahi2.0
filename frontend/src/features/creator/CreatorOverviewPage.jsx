import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  PlusCircle,
  Users,
  Settings,
  Lock,
  Globe,
  MessageSquare,
} from 'lucide-react';
import apiClient from '../../api/client';
import { getMediaUrl } from '../../utils/media';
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
            Creator Mode
          </p>
          <h1 className="font-display text-3xl font-semibold text-deep-jamun mt-1">
            Your Communities &amp; Group Chats
          </h1>
          <p className="text-sm text-coffee-brown mt-1">
            Click any community below to open its group chat, see all members, or
            update its cover photo and rules.
          </p>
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
            <Badge tone="haldi">Active</Badge>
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
            Group Stewardship
          </span>
          <p className="font-display text-lg font-semibold text-deep-jamun pt-1">
            Creator &amp; Group Admin
          </p>
          <p className="text-xs text-coffee-brown">
            Chat directly with members, upload cover photos, and approve join requests.
          </p>
        </Card>
      </div>

      {/* Owned Communities Cards */}
      <div className="space-y-4">
        <h2 className="font-display text-2xl font-semibold text-deep-jamun">
          Your Created Communities ({owned.length})
        </h2>

        {loading ? (
          <div className="grid gap-5 md:grid-cols-2">
            {[1, 2].map((n) => (
              <div
                key={n}
                className="h-56 rounded-xl border border-sandstone bg-surface/60 animate-pulse"
              />
            ))}
          </div>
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
          <div className="grid gap-6 md:grid-cols-2">
            {owned.map((comm) => {
              const coverUrl = getMediaUrl(comm.image_url);
              return (
                <Card
                  key={comm.id}
                  padding="p-0"
                  className="overflow-hidden flex flex-col justify-between hover:border-terracotta transition-colors"
                >
                  {/* Clickable Cover Photo + Info -> Opens WhatsApp-Style Group Chat */}
                  <Link
                    to={`/creator/communities/${comm.id}`}
                    className="block group"
                  >
                    <div className="relative h-32 w-full bg-deep-jamun overflow-hidden">
                      {coverUrl ? (
                        <img
                          src={coverUrl}
                          alt={comm.name}
                          className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <div className="h-full w-full bg-gradient-to-br from-deep-jamun via-coffee-brown to-terracotta/85 flex items-end p-4">
                          <span className="font-display text-xs uppercase tracking-widest text-muted-haldi">
                            {comm.category} • {comm.city}
                          </span>
                        </div>
                      )}
                      <div className="absolute top-3 right-3">
                        <Badge tone={comm.visibility === 'private' ? 'haldi' : 'sage'}>
                          {comm.visibility === 'private' ? (
                            <span className="inline-flex items-center gap-1">
                              <Lock className="h-3 w-3" /> Private
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1">
                              <Globe className="h-3 w-3" /> Public
                            </span>
                          )}
                        </Badge>
                      </div>
                    </div>

                    <div className="p-5 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-xl font-semibold text-deep-jamun group-hover:text-terracotta transition-colors">
                          {comm.name}
                        </h3>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone="terracotta">{comm.city}</Badge>
                        <Badge tone="sage">{comm.primary_language}</Badge>
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-deep-jamun">
                          <Users className="h-3.5 w-3.5 text-terracotta" />
                          {comm.active_member_count} members
                        </span>
                      </div>
                      <p className="text-xs text-coffee-brown line-clamp-2 leading-relaxed">
                        {comm.description}
                      </p>
                    </div>
                  </Link>

                  <div className="border-t border-sandstone bg-old-paper/50 px-5 py-3 flex items-center justify-between gap-2">
                    <Link
                      to={`/creator/communities/${comm.id}`}
                      className="flex-1"
                    >
                      <Button variant="primary" className="w-full py-2 text-xs">
                        <MessageSquare className="h-3.5 w-3.5" />
                        Open Group Chat
                      </Button>
                    </Link>
                    <Link to={`/creator/communities/${comm.id}?tab=settings`}>
                      <Button variant="outline" className="py-2 px-3 text-xs">
                        <Settings className="h-3.5 w-3.5" />
                        Cover &amp; Settings
                      </Button>
                    </Link>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}