import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  History,
  Lock,
  Mail,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Shield,
  Trash2,
  User as UserIcon,
  UserCheck,
  UserX,
  Wrench,
} from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import { LgpdAdminPanel } from '@/components/admin/LgpdAdminPanel';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { DataTable, type DataTableColumn } from '@/components/shared/DataTable';
import { PageHeader } from '@/components/shared/PageHeader';
import { SearchInput } from '@/components/shared/SearchInput';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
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
import { useAuth } from '@/hooks/useAuth';
import api from '@/lib/axios';
import { USER_ROLE_LABELS } from '@/lib/constants';
import { cn, formatDateTime, formatPhone, getApiErrorMessage } from '@/lib/utils';
import { UserRole, type ApiResponse } from '@/types';

type AdminTab = 'technicians' | 'ticket_history' | 'audit_logs' | 'lgpd';

interface AdminUserRecord {
  id: string;
  email: string;
  first_name?: string;
  last_name?: string;
  full_name?: string;
  name?: string;
  phone?: string;
  role: UserRole;
  is_active: boolean;
  last_login?: string | null;
  created_at: string;
}

interface TicketHistoryRecord {
  id: string;
  ticket: string;
  ticket_protocol: string;
  changed_by?: string | null;
  changed_by_name?: string | null;
  field_changed: string;
  old_value: string;
  new_value: string;
  notes?: string;
  created_at: string;
}

interface AuditLogRecord {
  id: string;
  user?: string | null;
  user_email?: string | null;
  user_name?: string | null;
  action: string;
  model_name: string;
  object_id?: string;
  changes?: Record<string, unknown>;
  ip_address?: string | null;
  timestamp?: string;
  created_at: string;
}

const FIELD_LABELS: Record<string, string> = {
  status: 'Status',
  priority: 'Prioridade',
  category: 'Categoria',
  type: 'Tipo',
  customer: 'Cliente',
  assigned_team: 'Equipe',
  assigned_technician: 'Técnico',
  sla_deadline: 'Agendamento / SLA',
};

const createTechnicianSchema = z.object({
  first_name: z.string().min(2, 'Informe o nome.'),
  last_name: z.string().optional(),
  email: z.string().min(1, 'Informe o e-mail.').email('E-mail inválido.'),
  phone: z.string().optional(),
  role: z.enum(['technician', 'manager', 'admin']),
  password: z.string().min(8, 'A senha deve ter no mínimo 8 caracteres.'),
});

type CreateTechnicianValues = z.infer<typeof createTechnicianSchema>;

const editTechnicianSchema = z.object({
  first_name: z.string().min(2, 'Informe o nome.'),
  last_name: z.string().optional(),
  email: z.string().min(1, 'Informe o e-mail.').email('E-mail inválido.'),
  phone: z.string().optional(),
  role: z.enum(['technician', 'manager', 'admin']),
  password: z
    .string()
    .optional()
    .refine((val) => !val || val.length >= 8, {
      message: 'A nova senha deve ter no mínimo 8 caracteres.',
    }),
});

type EditTechnicianValues = z.infer<typeof editTechnicianSchema>;

function extractList<T>(raw: ApiResponse<T[]> | T[] | { results?: T[]; data?: T[] }): T[] {
  if (Array.isArray(raw)) return raw;
  if ('data' in raw && Array.isArray(raw.data)) return raw.data;
  if ('results' in raw && Array.isArray(raw.results)) return raw.results;
  return [];
}

