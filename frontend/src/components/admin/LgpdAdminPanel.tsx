import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Clock,
  Download,
  FileCheck2,
  Play,
  Plus,
  RefreshCw,
  Save,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { DataTable, type DataTableColumn } from '@/components/shared/DataTable';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import api from '@/lib/axios';
import { cn, formatDateTime, getApiErrorMessage } from '@/lib/utils';

type LgpdSubTab = 'requests' | 'incidents' | 'consents' | 'dpo';

interface DsrRecord {
  id: string;
  requester_name: string;
  requester_email: string;
  requester_document?: string;
  request_type: 'ACCESS' | 'CORRECTION' | 'DELETION' | 'PORTABILITY' | 'REVOCATION' | 'INFORMATION';
  status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'REJECTED';
  description?: string;
  due_date?: string | null;
  completed_at?: string | null;
  handled_by_name?: string | null;
  response_notes?: string;
  created_at: string;
}

interface IncidentRecord {
  id: string;
  title: string;
  description: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  status: 'DETECTED' | 'INVESTIGATING' | 'CONTAINED' | 'RESOLVED';
  detected_at: string;
  anpd_notification_deadline?: string | null;
  reported_by_name?: string | null;
  affected_data_categories: string[];
  estimated_affected_subjects: number;
  notified_authority: boolean;
  notified_subjects: boolean;
  authority_notified_at?: string | null;
  mitigation_steps?: string;
  created_at: string;
}

interface ConsentRecordItem {
  id: string;
  subject_email: string;
  purpose: string;
  policy_version: string;
  is_granted: boolean;
  granted_at: string;
  revoked_at?: string | null;
  ip_address?: string | null;
}

interface CurrentOrganization {
  id: string;
  name: string;
  email?: string;
  settings?: Record<string, unknown>;
}

const DSR_TYPE_LABELS: Record<DsrRecord['request_type'], string> = {
  ACCESS: 'Acesso aos dados',
  CORRECTION: 'Correção',
  DELETION: 'Eliminação / Anonimização',
  PORTABILITY: 'Portabilidade',
  REVOCATION: 'Revogação de consentimento',
  INFORMATION: 'Informação de tratamento',
};

const DSR_STATUS_LABELS: Record<DsrRecord['status'], string> = {
  PENDING: 'Pendente',
  IN_PROGRESS: 'Em andamento',
  COMPLETED: 'Concluída',
  REJECTED: 'Rejeitada',
};

const SEVERITY_LABELS: Record<IncidentRecord['severity'], string> = {
  LOW: 'Baixa',
  MEDIUM: 'Média',
  HIGH: 'Alta',
  CRITICAL: 'Crítica',
};

const INCIDENT_STATUS_LABELS: Record<IncidentRecord['status'], string> = {
  DETECTED: 'Detectado',
  INVESTIGATING: 'Em investigação',
  CONTAINED: 'Contido',
  RESOLVED: 'Resolvido',
};

function extractList<T>(raw: unknown): T[] {
  if (Array.isArray(raw)) return raw as T[];
  if (raw && typeof raw === 'object') {
    const obj = raw as { data?: unknown; results?: unknown };
    if (Array.isArray(obj.data)) return obj.data as T[];
    if (Array.isArray(obj.results)) return obj.results as T[];
  }
  return [];
}

function downloadJsonFile(data: unknown, filename: string) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function getAnpdDeadlineStatus(incident: IncidentRecord): {
  label: string;
  variant: 'success' | 'warning' | 'destructive' | 'secondary';
} {
  if (incident.notified_authority) {
    return { label: 'ANPD Notificada', variant: 'success' };
  }
  if (!incident.anpd_notification_deadline) {
    return { label: 'Sem prazo', variant: 'secondary' };
  }
  const deadlineMs = new Date(incident.anpd_notification_deadline).getTime();
  const diffHours = Math.round((deadlineMs - Date.now()) / (1000 * 60 * 60));
  if (diffHours < 0) {
    return { label: `Prazo ANPD vencido há ${Math.abs(diffHours)}h`, variant: 'destructive' };
  }
  if (diffHours <= 24) {
    return { label: `Urgente: ${diffHours}h p/ ANPD`, variant: 'destructive' };
  }
  const days = Math.floor(diffHours / 24);
  const remHours = diffHours % 24;
  return { label: `Prazo ANPD: ${days}d ${remHours}h`, variant: 'warning' };
}

