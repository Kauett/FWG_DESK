import * as React from 'react';
import {
  Bell,
  Calendar,
  ChevronLeft,
  ChevronRight,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Settings,
  Shield,
  Sun,
  Ticket,
  Truck,
  Users,
  UsersRound,
  X,
} from 'lucide-react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { useTheme } from '@/hooks/useTheme';
import { STORAGE_KEYS, USER_ROLE_LABELS } from '@/lib/constants';
import { cn } from '@/lib/utils';
import { UserRole } from '@/types';

interface NavItem {
  label: string;
  to: string;
  icon: typeof LayoutDashboard;
  adminOnly?: boolean;
}

const SIDEBAR_ITEMS: NavItem[] = [
  { label: 'Dashboard', to: '/admin/dashboard', icon: LayoutDashboard },
  { label: 'Chamados', to: '/admin/tickets', icon: Ticket },
  { label: 'Clientes', to: '/admin/customers', icon: Users },
  { label: 'Equipes', to: '/admin/teams', icon: UsersRound },
  { label: 'Veículos', to: '/admin/vehicles', icon: Truck },
  { label: 'Agenda', to: '/admin/schedule', icon: Calendar },
  { label: 'Administração', to: '/admin/administration', icon: Shield, adminOnly: true },
  { label: 'Configurações', to: '/admin/settings', icon: Settings },
];

const MOBILE_PRIMARY_ITEMS: NavItem[] = [
  { label: 'Início', to: '/admin/dashboard', icon: LayoutDashboard },
  { label: 'Chamados', to: '/admin/tickets', icon: Ticket },
  { label: 'Clientes', to: '/admin/customers', icon: Users },
  { label: 'Equipes', to: '/admin/teams', icon: UsersRound },
];

