import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Compass,
  Home,
  Search,
  Users,
  MessageSquare,
  HandHelping,
  Bell,
  Bookmark,
  User,
  CreditCard,
  Settings,
  LogOut,
  Menu,
  X,
  MapPin,
  Languages,
  ArrowLeftRight,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import Avatar from '../components/ui/Avatar';
import CompleteProfileModal from '../components/ui/CompleteProfileModal';

const NAV_ITEMS = [
  { to: '/app', label: 'Home', icon: Home, end: true },
  { to: '/app/discover', label: 'Discover', icon: Search },
  { to: '/app/communities', label: 'My Communities', icon: Users },
  { to: '/app/messages', label: 'Messages', icon: MessageSquare },
  { to: '/app/help-requests', label: 'Help Requests', icon: HandHelping },
  { to: '/app/notifications', label: 'Notifications', icon: Bell, showBadge: true },
  { to: '/app/saved', label: 'Saved Posts', icon: Bookmark },
  { to: '/app/profile', label: 'Profile', icon: User },
  { to: '/app/subscription', label: 'Subscriptions', icon: CreditCard },
  { to: '/app/settings', label: 'Settings', icon: Settings },
];

export default function JoinerLayout() {
  const { user, logout } = useAuth();
  const { unreadNotifications } = useSocket();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);

  useEffect(() => {
    if (!user?.id || !user?.profile) return;
    if (user.profile.onboarding_completed) {
      setShowOnboarding(false);
      return;
    }
    const dismissKey = `raahi_onboarding_dismissed_${user.id}`;
    if (!sessionStorage.getItem(dismissKey)) {
      setShowOnboarding(true);
    }
  }, [user?.id, user?.profile?.onboarding_completed]);

  const handleCloseOnboarding = (completed) => {
    if (!completed && user?.id) {
      sessionStorage.setItem(`raahi_onboarding_dismissed_${user.id}`, '1');
    }
    setShowOnboarding(false);
  };

  const handleLogout = async () => {
    if (user?.id) {
      sessionStorage.removeItem(`raahi_onboarding_dismissed_${user.id}`);
    }
    await logout();
    navigate('/login');
  };

  const SidebarContent = () => (
    <div className="flex h-full flex-col justify-between p-4">
      <div className="space-y-5">
        <div className="flex items-center justify-between px-2 pt-1">
          <Link to="/app" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-deep-jamun text-old-paper">
              <Compass className="h-4 w-4 text-muted-haldi" />
            </span>
            <div>
              <span className="font-display text-xl font-semibold text-deep-jamun leading-none block">
                Raahi
              </span>
              <span className="text-[10px] uppercase tracking-wider text-sage-olive font-semibold">
                Joiner Mode
              </span>
            </div>
          </Link>
          <button
            onClick={() => setMobileOpen(false)}
            className="lg:hidden text-coffee-brown hover:text-deep-jamun"
            aria-label="Close menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <Link
          to="/creator"
          onClick={() => setMobileOpen(false)}
          className="flex items-center justify-between rounded-lg border border-sandstone bg-old-paper px-3 py-2 text-xs font-semibold text-deep-jamun hover:border-terracotta transition-colors"
        >
          <span>Switch to Creator Mode</span>
          <ArrowLeftRight className="h-3.5 w-3.5 text-terracotta" />
        </Link>

        {user?.profile && (
          <Link
            to="/app/profile"
            onClick={() => setMobileOpen(false)}
            className="block rounded-lg border border-sandstone bg-old-paper/60 p-3 text-xs space-y-2 hover:border-terracotta/60 transition-colors"
          >
            <div className="flex items-center gap-2.5">
              <Avatar
                src={user.profile.avatar_url}
                name={user.profile.full_name}
                size="sm"
              />
              <p className="font-semibold text-deep-jamun truncate">
                {user.profile.full_name}
              </p>
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-coffee-brown">
                <MapPin className="h-3.5 w-3.5 text-terracotta shrink-0" />
                <span className="truncate">
                  {user.profile.preferred_cities?.length
                    ? user.profile.preferred_cities.join(', ')
                    : user.profile.city}
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-coffee-brown">
                <Languages className="h-3.5 w-3.5 text-sage-olive shrink-0" />
                <span className="truncate">
                  {user.profile.languages?.length
                    ? user.profile.languages.join(', ')
                    : user.profile.preferred_language}
                </span>
              </div>
            </div>
          </Link>
        )}

        <nav className="space-y-1">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end, showBadge }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-terracotta text-surface'
                    : 'text-coffee-brown hover:bg-old-paper hover:text-deep-jamun'
                }`
              }
            >
              <span className="flex items-center gap-3">
                <Icon className="h-4 w-4 shrink-0" />
                <span>{label}</span>
              </span>
              {showBadge && unreadNotifications > 0 && (
                <span className="rounded-full bg-muted-haldi px-2 py-0.5 text-[11px] font-bold text-deep-jamun">
                  {unreadNotifications}
                </span>
              )}
            </NavLink>
          ))}
        </nav>
      </div>

      <div className="border-t border-sandstone pt-4">
        <button
          onClick={handleLogout}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-coffee-brown hover:bg-old-paper hover:text-terracotta-dark transition-colors cursor-pointer"
        >
          <LogOut className="h-4 w-4" />
          <span>Sign out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-old-paper text-deep-jamun flex">
      <aside className="hidden lg:block w-64 shrink-0 border-r border-sandstone bg-surface">
        <div className="sticky top-0 h-screen overflow-y-auto">
          <SidebarContent />
        </div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-deep-jamun/40"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-50 w-64 bg-surface border-r border-sandstone h-full overflow-y-auto">
            <SidebarContent />
          </aside>
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="lg:hidden flex items-center justify-between border-b border-sandstone bg-surface px-4 py-3">
          <button
            onClick={() => setMobileOpen(true)}
            className="flex items-center gap-2 text-deep-jamun"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
            <span className="font-display text-lg font-semibold">Raahi</span>
          </button>
          <Link
            to="/creator"
            className="text-xs font-semibold text-terracotta hover:underline"
          >
            Creator Mode →
          </Link>
        </header>

        <main className="flex-1 mx-auto w-full max-w-5xl px-4 py-8 sm:px-8">
          <Outlet />
        </main>
      </div>

      {showOnboarding && (
        <CompleteProfileModal onClose={handleCloseOnboarding} />
      )}
    </div>
  );
}