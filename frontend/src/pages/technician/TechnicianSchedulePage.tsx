import { useQuery } from '@tanstack/react-query';
import { Calendar, Clock, MapPin, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState } from '@/components/shared/EmptyState';
import { PageHeader } from '@/components/shared/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { CardSkeleton } from '@/components/ui/loading';
import { useAuth } from '@/hooks/useAuth';
import api from '@/lib/axios';
import { SCHEDULE_STATUS_CONFIG } from '@/lib/constants';
import { cn, formatDateTime } from '@/lib/utils';
import type { ApiResponse, Schedule } from '@/types';

export function TechnicianSchedulePage() {
  const { user } = useAuth();

  const { data: schedules = [], isLoading, isError, refetch } = useQuery<Schedule[]>({
    queryKey: ['schedules', 'technician', user?.id],
    enabled: Boolean(user?.id),
    queryFn: async () => {
      const response = await api.get<ApiResponse<Schedule[]> | Schedule[]>('/schedules', {
        params: { technician_id: user?.id },
      });
      return Array.isArray(response.data) ? response.data : response.data.data ?? [];
    },
  });

  return (
    <div className="space-y-4 page-enter">
      <PageHeader
        title="Minha Agenda"
        subtitle="Compromissos e visitas programadas para você"
      />

      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, idx) => (
            <CardSkeleton key={idx} rows={3} />
          ))}
        </div>
      ) : isError ? (
        <Card className="p-6 text-center space-y-3">
          <p className="text-sm text-red-600 dark:text-red-400">
            Erro ao carregar sua agenda.
          </p>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            <RefreshCw className="h-4 w-4" />
            Tentar novamente
          </Button>
        </Card>
      ) : schedules.length === 0 ? (
        <EmptyState
          icon={Calendar}
          title="Nenhum agendamento futuro"
          description="Quando um chamado for agendado para você, ele aparecerá nesta agenda."
        />
      ) : (
        <div className="space-y-3">
          {schedules.map((item) => {
            const cfg = SCHEDULE_STATUS_CONFIG[item.status];
            return (
              <Card key={item.id} className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-semibold text-foreground">{item.title}</h3>
                  <Badge variant="outline" className={cn(cfg?.badgeClass)}>
                    {cfg?.label || item.status}
                  </Badge>
                </div>

                <div className="space-y-1 text-xs text-muted-foreground">
                  <p className="flex items-center gap-1.5 text-foreground">
                    <Clock className="h-3.5 w-3.5 text-primary" />
                    {formatDateTime(item.start_time)}
                  </p>
                  {item.location && (
                    <p className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5" />
                      {item.location}
                    </p>
                  )}
                </div>

                {item.ticket_id && (
                  <div className="pt-1">
                    <Link
                      to={`/technician/tickets/${item.ticket_id}`}
                      className="text-xs font-semibold text-primary hover:underline"
                    >
                      Abrir chamado vinculado &rarr;
                    </Link>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
