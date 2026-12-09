import { useState } from 'react';
import { Outlet, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ShieldCheck,
  LayoutDashboard,
  BarChart3,
  Flag,
  Scale,
  Users,
  Building2,
  UserCheck,
  CreditCard,
  Receipt,
  KeyRound,
  ScrollText,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const PLATFORM_SECTIONS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'analytics', label: 'Platform Intelligence', icon: BarChart3 },
  { id: 'reports', label: 'Safety Reports', icon: Flag },
  { id: 'appeals', label: 'Appeals & Disputes', icon: Scale },
  { id: 'users', label: 'Users & Creators', icon: Users },
  { id: 'communities', label: 'Communities', icon: Building2 },
  { id: 'gender', label: 'Gender Corrections', icon: UserCheck },
  { id: 'plans', label: 'Subscription Plans', icon: CreditCard },
  { id: 'payments', label: 'Payments Ledger', icon: Receipt },
  { id: 'staff', label: 'Platform Staff (RBAC)', icon: KeyRound },
  { id: 'audit', label: 'Audit Logs', icon: ScrollText },
];

export default function PlatformControlLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeSection = searchParams.get('tab') || 'overview';
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleSelectSection = (sectionId) => {
    setSearchParams({ tab: sectionId });
    setMobileOpen(false);
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const SidebarContent = () => (
    <div className="flex h-full flex-col justify-between p-4 text-old-paper">
      <div className="space-y-6">
        {/* Control Center Header */}
        <div className="flex items-center justify-between px-2 pt-1">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-terracotta text-surface">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div>
              <span className="font-display text-lg font-semibold text-old-paper leading-none block">
                Raahi Control
              </span>
              <span className="text-[10px] uppercase tracking-widest text-muted-haldi font-semibold">
                Platform Governance
              </span>
            </div>
          </div>
          <button
            onClick={() => setMobileOpen(false)}
            className="lg:hidden text-sandstone hover:text-old-paper"
            aria-label="Close menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Active Staff Role Badge */}
        <div className="rounded-lg border border-sandstone/20 bg-surface/5 p-3 text-xs space-y-1">
          <p className="font-semibold text-old-paper truncate">
            {user?.profile?.full_name}
          </p>
          <p className="text-[11px] text-muted-haldi font-mono">
            {user?.platform_roles?.join(', ')}
          </p>
        </div>

        {/* Navigation Sections */}
        <nav className="space-y-1">
          {PLATFORM_SECTIONS.map(({ id, label, icon: Icon }) => {
            const isActive = activeSection === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleSelectSection(id)}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-terracotta text-surface'
                    : 'text-sandstone hover:bg-surface/10 hover:text-old-paper'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-sandstone/20 pt-4">
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-sandstone hover:bg-surface/10 hover:text-muted-haldi transition-colors cursor-pointer"
        >
          <LogOut className="h-4 w-4" />
          <span>Sign out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-old-paper text-deep-jamun flex">
      {/* Deep Jamun Desktop Sidebar */}
      <aside className="hidden lg:block w-68 shrink-0 bg-deep-jamun">
        <div className="sticky top-0 h-screen overflow-y-auto">
          <SidebarContent />
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-deep-jamun/50"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-50 w-68 bg-deep-jamun h-full overflow-y-auto">
            <SidebarContent />
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="lg:hidden flex items-center justify-between bg-deep-jamun text-old-paper px-4 py-3">
          <button
            onClick={() => setMobileOpen(true)}
            className="flex items-center gap-2"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
            <span className="font-display text-lg font-semibold">
              Raahi Control
            </span>
          </button>
          <span className="text-xs text-muted-haldi capitalize">
            {activeSection}
          </span>
        </header>

        <main className="flex-1 mx-auto w-full max-w-6xl px-4 py-8 sm:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}