interface LgpdAdminPanelProps {
  isAdmin: boolean;
}

export function LgpdAdminPanel({ isAdmin }: LgpdAdminPanelProps) {
  const queryClient = useQueryClient();
  const [subTab, setSubTab] = React.useState<LgpdSubTab>('requests');
  const [feedback, setFeedback] = React.useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // DSR state
  const [dsrToExecute, setDsrToExecute] = React.useState<DsrRecord | null>(null);
  const [lastExportResult, setLastExportResult] = React.useState<{
    email: string;
    payload: Record<string, unknown>;
  } | null>(null);
  const [newDsrOpen, setNewDsrOpen] = React.useState(false);
  const [newDsrName, setNewDsrName] = React.useState('');
  const [newDsrEmail, setNewDsrEmail] = React.useState('');
  const [newDsrType, setNewDsrType] = React.useState<DsrRecord['request_type']>('ACCESS');

  // Incident state
  const [newIncidentOpen, setNewIncidentOpen] = React.useState(false);
  const [incTitle, setIncTitle] = React.useState('');
  const [incDesc, setIncDesc] = React.useState('');
  const [incSeverity, setIncSeverity] = React.useState<IncidentRecord['severity']>('HIGH');
  const [incCategories, setIncCategories] = React.useState('email, telefone, endereco');
  const [incSubjects, setIncSubjects] = React.useState('1');
  const [incMitigation, setIncMitigation] = React.useState('');

  // DPO state
  const [dpoName, setDpoName] = React.useState('');
  const [dpoEmail, setDpoEmail] = React.useState('');
  const [privacyChannel, setPrivacyChannel] = React.useState('');

  // Queries
  const requestsQuery = useQuery<DsrRecord[]>({
    queryKey: ['lgpd-requests'],
    queryFn: async () => {
      const res = await api.get('/privacy/requests/', { params: { page_size: 100 } });
      return extractList<DsrRecord>(res.data);
    },
    enabled: subTab === 'requests',
  });

  const incidentsQuery = useQuery<IncidentRecord[]>({
    queryKey: ['lgpd-incidents'],
    queryFn: async () => {
      const res = await api.get('/privacy/incidents/', { params: { page_size: 100 } });
      return extractList<IncidentRecord>(res.data);
    },
    enabled: subTab === 'incidents',
  });

  const consentsQuery = useQuery<ConsentRecordItem[]>({
    queryKey: ['lgpd-consents'],
    queryFn: async () => {
      const res = await api.get('/privacy/consents/', { params: { page_size: 100 } });
      return extractList<ConsentRecordItem>(res.data);
    },
    enabled: subTab === 'consents',
  });

  const orgQuery = useQuery<CurrentOrganization>({
    queryKey: ['organization-current'],
    queryFn: async () => {
      const res = await api.get<CurrentOrganization>('/organizations/current/');
      return res.data;
    },
    enabled: subTab === 'dpo',
  });

  React.useEffect(() => {
    if (orgQuery.data) {
      const s = orgQuery.data.settings ?? {};
      setDpoName(typeof s.dpo_name === 'string' ? s.dpo_name : '');
      setDpoEmail(typeof s.dpo_email === 'string' ? s.dpo_email : orgQuery.data.email || '');
      setPrivacyChannel(typeof s.privacy_channel === 'string' ? s.privacy_channel : '');
    }
  }, [orgQuery.data]);

  // Mutations
  const createDsrMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post('/privacy/requests/', {
        requester_name: newDsrName.trim(),
        requester_email: newDsrEmail.trim().toLowerCase(),
        request_type: newDsrType,
      });
      return res.data;
    },
    onSuccess: () => {
      setNewDsrOpen(false);
      setNewDsrName('');
      setNewDsrEmail('');
      setNewDsrType('ACCESS');
      setFeedback({ type: 'success', message: 'Solicitação LGPD registrada com sucesso.' });
      void queryClient.invalidateQueries({ queryKey: ['lgpd-requests'] });
    },
    onError: (err) => {
      setFeedback({ type: 'error', message: getApiErrorMessage(err, 'Erro ao registrar solicitação.') });
    },
  });

  const executeDsrMutation = useMutation({
    mutationFn: async (dsr: DsrRecord) => {
      const res = await api.post<{
        request: DsrRecord;
        execution_result: Record<string, unknown>;
      }>(`/privacy/requests/${dsr.id}/execute/`);
      return { dsr, ...res.data };
    },
    onSuccess: ({ dsr, execution_result }) => {
      setDsrToExecute(null);
      if (
        dsr.request_type === 'ACCESS' ||
        dsr.request_type === 'PORTABILITY' ||
        dsr.request_type === 'INFORMATION'
      ) {
        setLastExportResult({ email: dsr.requester_email, payload: execution_result });
        downloadJsonFile(
          execution_result,
          `lgpd-export-${dsr.requester_email.replace(/[^a-z0-9]/gi, '_')}.json`,
        );
      }
      setFeedback({
        type: 'success',
        message: `Solicitação de ${DSR_TYPE_LABELS[dsr.request_type]} executada e concluída.`,
      });
      void queryClient.invalidateQueries({ queryKey: ['lgpd-requests'] });
      void queryClient.invalidateQueries({ queryKey: ['lgpd-consents'] });
    },
    onError: (err) => {
      setDsrToExecute(null);
      setFeedback({ type: 'error', message: getApiErrorMessage(err, 'Erro ao executar solicitação LGPD.') });
    },
  });

  const createIncidentMutation = useMutation({
    mutationFn: async () => {
      const categories = incCategories
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean);
      const res = await api.post('/privacy/incidents/', {
        title: incTitle.trim(),
        description: incDesc.trim(),
        severity: incSeverity,
        affected_data_categories: categories,
        estimated_affected_subjects: Math.max(0, Number(incSubjects) || 0),
        mitigation_steps: incMitigation.trim(),
      });
      return res.data;
    },
    onSuccess: () => {
      setNewIncidentOpen(false);
      setIncTitle('');
      setIncDesc('');
      setIncMitigation('');
      setFeedback({
        type: 'success',
        message: 'Incidente registrado. Prazo legal ANPD (3 dias úteis) calculado automaticamente.',
      });
      void queryClient.invalidateQueries({ queryKey: ['lgpd-incidents'] });
    },
    onError: (err) => {
      setFeedback({ type: 'error', message: getApiErrorMessage(err, 'Erro ao registrar incidente.') });
    },
  });

  const updateIncidentMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Record<string, unknown> }) => {
      const res = await api.patch(`/privacy/incidents/${id}/`, data);
      return res.data;
    },
    onSuccess: () => {
      setFeedback({ type: 'success', message: 'Incidente de privacidade atualizado.' });
      void queryClient.invalidateQueries({ queryKey: ['lgpd-incidents'] });
    },
    onError: (err) => {
      setFeedback({ type: 'error', message: getApiErrorMessage(err, 'Erro ao atualizar incidente.') });
    },
  });

  const revokeConsentMutation = useMutation({
    mutationFn: async (consentId: string) => {
      const res = await api.post(`/privacy/consents/${consentId}/revoke/`);
      return res.data;
    },
    onSuccess: () => {
      setFeedback({ type: 'success', message: 'Consentimento revogado preservando a evidência histórica.' });
      void queryClient.invalidateQueries({ queryKey: ['lgpd-consents'] });
    },
    onError: (err) => {
      setFeedback({ type: 'error', message: getApiErrorMessage(err, 'Erro ao revogar consentimento.') });
    },
  });

  const saveDpoMutation = useMutation({
    mutationFn: async () => {
      const currentSettings = orgQuery.data?.settings ?? {};
      const res = await api.patch('/organizations/current/', {
        settings: {
          ...currentSettings,
          dpo_name: dpoName.trim(),
          dpo_email: dpoEmail.trim().toLowerCase(),
          privacy_channel: privacyChannel.trim(),
        },
      });
      return res.data;
    },
    onSuccess: () => {
      setFeedback({ type: 'success', message: 'Dados do Encarregado (DPO) salvos com sucesso.' });
      void queryClient.invalidateQueries({ queryKey: ['organization-current'] });
    },
    onError: (err) => {
      setFeedback({ type: 'error', message: getApiErrorMessage(err, 'Erro ao salvar dados do DPO.') });
    },
  });

  // Table columns
  const dsrColumns: DataTableColumn<DsrRecord>[] = [
    {
      key: 'requester',
      header: 'Titular',
      cell: (item) => (
        <div className="min-w-0">
          <p className="font-medium text-foreground">{item.requester_name}</p>
          <p className="text-xs text-muted-foreground">{item.requester_email}</p>
        </div>
      ),
    },
    {
      key: 'type',
      header: 'Direito (Art. 18)',
      cell: (item) => (
        <Badge variant="outline">{DSR_TYPE_LABELS[item.request_type] || item.request_type}</Badge>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (item) => {
        const variant =
          item.status === 'COMPLETED'
            ? 'success'
            : item.status === 'REJECTED'
              ? 'destructive'
              : item.status === 'IN_PROGRESS'
                ? 'warning'
                : 'secondary';
        return <Badge variant={variant}>{DSR_STATUS_LABELS[item.status] || item.status}</Badge>;
      },
    },
    {
      key: 'dates',
      header: 'Prazo / Conclusão',
      cell: (item) => (
        <div className="text-xs text-muted-foreground">
          {item.completed_at ? (
            <p className="text-emerald-600 dark:text-emerald-400">
              Concluída: {formatDateTime(item.completed_at)}
            </p>
          ) : item.due_date ? (
            <p>Prazo: {formatDateTime(item.due_date)}</p>
          ) : (
            <p>Criada: {formatDateTime(item.created_at)}</p>
          )}
          {item.response_notes && (
            <p className="mt-0.5 max-w-[260px] truncate" title={item.response_notes}>
              {item.response_notes}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Ação',
      cell: (item) =>
        item.status === 'PENDING' || item.status === 'IN_PROGRESS' ? (
          <Button
            type="button"
            size="sm"
            variant={item.request_type === 'DELETION' ? 'destructive' : 'default'}
            onClick={() => setDsrToExecute(item)}
          >
            <Play className="h-3.5 w-3.5" />
            Executar
          </Button>
        ) : (
          <span className="text-xs text-muted-foreground">
            {item.handled_by_name ? `Por ${item.handled_by_name}` : 'Finalizada'}
          </span>
        ),
    },
  ];

  const consentColumns: DataTableColumn<ConsentRecordItem>[] = [
    {
      key: 'subject',
      header: 'Titular',
      cell: (item) => (
        <div className="text-xs">
          <p className="font-medium text-foreground">{item.subject_email}</p>
          {item.ip_address && (
            <p className="font-mono text-[11px] text-muted-foreground">IP: {item.ip_address}</p>
          )}
        </div>
      ),
    },
    {
      key: 'purpose',
      header: 'Finalidade & Versão',
      cell: (item) => (
        <div className="max-w-[300px] text-xs">
          <p className="text-foreground line-clamp-2">{item.purpose}</p>
          <p className="text-muted-foreground">Política v{item.policy_version}</p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Situação',
      cell: (item) => (
        <Badge variant={item.is_granted ? 'success' : 'secondary'}>
          {item.is_granted ? 'Ativo' : 'Revogado'}
        </Badge>
      ),
    },
    {
      key: 'dates',
      header: 'Registro',
      cell: (item) => (
        <div className="text-xs text-muted-foreground">
          <p>Aceite: {formatDateTime(item.granted_at)}</p>
          {item.revoked_at && <p>Revogado: {formatDateTime(item.revoked_at)}</p>}
        </div>
      ),
    },
    {
      key: 'action',
      header: 'Ação',
      cell: (item) =>
        item.is_granted ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={revokeConsentMutation.isPending}
            onClick={() => revokeConsentMutation.mutate(item.id)}
          >
            <Ban className="h-3.5 w-3.5" />
            Revogar
          </Button>
        ) : (
          <span className="text-xs text-muted-foreground">Imutável</span>
        ),
    },
  ];

  const subTabs: { id: LgpdSubTab; label: string; icon: typeof ShieldCheck }[] = [
    { id: 'requests', label: 'Solicitações (Art. 18)', icon: FileCheck2 },
    { id: 'incidents', label: 'Incidentes & ANPD', icon: ShieldAlert },
    { id: 'consents', label: 'Consentimentos', icon: ShieldCheck },
    { id: 'dpo', label: 'Encarregado (DPO)', icon: UserCheck },
  ];

  return (
    <div className="space-y-4">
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

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2">
        {subTabs.map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setFeedback(null);
                setSubTab(t.id);
              }}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium transition-all',
                active
                  ? 'bg-primary/15 text-primary border border-primary/30'
                  : 'bg-card text-muted-foreground border border-border hover:bg-accent hover:text-foreground',
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Sub-tab 1: Data Subject Requests */}
      {subTab === 'requests' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-foreground">
                Solicitações de Titulares de Dados (LGPD Art. 18 e 19)
              </h3>
              <p className="text-xs text-muted-foreground">
                Execute exportações estruturadas, anonimizações ou revogações diretamente pelo painel.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {lastExportResult && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    downloadJsonFile(
                      lastExportResult.payload,
                      `lgpd-export-${lastExportResult.email.replace(/[^a-z0-9]/gi, '_')}.json`,
                    )
                  }
                >
                  <Download className="h-3.5 w-3.5" />
                  Baixar Último JSON
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void requestsQuery.refetch()}
                isLoading={requestsQuery.isFetching}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Atualizar
              </Button>
              <Button type="button" size="sm" onClick={() => setNewDsrOpen(true)}>
                <Plus className="h-3.5 w-3.5" />
                Nova Solicitação
              </Button>
            </div>
          </div>

          <DataTable
            columns={dsrColumns}
            data={requestsQuery.data ?? []}
            isLoading={requestsQuery.isLoading}
            keyExtractor={(item) => item.id}
            emptyTitle="Nenhuma solicitação LGPD registrada"
            emptyDescription="Solicitações abertas pelos titulares ou registradas pelo DPO aparecerão aqui."
          />
        </div>
      )}

      {/* Sub-tab 2: Privacy Incidents & ANPD 3-business-day deadline */}
      {subTab === 'incidents' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-foreground">
                Incidentes de Segurança & Prazo ANPD (Resolução CD/ANPD nº 15/2024)
              </h3>
              <p className="text-xs text-muted-foreground">
                Controle o prazo legal de 3 dias úteis para comunicação à ANPD e aos titulares.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void incidentsQuery.refetch()}
                isLoading={incidentsQuery.isFetching}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Atualizar
              </Button>
              <Button type="button" size="sm" onClick={() => setNewIncidentOpen(true)}>
                <Plus className="h-3.5 w-3.5" />
                Registrar Incidente
              </Button>
            </div>
          </div>

          {incidentsQuery.isLoading ? (
            <Card className="p-6 text-center text-xs text-muted-foreground">
              Carregando incidentes...
            </Card>
          ) : (incidentsQuery.data ?? []).length === 0 ? (
            <Card className="p-8 text-center space-y-2">
              <ShieldCheck className="mx-auto h-8 w-8 text-emerald-500" />
              <p className="text-sm font-medium text-foreground">
                Nenhum incidente de privacidade registrado
              </p>
              <p className="text-xs text-muted-foreground">
                Caso ocorra algum evento suspeito envolvendo dados pessoais, registre-o imediatamente para acompanhar o prazo de 3 dias úteis da ANPD.
              </p>
            </Card>
          ) : (
            <div className="space-y-3">
              {(incidentsQuery.data ?? []).map((incident) => {
                const anpd = getAnpdDeadlineStatus(incident);
                const sevVariant =
                  incident.severity === 'CRITICAL' || incident.severity === 'HIGH'
                    ? 'destructive'
                    : incident.severity === 'MEDIUM'
                      ? 'warning'
                      : 'secondary';
                return (
                  <Card key={incident.id} className="p-4 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="text-sm font-semibold text-foreground">
                            {incident.title}
                          </h4>
                          <Badge variant={sevVariant}>
                            Severidade: {SEVERITY_LABELS[incident.severity]}
                          </Badge>
                          <Badge variant="outline">
                            {INCIDENT_STATUS_LABELS[incident.status]}
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground">{incident.description}</p>
                      </div>

                      <Badge variant={anpd.variant} className="shrink-0 gap-1">
                        {anpd.variant === 'success' ? (
                          <CheckCircle2 className="h-3 w-3" />
                        ) : anpd.variant === 'destructive' ? (
                          <AlertTriangle className="h-3 w-3" />
                        ) : (
                          <Clock className="h-3 w-3" />
                        )}
                        {anpd.label}
                      </Badge>
                    </div>

                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      <span>Detectado em: {formatDateTime(incident.detected_at)}</span>
                      {incident.anpd_notification_deadline && (
                        <span>
                          Prazo ANPD: {formatDateTime(incident.anpd_notification_deadline)}
                        </span>
                      )}
                      <span>Titulares estimados: {incident.estimated_affected_subjects}</span>
                      {incident.affected_data_categories.length > 0 && (
                        <span>
                          Dados afetados: {incident.affected_data_categories.join(', ')}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
                      {!incident.notified_authority && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={updateIncidentMutation.isPending}
                          onClick={() =>
                            updateIncidentMutation.mutate({
                              id: incident.id,
                              data: {
                                notified_authority: true,
                                authority_notified_at: new Date().toISOString(),
                              },
                            })
                          }
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                          Marcar ANPD Notificada
                        </Button>
                      )}
                      {!incident.notified_subjects && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={updateIncidentMutation.isPending}
                          onClick={() =>
                            updateIncidentMutation.mutate({
                              id: incident.id,
                              data: { notified_subjects: true },
                            })
                          }
                        >
                          Marcar Titulares Notificados
                        </Button>
                      )}
                      {incident.status !== 'RESOLVED' && (
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          disabled={updateIncidentMutation.isPending}
                          onClick={() =>
                            updateIncidentMutation.mutate({
                              id: incident.id,
                              data: { status: 'RESOLVED' },
                            })
                          }
                        >
                          Marcar como Resolvido
                        </Button>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Sub-tab 3: Immutable Consent Records */}
      {subTab === 'consents' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-foreground">
                Histórico Imutável de Consentimentos
              </h3>
              <p className="text-xs text-muted-foreground">
                Evidências de aceite com data, versão da política e IP. Registros não podem ser alterados retroativamente — apenas revogados.
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void consentsQuery.refetch()}
              isLoading={consentsQuery.isFetching}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Atualizar
            </Button>
          </div>

          <DataTable
            columns={consentColumns}
            data={consentsQuery.data ?? []}
            isLoading={consentsQuery.isLoading}
            keyExtractor={(item) => item.id}
            emptyTitle="Nenhum registro de consentimento encontrado"
            emptyDescription="Aceites registrados no cadastro e operação da plataforma aparecerão aqui."
          />
        </div>
      )}

      {/* Sub-tab 4: DPO & Privacy Contact */}
      {subTab === 'dpo' && (
        <Card>
          <CardHeader>
            <CardTitle>Encarregado pelo Tratamento de Dados (DPO)</CardTitle>
            <CardDescription>
              Informações de contato do DPO e canal oficial de privacidade da organização (LGPD Art. 41).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="Nome do Encarregado (DPO)"
                placeholder="Ex: Maria Oliveira"
                disabled={!isAdmin}
                value={dpoName}
                onChange={(e) => setDpoName(e.target.value)}
              />
              <Input
                label="E-mail do DPO"
                type="email"
                placeholder="Ex: dpo@empresa.com.br"
                disabled={!isAdmin}
                value={dpoEmail}
                onChange={(e) => setDpoEmail(e.target.value)}
              />
            </div>

            <Input
              label="Canal / URL de Atendimento ao Titular"
              placeholder="Ex: https://empresa.com.br/privacidade ou telefone dedicado"
              disabled={!isAdmin}
              value={privacyChannel}
              onChange={(e) => setPrivacyChannel(e.target.value)}
            />

            {isAdmin ? (
              <div className="flex justify-end">
                <Button
                  type="button"
                  isLoading={saveDpoMutation.isPending}
                  onClick={() => saveDpoMutation.mutate()}
                >
                  <Save className="h-4 w-4" />
                  Salvar Dados do DPO
                </Button>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                Apenas administradores podem editar os dados institucionais do DPO.
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {/* Confirm Execute DSR */}
      <ConfirmDialog
        open={Boolean(dsrToExecute)}
        onOpenChange={(open) => {
          if (!open) setDsrToExecute(null);
        }}
        variant={dsrToExecute?.request_type === 'DELETION' ? 'destructive' : 'default'}
        title="Executar solicitação LGPD"
        description={
          dsrToExecute?.request_type === 'DELETION'
            ? `ATENÇÃO: Isso anonimizará irreversivelmente os dados pessoais de ${dsrToExecute.requester_email} nesta organização e revogará seus consentimentos. Deseja continuar?`
            : `Confirmar a execução da solicitação de ${
                dsrToExecute ? DSR_TYPE_LABELS[dsrToExecute.request_type] : ''
              } para ${dsrToExecute?.requester_email ?? ''}?`
        }
        confirmLabel="Executar Agora"
        isLoading={executeDsrMutation.isPending}
        onConfirm={() => {
          if (dsrToExecute) executeDsrMutation.mutate(dsrToExecute);
        }}
      />

      {/* Dialog: Create DSR */}
      <Dialog open={newDsrOpen} onOpenChange={setNewDsrOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nova Solicitação de Titular (LGPD)</DialogTitle>
            <DialogDescription>
              Registre manualmente uma solicitação recebida por e-mail ou canal externo.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4 space-y-3">
            <Input
              label="Nome do Titular"
              required
              value={newDsrName}
              onChange={(e) => setNewDsrName(e.target.value)}
              placeholder="Nome completo"
            />
            <Input
              label="E-mail do Titular"
              type="email"
              required
              value={newDsrEmail}
              onChange={(e) => setNewDsrEmail(e.target.value)}
              placeholder="titular@exemplo.com"
            />
            <Select
              label="Tipo de Direito (Art. 18)"
              value={newDsrType}
              onChange={(e) => setNewDsrType(e.target.value as DsrRecord['request_type'])}
              options={Object.entries(DSR_TYPE_LABELS).map(([value, label]) => ({
                value,
                label,
              }))}
            />
          </div>
          <DialogFooter className="mt-4">
            <Button type="button" variant="outline" onClick={() => setNewDsrOpen(false)}>
              Cancelar
            </Button>
            <Button
              type="button"
              disabled={!newDsrName.trim() || !newDsrEmail.trim()}
              isLoading={createDsrMutation.isPending}
              onClick={() => createDsrMutation.mutate()}
            >
              Registrar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog: Register Privacy Incident */}
      <Dialog open={newIncidentOpen} onOpenChange={setNewIncidentOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Registrar Incidente de Segurança / Privacidade</DialogTitle>
            <DialogDescription>
              O sistema calculará automaticamente o prazo legal de 3 dias úteis para comunicação à ANPD.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4 space-y-3">
            <Input
              label="Título do Incidente"
              required
              value={incTitle}
              onChange={(e) => setIncTitle(e.target.value)}
              placeholder="Ex: Acesso indevido a relatório de clientes"
            />
            <Textarea
              label="Descrição do Ocorrido"
              required
              rows={3}
              value={incDesc}
              onChange={(e) => setIncDesc(e.target.value)}
              placeholder="Detalhe o evento, sistemas envolvidos e impacto inicial..."
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Select
                label="Severidade"
                value={incSeverity}
                onChange={(e) => setIncSeverity(e.target.value as IncidentRecord['severity'])}
                options={[
                  { value: 'LOW', label: 'Baixa' },
                  { value: 'MEDIUM', label: 'Média' },
                  { value: 'HIGH', label: 'Alta' },
                  { value: 'CRITICAL', label: 'Crítica' },
                ]}
              />
              <Input
                label="Titulares Estimados"
                type="number"
                min={0}
                value={incSubjects}
                onChange={(e) => setIncSubjects(e.target.value)}
              />
            </div>
            <Input
              label="Categorias de Dados Afetadas (separadas por vírgula)"
              value={incCategories}
              onChange={(e) => setIncCategories(e.target.value)}
              placeholder="email, telefone, cnpj"
            />
            <Textarea
              label="Medidas de Mitigação"
              rows={2}
              value={incMitigation}
              onChange={(e) => setIncMitigation(e.target.value)}
              placeholder="Ex: Revogação de sessões e bloqueio de credenciais..."
            />
          </div>
          <DialogFooter className="mt-4">
            <Button type="button" variant="outline" onClick={() => setNewIncidentOpen(false)}>
              Cancelar
            </Button>
            <Button
              type="button"
              disabled={!incTitle.trim() || !incDesc.trim()}
              isLoading={createIncidentMutation.isPending}
              onClick={() => createIncidentMutation.mutate()}
            >
              Registrar Incidente
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
