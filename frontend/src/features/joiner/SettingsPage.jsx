import { useEffect, useState } from 'react';
import { ShieldBan, Unlock } from 'lucide-react';
import apiClient from '../../api/client';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';

export default function SettingsPage() {
  const [blocked, setBlocked] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadBlocked = async () => {
    setLoading(true);
    try {
      const res = await apiClient.get('/users/me/blocked');
      setBlocked(res.data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBlocked();
  }, []);

  const handleUnblock = async (blockedId) => {
    await apiClient.delete(`/users/${blockedId}/block`);
    await loadBlocked();
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-terracotta">
          Privacy &amp; Safety
        </p>
        <h1 className="font-display text-3xl font-semibold text-deep-jamun mt-1">
          Account &amp; Safety Settings
        </h1>
      </div>

      <Card className="space-y-4">
        <div className="flex items-center gap-2 border-b border-sandstone pb-3">
          <ShieldBan className="h-5 w-5 text-terracotta" />
          <div>
            <h2 className="font-display text-xl font-semibold text-deep-jamun">
              Blocked Members
            </h2>
            <p className="text-xs text-coffee-brown">
              Blocked users cannot send you help requests or private messages.
            </p>
          </div>
        </div>

        {loading ? (
          <p className="text-xs text-coffee-brown animate-pulse">Loading...</p>
        ) : blocked.length === 0 ? (
          <p className="text-sm text-coffee-brown">
            You haven&apos;t blocked anyone.
          </p>
        ) : (
          <div className="space-y-2.5">
            {blocked.map((b) => (
              <div
                key={b.blocked_id}
                className="flex items-center justify-between rounded-lg border border-sandstone bg-old-paper/60 px-4 py-3 text-sm"
              >
                <div>
                  <p className="font-semibold text-deep-jamun">{b.full_name}</p>
                  <p className="text-xs text-coffee-brown">{b.city}</p>
                </div>
                <Button
                  variant="outline"
                  className="py-1.5 px-3 text-xs"
                  onClick={() => handleUnblock(b.blocked_id)}
                >
                  <Unlock className="h-3.5 w-3.5" />
                  Unblock
                </Button>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}