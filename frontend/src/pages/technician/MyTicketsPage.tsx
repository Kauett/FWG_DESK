import * as React from 'react';
import {
  ArrowRight,
  Calendar,
  ClipboardList,
  MapPin,
  Phone,
  Play,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { EmptyState } from '@/components/shared/EmptyState';
import { PageHeader } from '@/components/shared/PageHeader';
import { PriorityBadge } from '@/components/shared/PriorityBadge';
import { SearchInput } from '@/components/shared/SearchInput';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { CardSkeleton } from '@/components/ui/loading';
import { useAuth } from '@/hooks/useAuth';
import { useTickets, useUpdateTicketStatus } from '@/hooks/useTickets';
import { cn, formatDateTime, formatPhone } from '@/lib/utils';
import { TicketStatus, type Ticket } from '@/types';

type QuickTab = 'all' | 'pending' | 'active' | 'completed';

const QUICK_TABS: Array<{ id: QuickTab; label: string }> = [
  { id: 'all', label: 'Todos' },
  { id: 'pending', label: 'Pendentes' },
  { id: 'active', label: 'Em Execução' },
  { id: 'completed', label: 'Concluídos' },
];

export function MyTicketsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [tab, setTab] = React.useState<QuickTab>('all');
  const [search, setSearch] = React.useState('');

  const { data, isLoading, isError, refetch } = useTickets({
    assigned_to_id: user?.id,
    search,
    per_page: 50,
  });

  const updateStatus = useUpdateTicketStatus();
  const [startingId, setStartingId] = React.useState<string | null>(null);

  const tickets = React.useMemo(() => data?.data ?? [], [data]);

  const filteredTickets = React.useMemo(() => {
    return tickets.filter((ticket) => {
      if (tab === 'pending') {
        return (
          ticket.status === TicketStatus.OPEN ||
          ticket.status === TicketStatus.ASSIGNED
        );
      }
      if (tab === 'active') {
        return (
          ticket.status === TicketStatus.IN_PROGRESS ||
          ticket.status === TicketStatus.WAITING_PARTS ||
          ticket.status === TicketStatus.PAUSED
        );
      }
      if (tab === 'completed') {
        return ticket.status === TicketStatus.COMPLETED;
      }
      return true;
    });
  }, [tickets, tab]);

  const handleQuickStart = async (ticket: Ticket) => {
    setStartingId(ticket.id);
    try {
      await updateStatus.mutateAsync({
        id: ticket.id,
        status: TicketStatus.IN_PROGRESS,
        notes: 'Atendimento iniciado pelo técnico em campo.',
      });
      navigate(`/technician/tickets/${ticket.id}`);
    } finally {
      setStartingId(null);
    }
  };

  return (
    <div className="space-y-4 page-enter">
      <PageHeader
        title="Meus Chamados"
        subtitle={`Olá, ${user?.name?.split(' ')[0] || 'Técnico'} — acompanhe suas ordens do dia`}
        actions={
          <Button onClick={() => navigate('/technician/tickets/new')}>
            <Plus className="h-4 w-4" />
            Novo Chamado
          </Button>
        }
      />

      {/* Search & Status Tabs */}
      <div className="space-y-3">
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Buscar chamado, código ou cliente..."
        />

        <div className="flex gap-2 overflow-x-auto pb-1">
          {QUICK_TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={cn(
                'shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all',
                tab === item.id
                  ? 'bg-primary text-white shadow-sm'
                  : 'border border-border bg-card text-muted-foreground hover:text-foreground',
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Tickets List */}
      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, idx) => (
            <CardSkeleton key={idx} rows={3} />
          ))}
        </div>
      ) : isError ? (
        <Card className="p-6 text-center space-y-3">
          <p className="text-sm text-red-600 dark:text-red-400">
            Não foi possível carregar seus chamados.
          </p>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            <RefreshCw className="h-4 w-4" />
            Tentar novamente
          </Button>
        </Card>
      ) : filteredTickets.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="Nenhum chamado encontrado"
          description="Você não possui chamados atribuídos para este filtro no momento."
        />
      ) : (
        <div className="space-y-3">
          {filteredTickets.map((ticket) => {
            const canQuickStart =
              ticket.status === TicketStatus.OPEN ||
              ticket.status === TicketStatus.ASSIGNED ||
              ticket.status === TicketStatus.PAUSED;

            return (
              <Card
                key={ticket.id}
                className="p-4 transition-all hover:border-primary/40"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-primary">
                    #{ticket.code}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <PriorityBadge priority={ticket.priority} />
                    <StatusBadge status={ticket.status} />
                  </div>
                </div>

                <h3 className="mt-2 text-base font-semibold text-foreground">
                  {ticket.title}
                </h3>

                <div className="mt-2.5 space-y-1.5 text-xs text-muted-foreground">
                  <p className="font-medium text-foreground">
                    Cliente: {ticket.customer?.name || 'Não informado'}
                  </p>

                  {ticket.service_address && (
                    <p className="flex items-start gap-1.5">
                      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                      <span>{ticket.service_address}</span>
                    </p>
                  )}

                  {ticket.scheduled_at && (
                    <p className="flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 shrink-0" />
                      <span>Agendado: {formatDateTime(ticket.scheduled_at)}</span>
                    </p>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-3">
                  {ticket.customer?.phone && (
                    <a
                      href={`tel:${ticket.customer.phone}`}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border px-3 text-xs font-medium text-foreground transition-colors hover:bg-accent"
                    >
                      <Phone className="h-3.5 w-3.5 text-primary" />
                      {formatPhone(ticket.customer.phone)}
                    </a>
                  )}

                  <div className="ml-auto flex items-center gap-2">
                    {canQuickStart && (
                      <Button
                        type="button"
                        size="sm"
                        isLoading={startingId === ticket.id}
                        onClick={() => void handleQuickStart(ticket)}
                      >
                        <Play className="h-3.5 w-3.5" />
                        Iniciar
                      </Button>
                    )}

                    <Button
                      type="button"
                      variant={canQuickStart ? 'outline' : 'default'}
                      size="sm"
                      onClick={() => navigate(`/technician/tickets/${ticket.id}`)}
                    >
                      Execução
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
