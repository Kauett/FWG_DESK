import * as React from 'react';
import { FilterX, Plus, RefreshCw, Ticket as TicketIcon } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { DataTable, type DataTableColumn } from '@/components/shared/DataTable';
import { PageHeader } from '@/components/shared/PageHeader';
import { PriorityBadge } from '@/components/shared/PriorityBadge';
import { SearchInput } from '@/components/shared/SearchInput';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { useTickets } from '@/hooks/useTickets';
import {
  TICKET_CATEGORY_CONFIG,
  TICKET_PRIORITY_CONFIG,
  TICKET_STATUS_CONFIG,
} from '@/lib/constants';
import { formatDate } from '@/lib/utils';
import { TicketPriority, TicketStatus, type Ticket } from '@/types';

export function TicketListPage() {
  const navigate = useNavigate();

  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<TicketStatus | ''>('');
  const [priorityFilter, setPriorityFilter] = React.useState<TicketPriority | ''>('');
  const [page, setPage] = React.useState(1);

  const { data, isLoading, isError, refetch } = useTickets({
    search,
    status: statusFilter,
    priority: priorityFilter,
    page,
    per_page: 15,
  });

  const tickets = data?.data ?? [];
  const hasFilters = Boolean(search || statusFilter || priorityFilter);

  const clearFilters = () => {
    setSearch('');
    setStatusFilter('');
    setPriorityFilter('');
    setPage(1);
  };

  const columns: DataTableColumn<Ticket>[] = [
    {
      key: 'code',
      header: 'Código',
      cell: (ticket) => (
        <span className="font-mono text-xs font-semibold text-primary">
          #{ticket.code}
        </span>
      ),
    },
    {
      key: 'title',
      header: 'Chamado',
      cell: (ticket) => (
        <div className="max-w-[260px]">
          <p className="truncate font-medium text-foreground">{ticket.title}</p>
          <p className="truncate text-xs text-muted-foreground">
            {TICKET_CATEGORY_CONFIG[ticket.category]?.label || ticket.category}
          </p>
        </div>
      ),
    },
    {
      key: 'customer',
      header: 'Cliente',
      cell: (ticket) => (
        <span className="text-sm text-foreground">
          {ticket.customer?.name || '—'}
        </span>
      ),
    },
    {
      key: 'assigned_to',
      header: 'Técnico',
      cell: (ticket) => (
        <span className="text-sm text-muted-foreground">
          {ticket.assigned_to?.name || ticket.team?.name || 'Não atribuído'}
        </span>
      ),
    },
    {
      key: 'priority',
      header: 'Prioridade',
      cell: (ticket) => <PriorityBadge priority={ticket.priority} />,
    },
    {
      key: 'status',
      header: 'Status',
      cell: (ticket) => <StatusBadge status={ticket.status} />,
    },
    {
      key: 'created_at',
      header: 'Abertura',
      cell: (ticket) => (
        <span className="text-xs text-muted-foreground">
          {formatDate(ticket.created_at)}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-5 page-enter">
      <PageHeader
        title="Chamados"
        subtitle="Acompanhe, filtre e gerencie todas as ordens de atendimento"
        actions={
          <Button onClick={() => navigate('/admin/tickets/new')}>
            <Plus className="h-4 w-4" />
            Novo Chamado
          </Button>
        }
      />

      {/* Filter Bar */}
      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <SearchInput
            value={search}
            onChange={(val) => {
              setSearch(val);
              setPage(1);
            }}
            placeholder="Buscar por código, título ou cliente..."
            className="sm:col-span-2"
          />

          <Select
            aria-label="Filtrar por status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as TicketStatus | '');
              setPage(1);
            }}
            placeholder="Todos os status"
            options={Object.entries(TICKET_STATUS_CONFIG).map(([value, cfg]) => ({
              value,
              label: cfg.label,
            }))}
          />

          <Select
            aria-label="Filtrar por prioridade"
            value={priorityFilter}
            onChange={(e) => {
              setPriorityFilter(e.target.value as TicketPriority | '');
              setPage(1);
            }}
            placeholder="Todas as prioridades"
            options={Object.entries(TICKET_PRIORITY_CONFIG).map(([value, cfg]) => ({
              value,
              label: cfg.label,
            }))}
          />
        </div>

        {hasFilters && (
          <div className="mt-3 flex justify-end">
            <Button type="button" variant="ghost" size="sm" onClick={clearFilters}>
              <FilterX className="h-3.5 w-3.5" />
              Limpar filtros
            </Button>
          </div>
        )}
      </Card>

      {isError ? (
        <Card className="p-6 text-center space-y-3">
          <p className="text-sm text-red-600 dark:text-red-400">
            Erro ao carregar a lista de chamados.
          </p>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            <RefreshCw className="h-4 w-4" />
            Recarregar
          </Button>
        </Card>
      ) : (
        <DataTable
          data={tickets}
          columns={columns}
          keyExtractor={(item) => item.id}
          isLoading={isLoading}
          onRowClick={(ticket) => navigate(`/admin/tickets/${ticket.id}`)}
          pagination={data?.pagination}
          onPageChange={setPage}
          emptyIcon={TicketIcon}
          emptyTitle="Nenhum chamado encontrado"
          emptyDescription={
            hasFilters
              ? 'Nenhum chamado corresponde aos filtros selecionados.'
              : 'Crie seu primeiro chamado para começar os atendimentos.'
          }
          emptyAction={
            hasFilters ? (
              <Button variant="outline" onClick={clearFilters}>
                Limpar filtros
              </Button>
            ) : (
              <Button onClick={() => navigate('/admin/tickets/new')}>
                <Plus className="h-4 w-4" />
                Novo Chamado
              </Button>
            )
          }
          renderMobileCard={(ticket) => (
            <Card className="p-4 transition-all active:scale-[0.99] hover:border-primary/40">
              <div className="flex items-start justify-between gap-2">
                <span className="font-mono text-xs font-semibold text-primary">
                  #{ticket.code}
                </span>
                <StatusBadge status={ticket.status} />
              </div>

              <h3 className="mt-2 font-semibold text-foreground line-clamp-2">
                {ticket.title}
              </h3>

              <p className="mt-1 text-xs text-muted-foreground">
                Cliente: {ticket.customer?.name || 'Não informado'}
              </p>

              <div className="mt-3 flex items-center justify-between border-t border-border pt-2.5">
                <PriorityBadge priority={ticket.priority} />
                <span className="text-xs text-muted-foreground">
                  {formatDate(ticket.created_at)}
                </span>
              </div>
            </Card>
          )}
        />
      )}
    </div>
  );
}
