import * as React from 'react';
import {
  Calendar,
  Clock,
  Mail,
  MapPin,
  Package,
  Phone,
  Trash2,
  User as UserIcon,
  UsersRound,
  Wrench,
} from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { PageHeader } from '@/components/shared/PageHeader';
import { PriorityBadge } from '@/components/shared/PriorityBadge';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PageLoading } from '@/components/ui/loading';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import {
  useDeleteTicket,
  useTicket,
  useUpdateTicketStatus,
} from '@/hooks/useTickets';
import {
  TICKET_CATEGORY_CONFIG,
  TICKET_STATUS_CONFIG,
} from '@/lib/constants';
import {
  formatDateTime,
  formatPhone,
  formatRelativeTime,
  getApiErrorMessage,
} from '@/lib/utils';
import { TicketStatus } from '@/types';

export function TicketDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const { data: ticket, isLoading, isError, refetch } = useTicket(id);
  const updateStatus = useUpdateTicketStatus();
  const deleteTicket = useDeleteTicket();

  const [selectedStatus, setSelectedStatus] = React.useState<TicketStatus>(
    TicketStatus.OPEN,
  );
  const [statusNote, setStatusNote] = React.useState('');
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = React.useState(false);

  React.useEffect(() => {
    if (ticket?.status) {
      setSelectedStatus(ticket.status);
    }
  }, [ticket?.status]);

  if (isLoading) {
    return <PageLoading message="Carregando detalhes do chamado..." />;
  }

  if (isError || !ticket) {
    return (
      <Card className="p-8 text-center space-y-4">
        <p className="text-sm text-muted-foreground">
          Não foi possível localizar este chamado.
        </p>
        <div className="flex justify-center gap-2">
          <Button variant="outline" onClick={() => navigate('/admin/tickets')}>
            Voltar para lista
          </Button>
          <Button onClick={() => void refetch()}>Tentar novamente</Button>
        </div>
      </Card>
    );
  }

  const handleStatusChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    try {
      await updateStatus.mutateAsync({
        id: ticket.id,
        status: selectedStatus,
        notes: statusNote.trim() || undefined,
      });
      setStatusNote('');
    } catch (error) {
      setActionError(
        getApiErrorMessage(error, 'Não foi possível atualizar o status do chamado.'),
      );
    }
  };

  const handleDelete = async () => {
    try {
      await deleteTicket.mutateAsync(ticket.id);
      navigate('/admin/tickets', { replace: true });
    } catch (error) {
      setActionError(getApiErrorMessage(error, 'Erro ao excluir chamado.'));
      setDeleteDialogOpen(false);
    }
  };

  const categoryConfig = TICKET_CATEGORY_CONFIG[ticket.category];

  return (
    <div className="space-y-5 page-enter">
      <PageHeader
        title={`#${ticket.code} — ${ticket.title}`}
        subtitle={`Aberto ${formatRelativeTime(ticket.created_at)}`}
        backTo="/admin/tickets"
        backLabel="Voltar para Chamados"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <PriorityBadge priority={ticket.priority} />
            <StatusBadge status={ticket.status} />
            <Button
              variant="outline"
              size="sm"
              className="text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-950/50"
              onClick={() => setDeleteDialogOpen(true)}
            >
              <Trash2 className="h-4 w-4" />
              Excluir
            </Button>
          </div>
        }
      />

      {actionError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-800/70 dark:bg-red-950/60 dark:text-red-300"
        >
          {actionError}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Main Column */}
        <div className="space-y-5 lg:col-span-2">
          {/* Details */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <CardTitle>Detalhes do Atendimento</CardTitle>
              {categoryConfig && (
                <Badge variant="outline" className={categoryConfig.badgeClass}>
                  {categoryConfig.label}
                </Badge>
              )}
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Descrição
                </h4>
                <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-foreground">
                  {ticket.description}
                </p>
              </div>

              {ticket.service_address && (
                <div className="flex items-start gap-2.5 rounded-xl border border-border bg-muted/30 p-3">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <div>
                    <p className="text-xs font-medium text-muted-foreground">
                      Local do Atendimento
                    </p>
                    <p className="text-sm font-medium text-foreground">
                      {ticket.service_address}
                    </p>
                  </div>
                </div>
              )}

              {ticket.notes && (
                <div className="rounded-xl border border-border bg-muted/30 p-3">
                  <p className="text-xs font-medium text-muted-foreground">Observações</p>
                  <p className="mt-1 text-sm text-foreground">{ticket.notes}</p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Diagnosis & Solution */}
          {(ticket.diagnosis || ticket.solution || (ticket.materials_used && ticket.materials_used.length > 0)) && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Wrench className="h-4 w-4 text-primary" />
                  Relatório Técnico
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {ticket.diagnosis && (
                  <div>
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Diagnóstico
                    </h4>
                    <p className="mt-1 whitespace-pre-line text-sm text-foreground">
                      {ticket.diagnosis}
                    </p>
                  </div>
                )}

                {ticket.solution && (
                  <div>
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Solução Aplicada
                    </h4>
                    <p className="mt-1 whitespace-pre-line text-sm text-foreground">
                      {ticket.solution}
                    </p>
                  </div>
                )}

                {ticket.materials_used && ticket.materials_used.length > 0 && (
                  <div>
                    <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      <Package className="h-3.5 w-3.5" />
                      Materiais Utilizados
                    </h4>
                    <div className="divide-y divide-border rounded-xl border border-border">
                      {ticket.materials_used.map((item, idx) => (
                        <div
                          key={item.id || idx}
                          className="flex items-center justify-between px-3 py-2 text-sm"
                        >
                          <span className="font-medium text-foreground">{item.name}</span>
                          <span className="text-muted-foreground">
                            {item.quantity} {item.unit}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* History Timeline */}
          <Card>
            <CardHeader>
              <CardTitle>Histórico do Chamado</CardTitle>
            </CardHeader>
            <CardContent>
              {!ticket.history || ticket.history.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Nenhum evento registrado no histórico até o momento.
                </p>
              ) : (
                <div className="relative space-y-4 pl-5 before:absolute before:left-[7px] before:top-2 before:bottom-2 before:w-px before:bg-border">
                  {ticket.history.map((item) => (
                    <div key={item.id} className="relative space-y-1">
                      <span className="absolute -left-[18px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-card bg-primary" />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-foreground">
                          {item.action}
                        </p>
                        <span className="text-xs text-muted-foreground">
                          {formatDateTime(item.created_at)}
                        </span>
                      </div>
                      <p className="text-sm text-muted-foreground">{item.description}</p>
                      {item.performed_by?.name && (
                        <p className="text-xs text-muted-foreground">
                          Por: {item.performed_by.name}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Sidebar Column */}
        <div className="space-y-5">
          {/* Status Action Card */}
          <Card>
            <CardHeader>
              <CardTitle>Atualizar Status</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleStatusChange} className="space-y-3">
                <Select
                  label="Novo Status"
                  value={selectedStatus}
                  onChange={(e) => setSelectedStatus(e.target.value as TicketStatus)}
                  options={Object.entries(TICKET_STATUS_CONFIG).map(([value, cfg]) => ({
                    value,
                    label: cfg.label,
                  }))}
                />

                <Textarea
                  label="Nota da atualização (opcional)"
                  rows={3}
                  placeholder="Adicione um comentário sobre a mudança..."
                  value={statusNote}
                  onChange={(e) => setStatusNote(e.target.value)}
                />

                <Button
                  type="submit"
                  className="w-full"
                  isLoading={updateStatus.isPending}
                >
                  Salvar Atualização
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* Customer Info Card */}
          <Card>
            <CardHeader>
              <CardTitle>Informações do Cliente</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex items-center gap-2.5">
                <UserIcon className="h-4 w-4 shrink-0 text-muted-foreground" />
                <span className="font-semibold text-foreground">
                  {ticket.customer?.name || 'Cliente não informado'}
                </span>
              </div>

              {ticket.customer?.phone && (
                <div className="flex items-center gap-2.5">
                  <Phone className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <a
                    href={`tel:${ticket.customer.phone}`}
                    className="text-primary hover:underline"
                  >
                    {formatPhone(ticket.customer.phone)}
                  </a>
                </div>
              )}

              {ticket.customer?.email && (
                <div className="flex items-center gap-2.5">
                  <Mail className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <a
                    href={`mailto:${ticket.customer.email}`}
                    className="truncate text-muted-foreground hover:text-foreground"
                  >
                    {ticket.customer.email}
                  </a>
                </div>
              )}

              {ticket.customer?.address && (
                <div className="flex items-start gap-2.5">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                  <span className="text-muted-foreground">
                    {[
                      ticket.customer.address,
                      ticket.customer.city,
                      ticket.customer.state,
                    ]
                      .filter(Boolean)
                      .join(', ')}
                  </span>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Assignment & Dates */}
          <Card>
            <CardHeader>
              <CardTitle>Responsável e Prazos</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-muted-foreground">
                  <UserIcon className="h-4 w-4" />
                  Técnico
                </span>
                <span className="font-medium text-foreground">
                  {ticket.assigned_to?.name || 'Não atribuído'}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-muted-foreground">
                  <UsersRound className="h-4 w-4" />
                  Equipe
                </span>
                <span className="font-medium text-foreground">
                  {ticket.team?.name || '—'}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-muted-foreground">
                  <Calendar className="h-4 w-4" />
                  Agendado
                </span>
                <span className="font-medium text-foreground">
                  {formatDateTime(ticket.scheduled_at)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-muted-foreground">
                  <Clock className="h-4 w-4" />
                  Concluído
                </span>
                <span className="font-medium text-foreground">
                  {formatDateTime(ticket.completed_at)}
                </span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        title="Excluir chamado"
        description={`Tem certeza que deseja excluir o chamado #${ticket.code}? Esta ação não poderá ser desfeita.`}
        confirmLabel="Excluir chamado"
        isLoading={deleteTicket.isPending}
        onConfirm={handleDelete}
      />
    </div>
  );
}
