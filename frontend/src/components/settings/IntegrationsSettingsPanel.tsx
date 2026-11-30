import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Calendar,
  CheckCircle2,
  ExternalLink,
  MessageSquare,
  Plug,
  PowerOff,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import api from '@/lib/axios';
import { formatDateTime, getApiErrorMessage } from '@/lib/utils';

interface IntegrationItem {
  id: string;
  provider: 'GOOGLE_CALENDAR' | 'WHATSAPP_CLOUD';
  provider_display: string;
  status: 'DISCONNECTED' | 'CONNECTED' | 'ERROR';
  is_enabled: boolean;
  config: Record<string, string>;
  has_credentials: boolean;
  google_accounts_count: number;
  last_sync_at?: string | null;
  last_error?: string;
}

interface IntegrationLogItem {
  id: string;
  provider: string;
  provider_display: string;
  event_type: string;
  level: 'INFO' | 'WARNING' | 'ERROR';
  message: string;
  created_at: string;
}

function extractList<T>(raw: unknown): T[] {
  if (Array.isArray(raw)) return raw as T[];
  if (raw && typeof raw === 'object') {
    const obj = raw as { data?: unknown; results?: unknown };
    if (Array.isArray(obj.data)) return obj.data as T[];
    if (Array.isArray(obj.results)) return obj.results as T[];
  }
  return [];
}

function StatusPill({ status }: { status: IntegrationItem['status'] }) {
  if (status === 'CONNECTED') {
    return (
      <Badge variant="success" className="gap-1">
        <CheckCircle2 className="h-3 w-3" />
        Conectado
      </Badge>
    );
  }
  if (status === 'ERROR') {
    return (
      <Badge variant="destructive" className="gap-1">
        <XCircle className="h-3 w-3" />
        Erro
      </Badge>
    );
  }
  return <Badge variant="secondary">Desconectado</Badge>;
}

