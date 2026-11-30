import { Calendar, ClipboardList, LogOut, Moon, Sun, UserCircle } from 'lucide-react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { useTheme } from '@/hooks/useTheme';
import { cn } from '@/lib/utils';

const TECH_NAV_ITEMS = [
  { label: 'Meus Chamados', to: '/technician/tickets', icon: ClipboardList },
  { label: 'Agenda', to: '/technician/schedule', icon: Calendar },
  { label: 'Perfil', to: '/technician/profile', icon: UserCircle },
];

export function TechnicianLayout() {
  const { user, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur-md safe-top">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/logo.png"
              alt="FWG"
              className="h-8 w-auto max-w-[120px] object-contain rounded"
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-foreground">
                {user?.organization?.name || 'FWG Service Desk'}
              </p>
              <p className="text-[11px] text-muted-foreground">Área do Técnico</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {/* Desktop quick links */}
            <nav className="hidden items-center gap-1 sm:flex mr-2">
              {TECH_NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) =>
                      cn(
                        'flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium transition-colors',
                        isActive
                          ? 'bg-primary text-white'
                          : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                      )
                    }
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </nav>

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

            <button
              type="button"
              onClick={() => navigate('/technician/profile')}
              className="rounded-full p-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              aria-label="Abrir perfil"
            >
              <Avatar size="sm" name={user?.name} src={user?.avatar_url} />
            </button>

            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => void handleLogout()}
              aria-label="Sair"
              className="hidden sm:inline-flex rounded-xl text-muted-foreground hover:text-red-600"
            >
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-5 pb-safe-nav sm:pb-8">
        <Outlet />
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Navegação do técnico"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 backdrop-blur-md safe-bottom sm:hidden"
      >
        <div className="grid h-16 grid-cols-3 items-center px-2">
          {TECH_NAV_ITEMS.map((item) => {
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
                        'flex h-7 w-12 items-center justify-center rounded-full transition-colors',
                        isActive && 'bg-primary/10',
                      )}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <span>{item.label}</span>
                  </>
                )}
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
