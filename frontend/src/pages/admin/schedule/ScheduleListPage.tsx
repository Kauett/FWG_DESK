import { useQuery } from '@tanstack/react-query';
import { Calendar, Clock, MapPin, RefreshCw, User as UserIcon } from 'lucide-react';
import { EmptyState } from '@/components/shared/EmptyState';
import { PageHeader } from '@/components/shared/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { CardSkeleton } from '@/components/ui/loading';
import api from '@/lib/axios';
import { SCHEDULE_STATUS_CONFIG } from '@/lib/constants';
import { cn, formatDateTime } from '@/lib/utils';
import type { ApiResponse, Schedule } from '@/types';

export function ScheduleListPage() {
  const { data: schedules = [], isLoading, isError, refetch } = useQuery<Schedule[]>({
    queryKey: ['schedules'],
    queryFn: async () => {
      const response = await api.get<ApiResponse<Schedule[]> | Schedule[]>('/schedules');
      return Array.isArray(response.data) ? response.data : response.data.data ?? [];
    },
  });

  return (
    <div className="space-y-5 page-enter">
      <PageHeader
        title="Agenda"
        subtitle="Cronograma de visitas técnicas e serviços agendados"
      />

      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {Array.from({ length: 4 }).map((_, idx) => (
            <CardSkeleton key={idx} rows={3} />
          ))}
        </div>
      ) : isError ? (
        <Card className="p-6 text-center space-y-3">
          <p className="text-sm text-red-600 dark:text-red-400">
            Erro ao carregar a agenda de atendimentos.
          </p>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            <RefreshCw className="h-4 w-4" />
            Recarregar
          </Button>
        </Card>
      ) : schedules.length === 0 ? (
        <EmptyState
          icon={Calendar}
          title="Nenhum agendamento registrado"
          description="Os chamados com data e hora agendadas aparecerão organizados aqui."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {schedules.map((item) => {
            const cfg = SCHEDULE_STATUS_CONFIG[item.status];
            return (
              <Card key={item.id} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="truncate font-semibold text-foreground">
                      {item.title}
                    </h3>
                    {item.ticket?.code && (
                      <span className="font-mono text-xs font-semibold text-primary">
                        Chamado #{item.ticket.code}
                      </span>
                    )}
                  </div>
                  <Badge variant="outline" className={cn(cfg?.badgeClass)}>
                    <span className={cn('h-1.5 w-1.5 rounded-full', cfg?.dotClass)} />
                    {cfg?.label || item.status}
                  </Badge>
                </div>

                {item.description && (
                  <p className="text-sm text-muted-foreground line-clamp-2">
                    {item.description}
                  </p>
                )}

                <div className="space-y-1.5 border-t border-border pt-3 text-xs text-muted-foreground">
                  <p className="flex items-center gap-2 text-foreground">
                    <Clock className="h-3.5 w-3.5 text-primary" />
                    {formatDateTime(item.start_time)}
                  </p>
                  {item.technician?.name && (
                    <p className="flex items-center gap-2">
                      <UserIcon className="h-3.5 w-3.5" />
                      {item.technician.name}
                    </p>
                  )}
                  {item.location && (
                    <p className="flex items-center gap-2">
                      <MapPin className="h-3.5 w-3.5" />
                      {item.location}
                    </p>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