export function AdminPanelPage() {
  const { user: currentUser } = useAuth();
  const isAdmin = currentUser?.role === UserRole.ADMIN;
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = React.useState<AdminTab>('technicians');

  // Technicians / Users state
  const [userSearch, setUserSearch] = React.useState('');
  const [roleFilter, setRoleFilter] = React.useState<string>('');
  const [createDialogOpen, setCreateDialogOpen] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [successMsg, setSuccessMsg] = React.useState<string | null>(null);
  const [selectedUserIds, setSelectedUserIds] = React.useState<string[]>([]);
  const [usersToDelete, setUsersToDelete] = React.useState<AdminUserRecord[]>([]);
  const [editingUser, setEditingUser] = React.useState<AdminUserRecord | null>(null);
  const [editError, setEditError] = React.useState<string | null>(null);

  // Ticket history state
  const [historySearch, setHistorySearch] = React.useState('');

  // Audit logs state
  const [auditSearch, setAuditSearch] = React.useState('');
  const [auditActionFilter, setAuditActionFilter] = React.useState('');

  // Queries
  const usersQuery = useQuery<AdminUserRecord[]>({
    queryKey: ['admin-users', { userSearch, roleFilter }],
    queryFn: async () => {
      const response = await api.get('/users', {
        params: {
          page_size: 100,
          ...(userSearch ? { search: userSearch } : {}),
          ...(roleFilter ? { role: roleFilter } : {}),
        },
      });
      return extractList<AdminUserRecord>(response.data);
    },
    enabled: activeTab === 'technicians',
  });

  const historyQuery = useQuery<TicketHistoryRecord[]>({
    queryKey: ['admin-ticket-history', { historySearch }],
    queryFn: async () => {
      const response = await api.get('/tickets/history', {
        params: {
          page_size: 100,
          ...(historySearch ? { search: historySearch } : {}),
        },
      });
      return extractList<TicketHistoryRecord>(response.data);
    },
    enabled: isAdmin && activeTab === 'ticket_history',
  });

  const auditQuery = useQuery<AuditLogRecord[]>({
    queryKey: ['admin-audit-logs', { auditSearch, auditActionFilter }],
    queryFn: async () => {
      const response = await api.get('/audit', {
        params: {
          page_size: 100,
          ...(auditSearch ? { search: auditSearch } : {}),
          ...(auditActionFilter ? { action: auditActionFilter } : {}),
        },
      });
      return extractList<AuditLogRecord>(response.data);
    },
    enabled: isAdmin && activeTab === 'audit_logs',
  });

  const createUserMutation = useMutation({
    mutationFn: async (values: CreateTechnicianValues) => {
      const response = await api.post('/users', {
        first_name: values.first_name.trim(),
        last_name: (values.last_name || '').trim(),
        email: values.email.trim().toLowerCase(),
        phone: (values.phone || '').trim(),
        role: values.role,
        password: values.password,
        is_active: true,
      });
      return response.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      void queryClient.invalidateQueries({ queryKey: ['users'] });
      setCreateDialogOpen(false);
      setSuccessMsg('Usuário cadastrado com sucesso! Ele já pode fazer login no sistema.');
      reset({
        first_name: '',
        last_name: '',
        email: '',
        phone: '',
        role: 'technician',
        password: '',
      });
    },
  });

  const updateUserMutation = useMutation({
    mutationFn: async ({ id, values }: { id: string; values: EditTechnicianValues }) => {
      const payload: Record<string, unknown> = {
        first_name: values.first_name.trim(),
        last_name: (values.last_name || '').trim(),
        email: values.email.trim().toLowerCase(),
        phone: (values.phone || '').trim(),
        role: values.role,
      };
      if (values.password && values.password.trim()) {
        payload.password = values.password.trim();
      }
      const response = await api.patch(`/users/${id}`, payload);
      return response.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      void queryClient.invalidateQueries({ queryKey: ['users'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-audit-logs'] });
      setEditingUser(null);
      setSuccessMsg('Dados do técnico/usuário atualizados com sucesso!');
    },
  });

  const {
    register: registerEdit,
    handleSubmit: handleEditSubmit,
    reset: resetEdit,
    formState: { errors: editErrors },
  } = useForm<EditTechnicianValues>({
    resolver: zodResolver(editTechnicianSchema),
  });

  const openEditDialog = (target: AdminUserRecord) => {
    setEditError(null);
    setSuccessMsg(null);
    setEditingUser(target);
    const fullName = target.full_name || target.name || '';
    const [fallbackFirst, ...fallbackRest] = fullName.trim().split(/\s+/);
    resetEdit({
      first_name: target.first_name || fallbackFirst || '',
      last_name: target.last_name || fallbackRest.join(' '),
      email: target.email,
      phone: target.phone || '',
      role: (target.role === 'admin' || target.role === 'manager' ? target.role : 'technician'),
      password: '',
    });
  };

  const onEditSubmit = async (values: EditTechnicianValues) => {
    if (!editingUser) return;
    setEditError(null);
    try {
      await updateUserMutation.mutateAsync({ id: editingUser.id, values });
    } catch (error) {
      setEditError(getApiErrorMessage(error, 'Não foi possível atualizar o usuário.'));
    }
  };

  const toggleActiveMutation = useMutation({
    mutationFn: async (target: AdminUserRecord) => {
      const response = await api.patch(`/users/${target.id}`, {
        is_active: !target.is_active,
      });
      return response.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      void queryClient.invalidateQueries({ queryKey: ['users'] });
    },
  });

  const deleteUsersMutation = useMutation({
    mutationFn: async (targets: AdminUserRecord[]) => {
      await Promise.all(targets.map((target) => api.delete(`/users/${target.id}`)));
    },
    onSuccess: (_data, targets) => {
      void queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      void queryClient.invalidateQueries({ queryKey: ['users'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-audit-logs'] });
      setSelectedUserIds((prev) =>
        prev.filter((id) => !targets.some((t) => t.id === id)),
      );
      setUsersToDelete([]);
      setSuccessMsg(
        targets.length === 1
          ? 'Técnico/usuário excluído com sucesso.'
          : `${targets.length} usuários excluídos com sucesso.`,
      );
    },
    onError: (error) => {
      setUsersToDelete([]);
      setFormError(getApiErrorMessage(error, 'Não foi possível excluir o(s) usuário(s).'));
    },
  });

  const toggleSelectUser = (userId: string) => {
    setSelectedUserIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId],
    );
  };

  const selectableUsers = React.useMemo(
    () =>
      (usersQuery.data ?? []).filter(
        (u) => u.id !== currentUser?.id && (isAdmin || u.role !== UserRole.ADMIN),
      ),
    [usersQuery.data, currentUser?.id, isAdmin],
  );

  const allSelectableChecked =
    selectableUsers.length > 0 &&
    selectableUsers.every((u) => selectedUserIds.includes(u.id));

  const toggleSelectAll = () => {
    if (allSelectableChecked) {
      setSelectedUserIds([]);
    } else {
      setSelectedUserIds(selectableUsers.map((u) => u.id));
    }
  };

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CreateTechnicianValues>({
    resolver: zodResolver(createTechnicianSchema),
    defaultValues: {
      first_name: '',
      last_name: '',
      email: '',
      phone: '',
      role: 'technician',
      password: '',
    },
  });

  const onCreateSubmit = async (values: CreateTechnicianValues) => {
    setFormError(null);
    setSuccessMsg(null);
    try {
      await createUserMutation.mutateAsync(values);
    } catch (error) {
      setFormError(getApiErrorMessage(error, 'Não foi possível cadastrar o usuário.'));
    }
  };

  const userColumns: DataTableColumn<AdminUserRecord>[] = [
    {
      key: 'select',
      header: (
        <input
          type="checkbox"
          aria-label="Selecionar todos"
          className="h-4 w-4 rounded border-border accent-primary cursor-pointer"
          checked={allSelectableChecked}
          disabled={selectableUsers.length === 0}
          onChange={toggleSelectAll}
        />
      ) as unknown as string,
      cell: (item) => {
        const isProtected = item.id === currentUser?.id || (!isAdmin && item.role === UserRole.ADMIN);
        return (
          <input
            type="checkbox"
            aria-label={`Selecionar ${item.full_name || item.email}`}
            className="h-4 w-4 rounded border-border accent-primary cursor-pointer disabled:opacity-40"
            checked={selectedUserIds.includes(item.id)}
            disabled={isProtected}
            onChange={() => toggleSelectUser(item.id)}
          />
        );
      },
    },
    {
      key: 'user',
      header: 'Usuário',
      cell: (item) => {
        const displayName = item.full_name || item.name || `${item.first_name || ''} ${item.last_name || ''}`.trim() || item.email;
        return (
          <div className="flex items-center gap-3">
            <Avatar name={displayName} size="sm" />
            <div className="min-w-0">
              <p className="truncate font-semibold text-foreground">{displayName}</p>
              <p className="truncate text-xs text-muted-foreground">{item.email}</p>
            </div>
          </div>
        );
      },
    },
    {
      key: 'phone',
      header: 'Telefone',
      cell: (item) => (
        <span className="text-sm text-muted-foreground">
          {item.phone ? formatPhone(item.phone) : '—'}
        </span>
      ),
    },
    {
      key: 'role',
      header: 'Cargo',
      cell: (item) => (
        <Badge variant={item.role === UserRole.ADMIN ? 'default' : item.role === UserRole.TECHNICIAN ? 'info' : 'secondary'}>
          {USER_ROLE_LABELS[item.role] || item.role}
        </Badge>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (item) => (
        <Badge variant={item.is_active ? 'success' : 'secondary'}>
          {item.is_active ? 'Ativo' : 'Inativo'}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Ações',
      cell: (item) => {
        const isProtected = item.id === currentUser?.id || (!isAdmin && item.role === UserRole.ADMIN);
        return (
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isProtected}
              onClick={() => openEditDialog(item)}
              title={isProtected ? 'Sem permissão para editar esta conta' : 'Editar usuário'}
            >
              <Pencil className="h-3.5 w-3.5" />
              Editar
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isProtected || toggleActiveMutation.isPending}
              onClick={() => void toggleActiveMutation.mutateAsync(item)}
              title={isProtected ? 'Sem permissão para alterar esta conta' : undefined}
            >
              {item.is_active ? (
                <>
                  <UserX className="h-3.5 w-3.5" />
                  Desativar
                </>
              ) : (
                <>
                  <UserCheck className="h-3.5 w-3.5" />
                  Reativar
                </>
              )}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-950/50"
              disabled={isProtected || deleteUsersMutation.isPending}
              onClick={() => setUsersToDelete([item])}
              title={isProtected ? 'Sem permissão para excluir esta conta' : 'Excluir usuário'}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Excluir
            </Button>
          </div>
        );
      },
    },
  ];

  const historyColumns: DataTableColumn<TicketHistoryRecord>[] = [
    {
      key: 'protocol',
      header: 'Chamado',
      cell: (item) => (
        <Link
          to={`/admin/tickets/${item.ticket}`}
          className="font-mono text-xs font-semibold text-primary hover:underline"
        >
          #{item.ticket_protocol}
        </Link>
      ),
    },
    {
      key: 'field',
      header: 'Campo',
      cell: (item) => (
        <Badge variant="outline">
          {FIELD_LABELS[item.field_changed] || item.field_changed}
        </Badge>
      ),
    },
    {
      key: 'change',
      header: 'Alteração',
      cell: (item) => (
        <div className="text-xs">
          <span className="text-muted-foreground">{item.old_value || '—'}</span>
          <span className="mx-1.5 text-muted-foreground">→</span>
          <span className="font-semibold text-foreground">{item.new_value || '—'}</span>
          {item.notes && (
            <p className="mt-0.5 text-muted-foreground">{item.notes}</p>
          )}
        </div>
      ),
    },
    {
      key: 'changed_by',
      header: 'Responsável',
      cell: (item) => (
        <span className="text-sm text-foreground">
          {item.changed_by_name || 'Sistema'}
        </span>
      ),
    },
    {
      key: 'created_at',
      header: 'Data / Hora',
      cell: (item) => (
        <span className="text-xs text-muted-foreground">
          {formatDateTime(item.created_at)}
        </span>
      ),
    },
  ];

  const auditColumns: DataTableColumn<AuditLogRecord>[] = [
    {
      key: 'action',
      header: 'Ação',
      cell: (item) => {
        const variant =
          item.action === 'DELETE'
            ? 'destructive'
            : item.action === 'CREATE'
              ? 'success'
              : item.action === 'UPDATE'
                ? 'warning'
                : 'secondary';
        return <Badge variant={variant}>{item.action}</Badge>;
      },
    },
    {
      key: 'model',
      header: 'Recurso / Detalhes',
      cell: (item) => {
        const method = typeof item.changes?.method === 'string' ? item.changes.method : '';
        const path = typeof item.changes?.path === 'string' ? item.changes.path : '';
        const payload =
          item.changes?.payload && typeof item.changes.payload === 'object'
            ? (item.changes.payload as Record<string, unknown>)
            : null;
        const summary = payload
          ? Object.entries(payload)
              .filter(([k, v]) => v !== undefined && v !== null && v !== '' && k !== 'password')
              .slice(0, 3)
              .map(([k, v]) => `${k}: ${typeof v === 'object' ? '...' : String(v)}`)
              .join(' · ')
          : '';
        return (
          <div className="max-w-[280px]">
            <p className="font-medium text-foreground">{item.model_name}</p>
            {(method || path) && (
              <p className="font-mono text-[11px] text-muted-foreground truncate">
                {method} {path}
              </p>
            )}
            {summary && (
              <p className="text-[11px] text-muted-foreground truncate">{summary}</p>
            )}
          </div>
        );
      },
    },
    {
      key: 'user',
      header: 'Usuário',
      cell: (item) => (
        <div className="text-xs">
          <p className="font-medium text-foreground">{item.user_name || 'Sistema'}</p>
          {item.user_email && (
            <p className="text-muted-foreground">{item.user_email}</p>
          )}
        </div>
      ),
    },
    {
      key: 'ip',
      header: 'IP',
      cell: (item) => (
        <span className="font-mono text-xs text-muted-foreground">
          {item.ip_address || '—'}
        </span>
      ),
    },
    {
      key: 'timestamp',
      header: 'Data / Hora',
      cell: (item) => (
        <span className="text-xs text-muted-foreground">
          {formatDateTime(item.timestamp || item.created_at)}
        </span>
      ),
    },
  ];

  const tabs: { id: AdminTab; label: string; icon: typeof Shield }[] = isAdmin
    ? [
        { id: 'technicians', label: 'Técnicos & Usuários', icon: Wrench },
        { id: 'ticket_history', label: 'Histórico de Chamados', icon: History },
        { id: 'audit_logs', label: 'Logs de Auditoria', icon: Activity },
        { id: 'lgpd', label: 'LGPD & Privacidade', icon: Shield },
      ]
    : [
        { id: 'technicians', label: 'Técnicos & Usuários', icon: Wrench },
        { id: 'lgpd', label: 'LGPD & Privacidade', icon: Shield },
      ];

  return (
    <div className="space-y-5 page-enter">
      <PageHeader
        title={isAdmin ? 'Painel do Administrador' : 'Gestão de Técnicos'}
        subtitle={
          isAdmin
            ? 'Gerencie técnicos, acompanhe o histórico de chamados e audite logs do sistema'
            : 'Cadastre, ative ou remova técnicos e membros da sua organização'
        }
        actions={
          <Button
            onClick={() => {
              setFormError(null);
              setSuccessMsg(null);
              setCreateDialogOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Adicionar Técnico
          </Button>
        }
      />

      {successMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300">
          {successMsg}
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-border pb-3">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                'inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition-all',
                active
                  ? 'bg-primary text-white shadow-sm shadow-primary/25'
                  : 'bg-card text-muted-foreground border border-border hover:bg-accent hover:text-foreground',
              )}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab 1: Technicians & Users */}
      {activeTab === 'technicians' && (
        <div className="space-y-4">
          <Card className="p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="flex-1">
                <SearchInput
                  value={userSearch}
                  onChange={setUserSearch}
                  placeholder="Buscar por nome, e-mail ou telefone..."
                />
              </div>
              <div className="w-full sm:w-52">
                <Select
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value)}
                  options={[
                    { value: '', label: 'Todos os cargos' },
                    { value: 'technician', label: 'Técnicos' },
                    { value: 'manager', label: 'Gerentes' },
                    { value: 'admin', label: 'Administradores' },
                  ]}
                />
              </div>
              {selectedUserIds.length > 0 && (
                <Button
                  type="button"
                  variant="destructive"
                  onClick={() => {
                    const targets = (usersQuery.data ?? []).filter((u) =>
                      selectedUserIds.includes(u.id),
                    );
                    if (targets.length > 0) setUsersToDelete(targets);
                  }}
                >
                  <Trash2 className="h-4 w-4" />
                  Excluir selecionados ({selectedUserIds.length})
                </Button>
              )}
            </div>
          </Card>

          <DataTable
            columns={userColumns}
            data={usersQuery.data ?? []}
            isLoading={usersQuery.isLoading}
            keyExtractor={(item) => item.id}
            emptyTitle="Nenhum usuário encontrado"
            emptyDescription="Clique em 'Adicionar Técnico' para cadastrar membros na sua organização."
          />
        </div>
      )}

      {/* Tab 2: Ticket History */}
      {isAdmin && activeTab === 'ticket_history' && (
        <div className="space-y-4">
          <Card className="p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex-1">
                <SearchInput
                  value={historySearch}
                  onChange={setHistorySearch}
                  placeholder="Buscar por protocolo, campo ou observação..."
                />
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void historyQuery.refetch()}
                isLoading={historyQuery.isFetching}
              >
                <RefreshCw className="h-4 w-4" />
                Atualizar
              </Button>
            </div>
          </Card>

          <DataTable
            columns={historyColumns}
            data={historyQuery.data ?? []}
            isLoading={historyQuery.isLoading}
            keyExtractor={(item) => item.id}
            emptyTitle="Sem movimentações registradas"
            emptyDescription="Todas as aberturas, atribuições e mudanças de status de chamados aparecerão aqui."
          />
        </div>
      )}

      {/* Tab 3: Audit Logs */}
      {isAdmin && activeTab === 'audit_logs' && (
        <div className="space-y-4">
          <Card className="p-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <div className="sm:col-span-2">
                <SearchInput
                  value={auditSearch}
                  onChange={setAuditSearch}
                  placeholder="Buscar por recurso, e-mail ou IP..."
                />
              </div>
              <Select
                value={auditActionFilter}
                onChange={(e) => setAuditActionFilter(e.target.value)}
                options={[
                  { value: '', label: 'Todas as ações' },
                  { value: 'CREATE', label: 'Criação (CREATE)' },
                  { value: 'UPDATE', label: 'Atualização (UPDATE)' },
                  { value: 'DELETE', label: 'Remoção (DELETE)' },
                  { value: 'LOGIN', label: 'Login (LOGIN)' },
                ]}
              />
              <Button
                variant="outline"
                onClick={() => void auditQuery.refetch()}
                isLoading={auditQuery.isFetching}
              >
                <RefreshCw className="h-4 w-4" />
                Atualizar
              </Button>
            </div>
          </Card>

          <DataTable
            columns={auditColumns}
            data={auditQuery.data ?? []}
            isLoading={auditQuery.isLoading}
            keyExtractor={(item) => item.id}
            emptyTitle="Nenhum log de auditoria encontrado"
            emptyDescription="Eventos de auditoria registrados na sua organização aparecerão aqui."
          />
        </div>
      )}

      {/* Tab 4: LGPD & Privacy */}
      {activeTab === 'lgpd' && <LgpdAdminPanel isAdmin={isAdmin} />}

      {/* Modal: Create Technician / User */}
      <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-primary" />
              Adicionar Técnico / Usuário
            </DialogTitle>
            <DialogDescription>
              Crie um acesso para um técnico ou membro da sua empresa sem precisar do Django Admin.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit(onCreateSubmit)} className="space-y-3.5" noValidate>
            {formError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:border-red-800/70 dark:bg-red-950/60 dark:text-red-300">
                {formError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                label="Nome"
                required
                placeholder="Ex: João"
                leftIcon={<UserIcon className="h-4 w-4" />}
                error={errors.first_name?.message}
                {...register('first_name')}
              />
              <Input
                label="Sobrenome"
                placeholder="Ex: Silva"
                error={errors.last_name?.message}
                {...register('last_name')}
              />
            </div>

            <Input
              label="E-mail de acesso"
              type="email"
              required
              placeholder="joao@empresa.com"
              leftIcon={<Mail className="h-4 w-4" />}
              error={errors.email?.message}
              {...register('email')}
            />

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                label="Telefone / WhatsApp"
                type="tel"
                placeholder="(11) 99999-9999"
                leftIcon={<Phone className="h-4 w-4" />}
                error={errors.phone?.message}
                {...register('phone')}
              />
              <Select
                label="Cargo"
                options={[
                  { value: 'technician', label: 'Técnico' },
                  { value: 'manager', label: 'Gerente' },
                  ...(isAdmin ? [{ value: 'admin', label: 'Administrador' }] : []),
                ]}
                error={errors.role?.message}
                {...register('role')}
              />
            </div>

            <Input
              label="Senha inicial"
              type="password"
              required
              placeholder="Mínimo 8 caracteres"
              leftIcon={<Lock className="h-4 w-4" />}
              error={errors.password?.message}
              {...register('password')}
            />

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateDialogOpen(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" isLoading={createUserMutation.isPending}>
                <Plus className="h-4 w-4" />
                Cadastrar
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      {/* Modal: Edit Technician / User */}
      <Dialog
        open={Boolean(editingUser)}
        onOpenChange={(open) => {
          if (!open) setEditingUser(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Pencil className="h-5 w-5 text-primary" />
              Editar Técnico / Usuário
            </DialogTitle>
            <DialogDescription>
              Atualize os dados do membro. Deixe a senha em branco para manter a atual.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleEditSubmit(onEditSubmit)} className="space-y-3.5" noValidate>
            {editError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:border-red-800/70 dark:bg-red-950/60 dark:text-red-300">
                {editError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                label="Nome"
                required
                leftIcon={<UserIcon className="h-4 w-4" />}
                error={editErrors.first_name?.message}
                {...registerEdit('first_name')}
              />
              <Input
                label="Sobrenome"
                error={editErrors.last_name?.message}
                {...registerEdit('last_name')}
              />
            </div>

            <Input
              label="E-mail de acesso"
              type="email"
              required
              leftIcon={<Mail className="h-4 w-4" />}
              error={editErrors.email?.message}
              {...registerEdit('email')}
            />

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                label="Telefone / WhatsApp"
                type="tel"
                leftIcon={<Phone className="h-4 w-4" />}
                error={editErrors.phone?.message}
                {...registerEdit('phone')}
              />
              <Select
                label="Cargo"
                options={[
                  { value: 'technician', label: 'Técnico' },
                  { value: 'manager', label: 'Gerente' },
                  ...(isAdmin ? [{ value: 'admin', label: 'Administrador' }] : []),
                ]}
                error={editErrors.role?.message}
                {...registerEdit('role')}
              />
            </div>

            <Input
              label="Nova senha (opcional)"
              type="password"
              placeholder="Deixe em branco para manter a atual"
              leftIcon={<Lock className="h-4 w-4" />}
              error={editErrors.password?.message}
              {...registerEdit('password')}
            />

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditingUser(null)}
              >
                Cancelar
              </Button>
              <Button type="submit" isLoading={updateUserMutation.isPending}>
                Salvar alterações
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Confirm Delete Technician(s) */}
      <ConfirmDialog
        open={usersToDelete.length > 0}
        onOpenChange={(open) => {
          if (!open) setUsersToDelete([]);
        }}
        title={
          usersToDelete.length === 1
            ? 'Excluir técnico / usuário'
            : `Excluir ${usersToDelete.length} usuários selecionados`
        }
        description={
          usersToDelete.length === 1
            ? `Tem certeza que deseja excluir "${usersToDelete[0].full_name || usersToDelete[0].email}"? Esta conta perderá o acesso ao sistema.`
            : `Tem certeza que deseja excluir os ${usersToDelete.length} usuários selecionados? Eles perderão o acesso ao sistema.`
        }
        confirmLabel="Excluir"
        variant="destructive"
        isLoading={deleteUsersMutation.isPending}
        onConfirm={() => {
          if (usersToDelete.length > 0) {
            void deleteUsersMutation.mutateAsync(usersToDelete);
          }
        }}
      />
    </div>
  );
}
