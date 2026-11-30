import { LogOut, Mail, Monitor, Moon, Phone, Sun } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { AccountSecurityForms } from '@/components/shared/AccountSecurityForms';
import { PageHeader } from '@/components/shared/PageHeader';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/hooks/useAuth';
import { useTheme } from '@/hooks/useTheme';
import { USER_ROLE_LABELS } from '@/lib/constants';
import { cn, formatPhone } from '@/lib/utils';

export function TechnicianProfilePage() {
  const { user, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const themeOptions = [
    { id: 'light' as const, label: 'Claro', icon: Sun },
    { id: 'dark' as const, label: 'Escuro', icon: Moon },
    { id: 'system' as const, label: 'Sistema', icon: Monitor },
  ];

  return (
    <div className="space-y-4 page-enter">
      <PageHeader
        title="Meu Perfil"
        subtitle="Dados da conta e preferências do aplicativo"
      />

      <Card className="p-5">
        <div className="flex items-center gap-4">
          <Avatar size="xl" name={user?.name} src={user?.avatar_url} />
          <div className="min-w-0 space-y-1">
            <h2 className="truncate text-lg font-bold text-foreground">
              {user?.name || 'Técnico'}
            </h2>
            <p className="truncate text-xs text-muted-foreground">
              {(user as { organization_name?: string } | null)?.organization_name ||
                user?.organization?.name ||
                'FWG Service Desk'}
            </p>
            <Badge variant="outline">
              {user?.role ? USER_ROLE_LABELS[user.role] : 'Técnico de Campo'}
            </Badge>
          </div>
        </div>

        <div className="mt-5 space-y-2.5 border-t border-border pt-4 text-sm">
          <div className="flex items-center gap-2.5 text-muted-foreground">
            <Mail className="h-4 w-4 text-primary" />
            <span className="text-foreground">{user?.email}</span>
          </div>
          {user?.phone && (
            <div className="flex items-center gap-2.5 text-muted-foreground">
              <Phone className="h-4 w-4 text-primary" />
              <span className="text-foreground">{formatPhone(user.phone)}</span>
            </div>
          )}
        </div>
      </Card>

      <AccountSecurityForms />

      <Card>
        <CardHeader className="pb-3">
          <CardTitle>Tema do Aplicativo</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-3 gap-2.5">
            {themeOptions.map((option) => {
              const Icon = option.icon;
              const active = theme === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setTheme(option.id)}
                  className={cn(
                    'flex flex-col items-center gap-1.5 rounded-2xl border p-3 text-xs font-medium transition-all',
                    active
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-border bg-background text-muted-foreground',
                  )}
                >
                  <Icon className="h-4 w-4" />
                  <span>{option.label}</span>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <Button
        type="button"
        variant="destructive"
        className="w-full h-11"
        onClick={() => void handleLogout()}
      >
        <LogOut className="h-4 w-4" />
        Sair da Conta
      </Button>
    </div>
  );
}
