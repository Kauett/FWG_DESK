import * as React from 'react';
import { Building2, Monitor, Moon, Plug, Settings, Sun, User as UserIcon } from 'lucide-react';
import { IntegrationsSettingsPanel } from '@/components/settings/IntegrationsSettingsPanel';
import { AccountSecurityForms } from '@/components/shared/AccountSecurityForms';
import { PageHeader } from '@/components/shared/PageHeader';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/hooks/useAuth';
import { useTheme } from '@/hooks/useTheme';
import { USER_ROLE_LABELS } from '@/lib/constants';
import { cn, formatPhone } from '@/lib/utils';
import { UserRole } from '@/types';

type SettingsTab = 'general' | 'integrations';

export function SettingsPage() {
  const { user } = useAuth();
  const { theme, setTheme } = useTheme();
  const canManageIntegrations =
    user?.role === UserRole.ADMIN || user?.role === UserRole.MANAGER;
  const [activeTab, setActiveTab] = React.useState<SettingsTab>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('code') || params.get('tab') === 'integrations'
      ? 'integrations'
      : 'general';
  });

  const themeOptions = [
    { id: 'light' as const, label: 'Claro', icon: Sun },
    { id: 'dark' as const, label: 'Escuro', icon: Moon },
    { id: 'system' as const, label: 'Sistema', icon: Monitor },
  ];

  return (
    <div className="space-y-5 page-enter">
      <PageHeader
        title="Configurações"
        subtitle="Preferências da conta, aparência, organização e integrações externas"
      />

      {canManageIntegrations && (
        <div className="flex flex-wrap gap-2 border-b border-border pb-3">
          <button
            type="button"
            onClick={() => setActiveTab('general')}
            className={cn(
              'inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition-all',
              activeTab === 'general'
                ? 'bg-primary text-white shadow-sm shadow-primary/25'
                : 'bg-card text-muted-foreground border border-border hover:bg-accent hover:text-foreground',
            )}
          >
            <Settings className="h-4 w-4" />
            Geral & Segurança
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('integrations')}
            className={cn(
              'inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition-all',
              activeTab === 'integrations'
                ? 'bg-primary text-white shadow-sm shadow-primary/25'
                : 'bg-card text-muted-foreground border border-border hover:bg-accent hover:text-foreground',
            )}
          >
            <Plug className="h-4 w-4" />
            Integrações
          </button>
        </div>
      )}

      {activeTab === 'integrations' && canManageIntegrations ? (
        <IntegrationsSettingsPanel />
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UserIcon className="h-4 w-4 text-primary" />
              Meu Perfil
            </CardTitle>
            <CardDescription>Informações do usuário autenticado</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center gap-3.5">
              <Avatar size="lg" name={user?.name} src={user?.avatar_url} />
              <div className="min-w-0">
                <p className="truncate text-base font-semibold text-foreground">
                  {user?.name || 'Usuário'}
                </p>
                <p className="truncate text-sm text-muted-foreground">{user?.email}</p>
                <Badge variant="outline" className="mt-1">
                  {user?.role ? USER_ROLE_LABELS[user.role] : 'Administrador'}
                </Badge>
              </div>
            </div>

            <div className="space-y-2 border-t border-border pt-3 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Telefone</span>
                <span className="font-medium">{formatPhone(user?.phone)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Status</span>
                <Badge variant={user?.is_active ? 'success' : 'secondary'}>
                  {user?.is_active ? 'Ativo' : 'Inativo'}
                </Badge>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-primary" />
              Organização
            </CardTitle>
            <CardDescription>Empresa vinculada à conta</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div className="flex items-center justify-center p-3 rounded-xl bg-card/60 border border-border/50">
              <img
                src="/logo.png"
                alt="FWG Tecnologia e Segurança"
                className="h-12 w-auto max-w-[200px] object-contain rounded"
              />
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Nome da Empresa</span>
              <span className="font-semibold text-foreground">
                {(user as { organization_name?: string } | null)?.organization_name ||
                  user?.organization?.name ||
                  'FWG Tecnologia e Segurança'}
              </span>
            </div>
            {user?.organization?.document && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">CNPJ</span>
                <span className="font-medium">{user.organization.document}</span>
              </div>
            )}
            {user?.organization?.plan && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Plano</span>
                <Badge>{user.organization.plan}</Badge>
              </div>
            )}
          </CardContent>
        </Card>

        <div className="lg:col-span-2">
          <AccountSecurityForms />
        </div>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Aparência</CardTitle>
            <CardDescription>
              Escolha o tema visual da interface (respeita o sistema operacional por padrão)
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-3 gap-3 max-w-md">
              {themeOptions.map((option) => {
                const Icon = option.icon;
                const active = theme === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setTheme(option.id)}
                    className={cn(
                      'flex flex-col items-center gap-2 rounded-2xl border p-4 text-sm font-medium transition-all',
                      active
                        ? 'border-primary bg-primary/10 text-primary shadow-sm'
                        : 'border-border bg-background text-muted-foreground hover:text-foreground',
                    )}
                  >
                    <Icon className="h-5 w-5" />
                    <span>{option.label}</span>
                  </button>
                );
              })}
            </div>
          </CardContent>
        </Card>
        </div>
      )}
    </div>
  );
}
