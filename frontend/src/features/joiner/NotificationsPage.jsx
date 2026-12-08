import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CheckCheck } from 'lucide-react';
import apiClient from '../../api/client';
import { useSocket } from '../../context/SocketContext';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';

export default function NotificationsPage() {
  const { refreshUnreadNotifications } = useSocket();
  const [items, setItems] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get('/notifications');
      setItems(res.data.items);
      setUnreadCount(res.data.unread_count);
      await refreshUnreadNotifications();
    } finally {
      setLoading(false);
    }
  }, [refreshUnreadNotifications]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const handleMarkRead = async (id) => {
    await apiClient.post(`/notifications/${id}/read`);
    await loadNotifications();
  };

  const handleMarkAllRead = async () => {
    await apiClient.post('/notifications/read-all');
    await loadNotifications();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-terracotta">
            Activity &amp; Alerts
          </p>
          <h1 className="font-display text-3xl font-semibold text-deep-jamun mt-1">
            Notifications
          </h1>
        </div>

        {unreadCount > 0 && (
          <Button
            variant="outline"
            className="py-2 px-3.5 text-xs self-start sm:self-auto"
            onClick={handleMarkAllRead}
          >
            <CheckCheck className="h-3.5 w-3.5 text-sage-olive" />
            Mark All as Read ({unreadCount})
          </Button>
        )}
      </div>

      {loading ? (
        <div className="h-44 rounded-xl border border-sandstone bg-surface/60 animate-pulse" />
      ) : items.length === 0 ? (
        <Card className="py-12 text-center space-y-2">
          <Bell className="h-7 w-7 text-terracotta mx-auto" />
          <h2 className="font-display text-xl font-semibold text-deep-jamun">
            All caught up
          </h2>
          <p className="text-sm text-coffee-brown">
            You will be notified here when someone sends or accepts a help
            request.
          </p>
        </Card>
      ) : (
        <div className="space-y-3">
          {items.map((n) => (
            <Card
              key={n.id}
              padding="p-4"
              className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                !n.is_read ? 'border-terracotta/50 bg-surface' : 'opacity-85'
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  {!n.is_read && <Badge tone="terracotta">New</Badge>}
                  <p className="text-sm font-semibold text-deep-jamun">
                    {n.title}
                  </p>
                </div>
                <p className="text-xs text-coffee-brown">{n.body}</p>
                <p className="text-[11px] text-dusty-stone">
                  {new Date(n.created_at).toLocaleString('en-IN')}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {n.link_url && (
                  <Link
                    to={n.link_url}
                    onClick={() => !n.is_read && handleMarkRead(n.id)}
                  >
                    <Button variant="primary" className="py-1.5 px-3 text-xs">
                      Open
                    </Button>
                  </Link>
                )}
                {!n.is_read && (
                  <Button
                    variant="ghost"
                    className="py-1.5 px-2.5 text-xs"
                    onClick={() => handleMarkRead(n.id)}
                  >
                    Mark read
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}