import * as React from 'react';
import { format, isSameDay, parseISO, startOfDay, subDays } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Plus,
  RefreshCw,
  Ticket as TicketIcon,
  Wrench,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { EmptyState } from '@/components/shared/EmptyState';
import { PageHeader } from '@/components/shared/PageHeader';
import { PriorityBadge } from '@/components/shared/PriorityBadge';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/loading';
import { useTheme } from '@/hooks/useTheme';
import { useTickets } from '@/hooks/useTickets';
import { TICKET_PRIORITY_CONFIG } from '@/lib/constants';
import { formatRelativeTime } from '@/lib/utils';
import { TicketPriority, TicketStatus } from '@/types';

export function DashboardPage() {
  const navigate = useNavigate();
  const { isDark } = useTheme();
  const { data: ticketsResponse, isLoading, isError, refetch } = useTickets({
    per_page: 100,
  });

  const tickets = React.useMemo(() => ticketsResponse?.data ?? [], [ticketsResponse]);

  const metrics = React.useMemo(() => {
    const rawResp = ticketsResponse as
      | { pagination?: { total?: number }; meta?: { total?: number }; count?: number }
      | undefined;
    const total = rawResp?.pagination?.total ?? rawResp?.meta?.total ?? rawResp?.count ?? tickets.length;
    const open = tickets.filter(
      (t) => t.status === TicketStatus.OPEN || t.status === TicketStatus.ASSIGNED,
    ).length;
    const inProgress = tickets.filter(
      (t) =>
        t.status === TicketStatus.IN_PROGRESS ||
        t.status === TicketStatus.WAITING_PARTS ||
        t.status === TicketStatus.PAUSED,
    ).length;
    const completed = tickets.filter((t) => t.status === TicketStatus.COMPLETED).length;

    return { total, open, inProgress, completed };
  }, [tickets, ticketsResponse?.pagination?.total]);

  const dailyChartData = React.useMemo(() => {
    const today = startOfDay(new Date());
    return Array.from({ length: 7 }).map((_, index) => {
      const targetDay = subDays(today, 6 - index);
      const count = tickets.filter((ticket) => {
        try {
          return isSameDay(parseISO(ticket.created_at), targetDay);
        } catch {
          return false;
        }
      }).length;

      return {
        day: format(targetDay, 'EEE', { locale: ptBR }).replace('.', ''),
        fullDate: format(targetDay, 'dd/MM', { locale: ptBR }),
        chamados: count,
      };
    });
  }, [tickets]);

  const priorityChartData = React.useMemo(() => {
    const priorities = [
      TicketPriority.LOW,
      TicketPriority.MEDIUM,
      TicketPriority.HIGH,
      TicketPriority.URGENT,
    ];

    return priorities.map((priority) => ({
      key: priority,
      name: TICKET_PRIORITY_CONFIG[priority].label,
      value: tickets.filter((t) => t.priority === priority).length,
      color: TICKET_PRIORITY_CONFIG[priority].color,
    }));
  }, [tickets]);

  const totalPriorityCount = priorityChartData.reduce((sum, item) => sum + item.value, 0);

  const recentTickets = React.useMemo(() => {
    return [...tickets]
      .sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
      )
      .slice(0, 5);
  }, [tickets]);

  const metricCards = [
    {
      label: 'Total de Chamados',
      value: metrics.total,
      icon: TicketIcon,
      accent: 'bg-primary/10 text-primary',
    },
    {
      label: 'Abertos',
      value: metrics.open,
      icon: AlertCircle,
      accent: 'bg-blue-500/10 text-blue-600 dark:text-blue-400',
    },
    {
      label: 'Em Andamento',
      value: metrics.inProgress,
      icon: Clock,
      accent: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
    },
    {
      label: 'Finalizados',
      value: metrics.completed,
      icon: CheckCircle2,
      accent: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
    },
  ];

  const gridStroke = isDark ? '#272930' : '#E5E7EB';
  const tickFill = isDark ? '#9CA3AF' : '#6B7280';

  return (
    <div className="space-y-6 page-enter">
      <PageHeader
        title="Dashboard"
        subtitle="Visão geral dos chamados e operações em campo"
        actions={
          <Button onClick={() => navigate('/admin/tickets/new')}>
            <Plus className="h-4 w-4" />
            Novo Chamado
          </Button>
        }
      />

      {isError && (
        <Card className="border-red-200 bg-red-50/70 p-4 dark:border-red-900/60 dark:bg-red-950/30">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-red-700 dark:text-red-300">
              Não foi possível carregar os dados do servidor. Verifique a conexão com o backend.
            </p>
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              <RefreshCw className="h-3.5 w-3.5" />
              Tentar novamente
            </Button>
          </div>
        </Card>
      )}

      {/* Metrics Grid */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {metricCards.map((card) => {
          const Icon = card.icon;
          return (
            <Card key={card.label} className="p-4 sm:p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-muted-foreground sm:text-sm">
                    {card.label}
                  </p>
                  {isLoading ? (
                    <Skeleton className="mt-2 h-8 w-16" />
                  ) : (
                    <p className="mt-1.5 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                      {card.value}
                    </p>
                  )}
                </div>
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${card.accent}`}
                >
                  <Icon className="h-5 w-5" />
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Daily Tickets Chart */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Chamados nos últimos 7 dias</CardTitle>
            <CardDescription>Volume diário de abertura de chamados</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <Skeleton className="h-[260px] w-full" />
            ) : (
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={dailyChartData}
                    margin={{ top: 10, right: 12, left: -18, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="fwgRedGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#DC2626" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#DC2626" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                    <XAxis
                      dataKey="fullDate"
                      tick={{ fill: tickFill, fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fill: tickFill, fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: isDark ? '#1C1E24' : '#FFFFFF',
                        borderColor: isDark ? '#272930' : '#E5E7EB',
                        borderRadius: '12px',
                        fontSize: '12px',
                        color: isDark ? '#F3F4F6' : '#111827',
                      }}
                      formatter={(value) => [`${value ?? 0} chamados`, 'Total']}
                    />
                    <Area
                      type="monotone"
                      dataKey="chamados"
                      stroke="#DC2626"
                      strokeWidth={2.5}
                      fillOpacity={1}
                      fill="url(#fwgRedGradient)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Priority Donut Chart */}
        <Card>
          <CardHeader>
            <CardTitle>Chamados por Prioridade</CardTitle>
            <CardDescription>Distribuição atual por nível de urgência</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <Skeleton className="h-[260px] w-full" />
            ) : totalPriorityCount === 0 ? (
              <div className="flex h-[240px] items-center justify-center text-sm text-muted-foreground">
                Sem dados de prioridade disponíveis.
              </div>
            ) : (
              <div className="space-y-4">
                <div className="h-[190px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={priorityChartData}
                        cx="50%"
                        cy="50%"
                        innerRadius={54}
                        outerRadius={78}
                        paddingAngle={3}
                        dataKey="value"
                      >
                        {priorityChartData.map((entry) => (
                          <Cell key={entry.key} fill={entry.color} stroke="none" />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          backgroundColor: isDark ? '#1C1E24' : '#FFFFFF',
                          borderColor: isDark ? '#272930' : '#E5E7EB',
                          borderRadius: '12px',
                          fontSize: '12px',
                        }}
                        formatter={(value) => [`${value ?? 0} chamados`, 'Quantidade']}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {priorityChartData.map((item) => (
                    <div
                      key={item.key}
                      className="flex items-center justify-between rounded-xl border border-border px-2.5 py-1.5 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="truncate text-muted-foreground">{item.name}</span>
                      </div>
                      <span className="font-semibold text-foreground">{item.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Latest 5 Tickets */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle>Últimos Chamados</CardTitle>
            <CardDescription>Os 5 chamados mais recentes registrados</CardDescription>
          </div>
          <Link
            to="/admin/tickets"
            className="text-xs font-semibold text-primary hover:underline"
          >
            Ver todos
          </Link>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, idx) => (
                <Skeleton key={idx} className="h-16 w-full" />
              ))}
            </div>
          ) : recentTickets.length === 0 ? (
            <EmptyState
              icon={Wrench}
              title="Nenhum chamado cadastrado"
              description="Crie o primeiro chamado de serviço para acompanhar o atendimento em tempo real."
              action={
                <Button size="sm" onClick={() => navigate('/admin/tickets/new')}>
                  <Plus className="h-4 w-4" />
                  Abrir Chamado
                </Button>
              }
            />
          ) : (
            <div className="divide-y divide-border">
              {recentTickets.map((ticket) => (
                <Link
                  key={ticket.id}
                  to={`/admin/tickets/${ticket.id}`}
                  className="flex flex-col gap-2 py-3.5 transition-colors hover:bg-muted/30 rounded-xl px-2 -mx-2 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-primary">
                        #{ticket.code}
                      </span>
                      <span className="truncate text-sm font-semibold text-foreground">
                        {ticket.title}
                      </span>
                    </div>
                    <p className="truncate text-xs text-muted-foreground">
                      {ticket.customer?.name || 'Cliente não informado'} •{' '}
                      {formatRelativeTime(ticket.created_at)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <PriorityBadge priority={ticket.priority} />
                    <StatusBadge status={ticket.status} />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
