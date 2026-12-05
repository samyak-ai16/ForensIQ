import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ChevronLeft,
  ChevronRight,
  FolderKanban,
  LayoutDashboard,
  Link2,
  LogOut,
  Menu,
  Search,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { getHealthApi } from '@/api/auth';
import { RoleBadge } from '@/components/StatusBadge';
import { useAuth } from '@/features/auth/AuthContext';
import { getInitials } from '@/lib/format';

export function AppLayout() {
  const { user, logout, hasRole } = useAuth();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchValue, setSearchValue] = useState('');
  const searchInputRef = useRef<HTMLInputElement>(null);

  const { data: health } = useQuery({
    queryKey: ['health'],
    queryFn: getHealthApi,
    refetchInterval: 30_000,
    retry: false,
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        searchInputRef.current?.focus();
      }
      if (event.key === 'Escape') {
        setMobileOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const navItems = [
    {
      to: '/dashboard',
      label: 'Dashboard',
      icon: LayoutDashboard,
      visible: true,
    },
    {
      to: '/cases',
      label: 'Cases',
      icon: FolderKanban,
      visible: true,
    },
    {
      to: '/ledger',
      label: 'Ledger Audit',
      icon: Link2,
      visible: hasRole('supervisor', 'admin'),
    },
    {
      to: '/users',
      label: 'User Management',
      icon: Users,
      visible: hasRole('admin'),
    },
  ].filter((item) => item.visible);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchValue.trim();
    navigate(q ? `/cases?search=${encodeURIComponent(q)}` : '/cases');
  };

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const renderNavLinks = (showLabels: boolean) => (
    <nav aria-label="Primary navigation" className="flex-1 p-3 flex flex-col gap-1">
      {navItems.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          onClick={() => setMobileOpen(false)}
          className={({ isActive }) =>
            `flex items-center gap-3 px-3 py-2 rounded-md text-label-lg transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
              isActive
                ? 'bg-primary-container text-on-primary-container'
                : 'text-on-surface-muted hover:text-on-surface hover:bg-surface-container-high'
            }`
          }
        >
          {({ isActive }) => (
            <>
              <Icon
                className={`w-5 h-5 shrink-0 ${isActive ? 'text-primary' : ''}`}
                aria-hidden="true"
              />
              {showLabels && <span>{label}</span>}
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen flex bg-surface text-on-surface">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex flex-col ${
          collapsed ? 'w-16' : 'w-60'
        } bg-surface-container border-r border-outline-variant shrink-0 transition-all duration-surface-enter`}
      >
        <div className="h-16 px-3.5 flex items-center justify-between border-b border-outline-variant">
          <Link
            to="/dashboard"
            className="flex items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-md"
          >
            <div className="w-8 h-8 rounded-md bg-primary-container border border-primary/40 flex items-center justify-center text-primary shrink-0">
              <ShieldCheck className="w-5 h-5" aria-hidden="true" />
            </div>
            {!collapsed && (
              <span className="text-title-md text-on-surface tracking-tight">ForensIQ</span>
            )}
          </Link>
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="w-7 h-7 rounded-md inline-flex items-center justify-center text-on-surface-muted hover:text-on-surface hover:bg-surface-container-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        {renderNavLinks(!collapsed)}

        <div className="p-3 border-t border-outline-variant">
          <div className="px-2.5 py-2 rounded-md bg-surface-container-low border border-outline-variant flex items-center gap-2.5">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                health?.status === 'ok' ? 'bg-success' : 'bg-warning'
              }`}
              aria-hidden="true"
            />
            {!collapsed && (
              <span className="font-mono text-mono-sm text-on-surface-muted truncate">
                {health?.status === 'ok' ? 'API · Connected' : 'API · Checking'}
              </span>
            )}
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-50 w-64 bg-surface-container border-r border-outline-variant flex flex-col">
            <div className="h-16 px-4 flex items-center justify-between border-b border-outline-variant">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-5 h-5 text-primary" />
                <span className="text-title-md text-on-surface">ForensIQ</span>
              </div>
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileOpen(false)}
                className="p-1.5 rounded-md text-on-surface-muted hover:text-on-surface"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderNavLinks(true)}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 px-4 lg:px-6 bg-surface-container border-b border-outline-variant flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 flex-1 max-w-xl">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden w-9 h-9 rounded-md inline-flex items-center justify-center text-on-surface-muted hover:text-on-surface hover:bg-surface-container-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <Menu className="w-5 h-5" />
            </button>
            <form onSubmit={handleSearchSubmit} className="relative flex-1">
              <Search
                className="w-4 h-4 text-on-surface-muted absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                ref={searchInputRef}
                type="search"
                value={searchValue}
                onChange={(e) => setSearchValue(e.target.value)}
                aria-label="Search cases"
                placeholder="Search case numbers, titles, or descriptions..."
                className="w-full pl-9 pr-12 py-1.5 rounded-md bg-surface-container-low border border-outline text-body-sm text-on-surface placeholder:text-on-surface-subtle focus:outline-none focus:ring-2 focus:ring-primary"
              />
              <span className="hidden sm:inline-block absolute right-2.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded-sm bg-surface-container-high border border-outline-variant font-mono text-mono-sm text-on-surface-muted">
                ⌘K
              </span>
            </form>
          </div>

          <div className="flex items-center gap-3">
            {user && (
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-surface-container-high border border-outline flex items-center justify-center text-label-sm text-on-surface">
                  {getInitials(user.name)}
                </div>
                <div className="hidden sm:flex flex-col items-start">
                  <span className="text-label-lg text-on-surface leading-none">{user.name}</span>
                  <div className="mt-1">
                    <RoleBadge role={user.role} />
                  </div>
                </div>
              </div>
            )}

            <div className="h-6 w-px bg-outline-variant" aria-hidden="true" />

            <button
              type="button"
              onClick={handleLogout}
              title="Sign out"
              aria-label="Sign out"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-label-lg text-on-surface-muted hover:text-on-surface hover:bg-surface-container-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden md:inline">Sign out</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