export function IntegrationsSettingsPanel() {
  const queryClient = useQueryClient();
  const [feedback, setFeedback] = React.useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Google Calendar form state
  const [calendarId, setCalendarId] = React.useState('primary');
  const [syncMode, setSyncMode] = React.useState('central_and_technician');
  const [googleClientId, setGoogleClientId] = React.useState('');
  const [googleClientSecret, setGoogleClientSecret] = React.useState('');
  const oauthHandledRef = React.useRef(false);
  const oauthRedirectUri = `${window.location.origin}/settings`;

  // WhatsApp Cloud form state
  const [phoneNumberId, setPhoneNumberId] = React.useState('');
  const [defaultTemplate, setDefaultTemplate] = React.useState('fwg_ticket_update');
  const [waAccessToken, setWaAccessToken] = React.useState('');
  const [testPhone, setTestPhone] = React.useState('');

  const integrationsQuery = useQuery<IntegrationItem[]>({
    queryKey: ['integrations-list'],
    queryFn: async () => {
      const res = await api.get('/integrations/');
      return extractList<IntegrationItem>(res.data);
    },
  });

  const logsQuery = useQuery<IntegrationLogItem[]>({
    queryKey: ['integrations-logs'],
    queryFn: async () => {
      const res = await api.get('/integrations/logs/', { params: { page_size: 20 } });
      return extractList<IntegrationLogItem>(res.data);
    },
  });

  const googleIntegration = React.useMemo(
    () => (integrationsQuery.data ?? []).find((i) => i.provider === 'GOOGLE_CALENDAR') ?? null,
    [integrationsQuery.data],
  );
  const whatsappIntegration = React.useMemo(
    () => (integrationsQuery.data ?? []).find((i) => i.provider === 'WHATSAPP_CLOUD') ?? null,
    [integrationsQuery.data],
  );

  React.useEffect(() => {
    if (googleIntegration) {
      const cfgCalId = googleIntegration.config?.calendar_id || 'primary';
      setCalendarId(cfgCalId.endsWith('.apps.googleusercontent.com') ? 'primary' : cfgCalId);
      setSyncMode(googleIntegration.config?.sync_mode || 'central_and_technician');
      if (googleIntegration.config?.client_id && !googleClientId) {
        setGoogleClientId(googleIntegration.config.client_id);
      }
    }
  }, [googleIntegration]);

  // Automatically handle Google OAuth callback (?code=...)
  React.useEffect(() => {
    if (!googleIntegration || oauthHandledRef.current) return;
    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    const oauthError = params.get('error');
    if (oauthError) {
      oauthHandledRef.current = true;
      setFeedback({ type: 'error', message: `Autorização Google cancelada ou negada: ${oauthError}` });
      window.history.replaceState({}, '', window.location.pathname);
      return;
    }
    if (!code) return;
    oauthHandledRef.current = true;
    api
      .post<{ ok: boolean; message: string }>(
        `/integrations/${googleIntegration.id}/google-oauth-callback/`,
        { code, redirect_uri: oauthRedirectUri },
      )
      .then((res) => {
        setFeedback({ type: 'success', message: res.data.message });
        void queryClient.invalidateQueries({ queryKey: ['integrations-list'] });
        void queryClient.invalidateQueries({ queryKey: ['integrations-logs'] });
      })
      .catch((err) => {
        setFeedback({
          type: 'error',
          message: getApiErrorMessage(err, 'Não foi possível concluir a autorização com o Google.'),
        });
      })
      .finally(() => {
        window.history.replaceState({}, '', window.location.pathname);
      });
  }, [googleIntegration, oauthRedirectUri, queryClient]);

  React.useEffect(() => {
    if (whatsappIntegration) {
      setPhoneNumberId(whatsappIntegration.config?.phone_number_id || '');
      setDefaultTemplate(whatsappIntegration.config?.default_template || 'fwg_ticket_update');
    }
  }, [whatsappIntegration]);

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['integrations-list'] });
    void queryClient.invalidateQueries({ queryKey: ['integrations-logs'] });
  };

  const configureMutation = useMutation({
    mutationFn: async ({
      id,
      config,
      credentials,
      is_enabled,
    }: {
      id: string;
      config: Record<string, string>;
      credentials?: Record<string, string>;
      is_enabled?: boolean;
    }) => {
      const res = await api.post(`/integrations/${id}/configure/`, {
        config,
        credentials,
        is_enabled,
      });
      return res.data;
    },
    onSuccess: () => {
      setGoogleClientSecret('');
      setWaAccessToken('');
      setFeedback({ type: 'success', message: 'Configuração da integração salva com segurança.' });
      invalidateAll();
    },
    onError: (err) => {
      setFeedback({ type: 'error', message: getApiErrorMessage(err, 'Erro ao salvar integração.') });
    },
  });

  const testMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await api.post<{ ok: boolean; message: string }>(`/integrations/${id}/test/`);
      return res.data;
    },
    onSuccess: (data) => {
      setFeedback({ type: 'success', message: data.message });
      invalidateAll();
    },
    onError: (err) => {
      setFeedback({ type: 'error', message: getApiErrorMessage(err, 'Falha no teste de conexão.') });
      invalidateAll();
    },
  });

  const disconnectMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await api.post(`/integrations/${id}/disconnect/`);
      return res.data;
    },
    onSuccess: () => {
      setFeedback({ type: 'success', message: 'Integração desconectada e credenciais removidas.' });
      invalidateAll();
    },
    onError: (err) => {
      setFeedback({ type: 'error', message: getApiErrorMessage(err, 'Erro ao desconectar.') });
    },
  });

  const sendTestWhatsAppMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await api.post(`/integrations/${id}/send-test-whatsapp/`, {
        recipient_phone: testPhone,
        template_name: defaultTemplate || 'fwg_ticket_update',
        dry_run: true,
      });
      return res.data;
    },
    onSuccess: () => {
      setTestPhone('');
      setFeedback({
        type: 'success',
        message: 'Mensagem de teste registrada (modo simulação / opt-out LGPD verificado).',
      });
      invalidateAll();
    },
    onError: (err) => {
      setFeedback({ type: 'error', message: getApiErrorMessage(err, 'Erro ao testar envio WhatsApp.') });
    },
  });

  const handleOpenGoogleOAuth = async () => {
    if (!googleIntegration) return;
    setFeedback(null);
    try {
      const res = await api.get<{ authorize_url: string }>(
        `/integrations/${googleIntegration.id}/google-oauth-url/`,
        { params: { redirect_uri: oauthRedirectUri } },
      );
      window.location.href = res.data.authorize_url;
    } catch (err) {
      setFeedback({
        type: 'error',
        message: getApiErrorMessage(err, 'Configure o Client ID OAuth 2.0 antes de autorizar.'),
      });
    }
  };

  return (
    <div className="space-y-5">
      {feedback && (
        <div
          role="status"
          className={
            feedback.type === 'success'
              ? 'rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300'
              : 'rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-800/70 dark:bg-red-950/50 dark:text-red-300'
          }
        >
          {feedback.message}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Google Calendar Card */}
        <Card>
          <CardHeader>
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1">
                <CardTitle className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-primary" />
                  Google Calendar API
                </CardTitle>
                <CardDescription>
                  Sincronização de agendamentos na agenda central e agendas individuais dos técnicos (OAuth 2.0).
                </CardDescription>
              </div>
              {googleIntegration && <StatusPill status={googleIntegration.status} />}
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
              <span>
                Última sincronização:{' '}
                <strong className="text-foreground">
                  {googleIntegration?.last_sync_at
                    ? formatDateTime(googleIntegration.last_sync_at)
                    : 'Nunca'}
                </strong>
              </span>
              {googleIntegration?.has_credentials && (
                <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Credenciais cifradas salvas
                </span>
              )}
            </div>

            {googleIntegration?.last_error && (
              <p className="rounded-xl bg-red-50 px-3 py-2 text-xs text-red-600 dark:bg-red-950/50 dark:text-red-300">
                {googleIntegration.last_error}
              </p>
            )}

            <div className="space-y-3">
              <Input
                label="Google OAuth Client ID"
                value={googleClientId}
                onChange={(e) => setGoogleClientId(e.target.value)}
                placeholder="Ex: 123456789-xxxx.apps.googleusercontent.com"
              />
              <Input
                label="Google OAuth Client Secret"
                type="password"
                value={googleClientSecret}
                onChange={(e) => setGoogleClientSecret(e.target.value)}
                placeholder={
                  googleIntegration?.has_credentials
                    ? '•••••••••••••••• (já configurado — preencha só para trocar)'
                    : 'GOCSPX-...'
                }
              />
              <Input
                label="ID do Calendário (use 'primary' para a agenda principal)"
                value={calendarId}
                onChange={(e) => setCalendarId(e.target.value)}
                placeholder="primary"
              />
              <Select
                label="Modo de Sincronização"
                value={syncMode}
                onChange={(e) => setSyncMode(e.target.value)}
                options={[
                  { value: 'central_and_technician', label: 'Agenda central + agenda do técnico' },
                  { value: 'central_only', label: 'Apenas agenda central da organização' },
                ]}
              />
              <div className="rounded-xl border border-border bg-muted/20 px-3 py-2 text-[11px] text-muted-foreground">
                URI de redirecionamento autorizada no Google Cloud:{' '}
                <code className="font-mono text-foreground select-all">{oauthRedirectUri}</code>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-2">
              <Button
                type="button"
                size="sm"
                disabled={!googleIntegration}
                isLoading={configureMutation.isPending}
                onClick={() => {
                  if (!googleIntegration) return;
                  const creds: Record<string, string> = {};
                  if (googleClientId.trim()) creds.client_id = googleClientId.trim();
                  if (googleClientSecret.trim()) creds.client_secret = googleClientSecret.trim();
                  configureMutation.mutate({
                    id: googleIntegration.id,
                    config: {
                      calendar_id: calendarId.trim() || 'primary',
                      sync_mode: syncMode,
                      ...(googleClientId.trim() ? { client_id: googleClientId.trim() } : {}),
                    },
                    credentials: Object.keys(creds).length > 0 ? creds : undefined,
                    is_enabled: true,
                  });
                }}
              >
                <Save className="h-3.5 w-3.5" />
                Salvar
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!googleIntegration}
                isLoading={testMutation.isPending}
                onClick={() => googleIntegration && testMutation.mutate(googleIntegration.id)}
              >
                <Plug className="h-3.5 w-3.5" />
                Testar Conexão
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!googleIntegration}
                onClick={() => void handleOpenGoogleOAuth()}
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Autorizar OAuth
              </Button>
              {googleIntegration?.status === 'CONNECTED' && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="text-red-600 hover:text-red-700"
                  disabled={disconnectMutation.isPending}
                  onClick={() => disconnectMutation.mutate(googleIntegration.id)}
                >
                  <PowerOff className="h-3.5 w-3.5" />
                  Desconectar
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        {/* WhatsApp Business Cloud API Card */}
        <Card>
          <CardHeader>
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1">
                <CardTitle className="flex items-center gap-2">
                  <MessageSquare className="h-4 w-4 text-primary" />
                  WhatsApp Business (Meta Cloud API)
                </CardTitle>
                <CardDescription>
                  Notificações por templates aprovados para abertura, agendamento e conclusão de chamados (respeita opt-out LGPD).
                </CardDescription>
              </div>
              {whatsappIntegration && <StatusPill status={whatsappIntegration.status} />}
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
              <span>
                Última verificação:{' '}
                <strong className="text-foreground">
                  {whatsappIntegration?.last_sync_at
                    ? formatDateTime(whatsappIntegration.last_sync_at)
                    : 'Nunca'}
                </strong>
              </span>
              {whatsappIntegration?.has_credentials && (
                <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Token cifrado salvo
                </span>
              )}
            </div>

            {whatsappIntegration?.last_error && (
              <p className="rounded-xl bg-red-50 px-3 py-2 text-xs text-red-600 dark:bg-red-950/50 dark:text-red-300">
                {whatsappIntegration.last_error}
              </p>
            )}

            <div className="space-y-3">
              <Input
                label="Phone Number ID (Meta)"
                value={phoneNumberId}
                onChange={(e) => setPhoneNumberId(e.target.value)}
                placeholder="Ex: 109876543210987"
              />
              <Input
                label="Template Padrão Aprovado"
                value={defaultTemplate}
                onChange={(e) => setDefaultTemplate(e.target.value)}
                placeholder="fwg_ticket_update"
              />
              <Input
                label="Access Token (Meta Cloud API)"
                type="password"
                value={waAccessToken}
                onChange={(e) => setWaAccessToken(e.target.value)}
                placeholder={
                  whatsappIntegration?.has_credentials
                    ? '•••••••••••••••• (já configurado)'
                    : 'EAAG...'
                }
              />
            </div>

            <div className="flex flex-wrap gap-2 pt-2">
              <Button
                type="button"
                size="sm"
                disabled={!whatsappIntegration}
                isLoading={configureMutation.isPending}
                onClick={() => {
                  if (!whatsappIntegration) return;
                  configureMutation.mutate({
                    id: whatsappIntegration.id,
                    config: {
                      phone_number_id: phoneNumberId.trim(),
                      default_template: defaultTemplate.trim() || 'fwg_ticket_update',
                      api_version: 'v21.0',
                    },
                    credentials: waAccessToken.trim()
                      ? { access_token: waAccessToken.trim() }
                      : undefined,
                    is_enabled: true,
                  });
                }}
              >
                <Save className="h-3.5 w-3.5" />
                Salvar
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!whatsappIntegration}
                isLoading={testMutation.isPending}
                onClick={() => whatsappIntegration && testMutation.mutate(whatsappIntegration.id)}
              >
                <Plug className="h-3.5 w-3.5" />
                Testar Conexão
              </Button>
              {whatsappIntegration?.status === 'CONNECTED' && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="text-red-600 hover:text-red-700"
                  disabled={disconnectMutation.isPending}
                  onClick={() => disconnectMutation.mutate(whatsappIntegration.id)}
                >
                  <PowerOff className="h-3.5 w-3.5" />
                  Desconectar
                </Button>
              )}
            </div>

            {/* Quick dry-run test */}
            <div className="flex items-end gap-2 border-t border-border pt-3">
              <Input
                label="Testar envio (simulação LGPD)"
                value={testPhone}
                onChange={(e) => setTestPhone(e.target.value)}
                placeholder="(11) 99999-9999"
                containerClassName="flex-1"
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-10"
                disabled={!whatsappIntegration || !testPhone.trim()}
                isLoading={sendTestWhatsAppMutation.isPending}
                onClick={() =>
                  whatsappIntegration && sendTestWhatsAppMutation.mutate(whatsappIntegration.id)
                }
              >
                <Send className="h-3.5 w-3.5" />
                Enviar Teste
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Integration Logs */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle>Histórico de Sincronização e Erros</CardTitle>
            <CardDescription>
              Últimos eventos registrados pelas integrações (sem exposição de tokens ou segredos).
            </CardDescription>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => void logsQuery.refetch()}
            isLoading={logsQuery.isFetching}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Atualizar
          </Button>
        </CardHeader>
        <CardContent>
          {(logsQuery.data ?? []).length === 0 ? (
            <p className="rounded-xl border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
              Nenhum evento de integração registrado ainda.
            </p>
          ) : (
            <div className="space-y-2">
              {(logsQuery.data ?? []).map((log) => {
                const levelVariant =
                  log.level === 'ERROR'
                    ? 'destructive'
                    : log.level === 'WARNING'
                      ? 'warning'
                      : 'secondary';
                return (
                  <div
                    key={log.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-muted/20 px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Badge variant={levelVariant}>{log.level}</Badge>
                      <span className="font-medium text-foreground">{log.provider_display}</span>
                      <span className="text-muted-foreground truncate">{log.message}</span>
                    </div>
                    <span className="text-[11px] text-muted-foreground shrink-0">
                      {formatDateTime(log.created_at)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
