import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, MessageSquareText } from 'lucide-react';
import apiClient from '../../api/client';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';

export default function CreatorDiscussionsPage() {
  const [owned, setOwned] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiClient
      .get('/communities/my/owned')
      .then((res) => setOwned(res.data))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-terracotta">
          Content &amp; Announcements
        </p>
        <h1 className="font-display text-3xl font-semibold text-deep-jamun mt-1">
          Community Discussions &amp; Announcements
        </h1>
        <p className="text-sm text-coffee-brown mt-1">
          Open any of your circles to post official announcements, pin guides, and
          moderate threads.
        </p>
      </div>

      {loading ? (
        <div className="h-40 rounded-xl border border-sandstone bg-surface/60 animate-pulse" />
      ) : owned.length === 0 ? (
        <Card className="py-10 text-center space-y-3">
          <MessageSquareText className="h-8 w-8 text-terracotta mx-auto" />
          <p className="text-sm text-coffee-brown">
            Create a community first to publish announcements and manage discussions.
          </p>
          <Link to="/creator/create" className="inline-block">
            <Button variant="primary">Create Community</Button>
          </Link>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {owned.map((comm) => (
            <Card key={comm.id} className="flex flex-col justify-between space-y-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <Badge tone="terracotta">{comm.city}</Badge>
                  <Badge tone="sage">{comm.active_member_count} members</Badge>
                </div>
                <h2 className="font-display text-xl font-semibold text-deep-jamun">
                  {comm.name}
                </h2>
                <p className="text-xs text-coffee-brown line-clamp-2">
                  {comm.description}
                </p>
              </div>
              <Link to={`/app/communities/${comm.id}`}>
                <Button variant="primary" className="w-full text-xs py-2">
                  Open Feed &amp; Post Announcement
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}