export function AdminLayout() {
  const { user, logout } = useAuth();
  const visibleSidebarItems = React.useMemo(
    () =>
      SIDEBAR_ITEMS.filter(
        (item) =>
          !item.adminOnly ||
          user?.role === UserRole.ADMIN ||
          user?.role === UserRole.MANAGER,
      ),
    [user?.role],
  );
  const { isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();

  const [collapsed, setCollapsed] = React.useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.SIDEBAR_COLLAPSED) === 'true';
    } catch {
      return false;
    }
  });

  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const [userMenuOpen, setUserMenuOpen] = React.useState(false);
  const userMenuRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    setMobileMenuOpen(false);
    setUserMenuOpen(false);
  }, [location.pathname]);

  React.useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const toggleSidebar = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(STORAGE_KEYS.SIDEBAR_COLLAPSED, String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="flex min-h-dvh bg-background text-foreground">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'hidden md:flex md:flex-col md:sticky md:top-0 md:h-dvh md:shrink-0 border-r border-border bg-card transition-all duration-200',
          collapsed ? 'w-[76px]' : 'w-64',
        )}
      >
        {/* Brand */}
        <div
          className={cn(
            'flex h-16 items-center border-b border-border px-4',
            collapsed ? 'justify-center' : 'justify-between',
          )}
        >
          <div className="flex items-center gap-2.5 overflow-hidden">
            <img
              src="/logo.png"
              alt="FWG"
              className={cn(
                'object-contain transition-all duration-200 rounded',
                collapsed ? 'h-7 w-7 object-left overflow-hidden' : 'h-8 w-auto max-w-[130px]'
              )}
            />
            {!collapsed && (
              <div className="min-w-0">
                <span className="block truncate text-[11px] font-medium text-muted-foreground">
                  {(user as { organization_name?: string } | null)?.organization_name ||
                    user?.organization?.name ||
                    'Service Desk'}
                </span>
              </div>
            )}
          </div>

          {!collapsed && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={toggleSidebar}
              aria-label="Recolher menu"
              className="h-8 w-8 text-muted-foreground"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
          )}
        </div>

        {/* Expand button when collapsed */}
        {collapsed && (
          <div className="flex justify-center pt-3">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={toggleSidebar}
              aria-label="Expandir menu"
              className="h-8 w-8 text-muted-foreground"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        )}

        {/* Navigation links */}
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {visibleSidebarItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                title={collapsed ? item.label : undefined}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all',
                    collapsed && 'justify-center px-2',
                    isActive
                      ? 'bg-primary text-white shadow-sm shadow-primary/25'
                      : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                  )
                }
              >
                <Icon className="h-5 w-5 shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </NavLink>
            );
          })}
        </nav>

        {/* Sidebar Footer */}
        <div className="border-t border-border p-3">
          <button
            type="button"
            onClick={() => void handleLogout()}
            title={collapsed ? 'Sair' : undefined}
            className={cn(
              'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/50 dark:hover:text-red-400',
              collapsed && 'justify-center px-2',
            )}
          >
            <LogOut className="h-5 w-5 shrink-0" />
            {!collapsed && <span>Sair da conta</span>}
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Header */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-border bg-card/90 px-4 backdrop-blur-md safe-top sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/logo.png"
              alt="FWG"
              className="h-7 w-auto max-w-[100px] object-contain rounded md:hidden"
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-foreground md:text-base">
                {user?.organization?.name || 'FWG Service Desk'}
              </p>
              <p className="hidden text-xs text-muted-foreground sm:block">
                Painel Administrativo
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Theme Toggle */}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={toggleTheme}
              aria-label={isDark ? 'Ativar modo claro' : 'Ativar modo escuro'}
              className="rounded-xl"
            >
              {isDark ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </Button>

            {/* Notifications indicator */}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Notificações"
              onClick={() => navigate('/admin/tickets')}
              className="relative rounded-xl"
            >
              <Bell className="h-4 w-4" />
              <span className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-primary" />
            </Button>

            {/* User Menu */}
            <div className="relative" ref={userMenuRef}>
              <button
                type="button"
                onClick={() => setUserMenuOpen((prev) => !prev)}
                className="flex items-center gap-2.5 rounded-xl p-1 pr-2 transition-colors hover:bg-accent"
              >
                <Avatar
                  size="sm"
                  name={user?.name}
                  src={user?.avatar_url}
                />
                <div className="hidden text-left sm:block">
                  <p className="max-w-[130px] truncate text-xs font-semibold text-foreground">
                    {user?.name || 'Usuário'}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {user?.role ? USER_ROLE_LABELS[user.role] : 'Administrador'}
                  </p>
                </div>
              </button>

              {userMenuOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-2xl border border-border bg-card p-1.5 shadow-xl animate-scale-in">
                  <div className="border-b border-border px-3 py-2">
                    <p className="truncate text-sm font-semibold text-foreground">
                      {user?.name}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {user?.email}
                    </p>
                  </div>
                  <div className="py-1">
                    <button
                      type="button"
                      onClick={() => {
                        setUserMenuOpen(false);
                        navigate('/admin/settings');
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-foreground transition-colors hover:bg-accent"
                    >
                      <Settings className="h-4 w-4 text-muted-foreground" />
                      Configurações
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleLogout()}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-red-600 transition-colors hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/50"
                    >
                      <LogOut className="h-4 w-4" />
                      Sair
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 pb-safe-nav md:px-6 md:py-6 md:pb-8">
          <Outlet />
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Navegação principal mobile"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 backdrop-blur-md safe-bottom md:hidden"
      >
        <div className="grid h-16 grid-cols-5 items-center px-1">
          {MOBILE_PRIMARY_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  cn(
                    'flex flex-col items-center justify-center gap-1 rounded-xl py-1.5 text-[11px] font-medium transition-colors',
                    isActive
                      ? 'text-primary'
                      : 'text-muted-foreground hover:text-foreground',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <div
                      className={cn(
                        'flex h-7 w-11 items-center justify-center rounded-full transition-colors',
                        isActive && 'bg-primary/10',
                      )}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <span className="truncate">{item.label}</span>
                  </>
                )}
              </NavLink>
            );
          })}

          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="flex flex-col items-center justify-center gap-1 rounded-xl py-1.5 text-[11px] font-medium text-muted-foreground hover:text-foreground"
          >
            <div className="flex h-7 w-11 items-center justify-center rounded-full">
              <Menu className="h-4 w-4" />
            </div>
            <span>Mais</span>
          </button>
        </div>
      </nav>

      {/* Mobile Overflow Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden animate-fade-in">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-[2px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="fixed inset-x-0 bottom-0 z-10 rounded-t-3xl border-t border-border bg-card p-5 safe-bottom animate-slide-up">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Avatar size="sm" name={user?.name} src={user?.avatar_url} />
                <div>
                  <p className="text-sm font-semibold">{user?.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {user?.organization?.name || 'FWG Service Desk'}
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Fechar menu"
              >
                <X className="h-5 w-5" />
              </Button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {visibleSidebarItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileMenuOpen(false)}
                    className={({ isActive }) =>
                      cn(
                        'flex items-center gap-2.5 rounded-2xl border p-3.5 text-sm font-medium transition-colors',
                        isActive
                          ? 'border-primary/30 bg-primary/10 text-primary'
                          : 'border-border bg-background text-foreground',
                      )
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </NavLink>
                );
              })}
            </div>

            <div className="mt-4 flex items-center gap-2.5 border-t border-border pt-4">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={toggleTheme}
              >
                {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                {isDark ? 'Modo Claro' : 'Modo Escuro'}
              </Button>
              <Button
                type="button"
                variant="destructive"
                className="flex-1"
                onClick={() => void handleLogout()}
              >
                <LogOut className="h-4 w-4" />
                Sair
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
