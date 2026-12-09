import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Compass,
  LayoutDashboard,
  Users,
  PlusCircle,
  MessageSquareText,
  ShieldAlert,
  BarChart3,
  CreditCard,
  LogOut,
  Menu,
  X,
  ArrowLeftRight,
  
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const CREATOR_NAV_ITEMS = [
  { to: '/creator', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/creator/communities', label: 'My Communities', icon: Users },
  { to: '/creator/create', label: 'Create Community', icon: PlusCircle },
  { to: '/creator/discussions', label: 'Discussions', icon: MessageSquareText },
  { to: '/creator/reports', label: 'Reports', icon: ShieldAlert },
  { to: '/creator/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/creator/subscription', label: 'Subscription', icon: CreditCard },
  
];

export default function CreatorLayout() {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const SidebarContent = () => (
    <div className="flex h-full flex-col justify-between p-4">
      <div className="space-y-5">
        {/* Brand */}
        <div className="flex items-center justify-between px-2 pt-1">
          <Link to="/creator" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-terracotta text-surface">
              <Compass className="h-4 w-4" />
            </span>
            <div>
              <span className="font-display text-xl font-semibold text-deep-jamun leading-none block">
                Raahi
              </span>
              <span className="text-[10px] uppercase tracking-wider text-terracotta font-semibold">
                Creator Studio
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

        {/* Mode Switcher back to Joiner */}
        <Link
          to="/app"
          onClick={() => setMobileOpen(false)}
          className="flex items-center justify-between rounded-lg border border-sandstone bg-old-paper px-3 py-2 text-xs font-semibold text-deep-jamun hover:border-sage-olive transition-colors"
        >
          <span>Switch to Joiner Mode</span>
          <ArrowLeftRight className="h-3.5 w-3.5 text-sage-olive" />
        </Link>

        {/* Navigation Links */}
        <nav className="space-y-1">
          {CREATOR_NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-deep-jamun text-old-paper'
                    : 'text-coffee-brown hover:bg-old-paper hover:text-deep-jamun'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{label}</span>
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
            <span className="font-display text-lg font-semibold">Creator Studio</span>
          </button>
          <Link
            to="/app"
            className="text-xs font-semibold text-sage-olive hover:underline"
          >
            Joiner Mode →
          </Link>
        </header>

        <main className="flex-1 mx-auto w-full max-w-5xl px-4 py-8 sm:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}