import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Calendar, Clock, MapPin, Plus, RefreshCw, User as UserIcon } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import { EmptyState } from '@/components/shared/EmptyState';
import { PageHeader } from '@/components/shared/PageHeader';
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
import { CardSkeleton } from '@/components/ui/loading';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useTickets } from '@/hooks/useTickets';
import api from '@/lib/axios';
import { SCHEDULE_STATUS_CONFIG } from '@/lib/constants';
import { cn, formatDateTime, getApiErrorMessage } from '@/lib/utils';
import { UserRole, type ApiResponse, type Schedule, type User, type Vehicle } from '@/types';

const createScheduleSchema = z.object({
  ticket: z.string().min(1, 'Selecione um chamado.'),
  technician: z.string().min(1, 'Selecione um técnico.'),
  vehicle: z.string().optional(),
  start_datetime: z.string().min(1, 'Informe a data e hora de início.'),
  end_datetime: z.string().min(1, 'Informe a data e hora de término.'),
  notes: z.string().optional(),
});

type CreateScheduleValues = z.infer<typeof createScheduleSchema>;

function extractList<T>(raw: ApiResponse<T[]> | T[] | { results?: T[]; data?: T[] }): T[] {
  if (Array.isArray(raw)) return raw;
  if ('data' in raw && Array.isArray(raw.data)) return raw.data;
  if ('results' in raw && Array.isArray(raw.results)) return raw.results;
  return [];
}

export function ScheduleListPage() {
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);

  const { data: schedules = [], isLoading, isError, refetch } = useQuery<Schedule[]>({
    queryKey: ['schedules'],
    queryFn: async () => {
      const response = await api.get<ApiResponse<Schedule[]> | Schedule[]>('/schedules');
      return extractList<Schedule>(response.data);
    },
  });

  const { data: ticketsRes } = useTickets({ per_page: 100 });
  const tickets = React.useMemo(() => ticketsRes?.data ?? [], [ticketsRes]);

  const { data: technicians = [] } = useQuery<User[]>({
    queryKey: ['users', 'technicians', 'schedule'],
    queryFn: async () => {
      const response = await api.get('/users', {
        params: { role: UserRole.TECHNICIAN, page_size: 100 },
      });
      return extractList<User>(response.data);
    },
    enabled: dialogOpen,
  });

  const { data: vehicles = [] } = useQuery<Vehicle[]>({
    queryKey: ['vehicles', 'schedule'],
    queryFn: async () => {
      const response = await api.get('/vehicles', { params: { page_size: 100 } });
      return extractList<Vehicle>(response.data);
    },
    enabled: dialogOpen,
  });

  const createSchedule = useMutation({
    mutationFn: async (values: CreateScheduleValues) => {
      const response = await api.post('/schedules', {
        ticket: values.ticket,
        technician: values.technician,
        vehicle: values.vehicle || null,
        start_datetime: new Date(values.start_datetime).toISOString(),
        end_datetime: new Date(values.end_datetime).toISOString(),
        notes: values.notes || '',
      });
      return response.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['schedules'] });
      void queryClient.invalidateQueries({ queryKey: ['tickets'] });
      setDialogOpen(false);
      reset();
    },
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CreateScheduleValues>({
    resolver: zodResolver(createScheduleSchema),
    defaultValues: {
      ticket: '',
      technician: '',
      vehicle: '',
      start_datetime: '',
      end_datetime: '',
      notes: '',
    },
  });

  const onSubmit = async (values: CreateScheduleValues) => {
    setFormError(null);
    try {
      await createSchedule.mutateAsync(values);
    } catch (error) {
      setFormError(getApiErrorMessage(error, 'Não foi possível criar o agendamento.'));
    }
  };

  return (
    <div className="space-y-5 page-enter">
      <PageHeader
        title="Agenda"
        subtitle="Cronograma de visitas técnicas e serviços agendados"
        actions={
          <Button
            onClick={() => {
              setFormError(null);
              setDialogOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Novo Agendamento
          </Button>
        }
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
          description="Abra um chamado com data agendada ou clique em 'Novo Agendamento' para programar uma visita."
          action={
            <Button onClick={() => setDialogOpen(true)}>
              <Plus className="h-4 w-4" />
              Novo Agendamento
            </Button>
          }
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
                      <Link
                        to={`/admin/tickets/${item.ticket.id}`}
                        className="font-mono text-xs font-semibold text-primary hover:underline"
                      >
                        Chamado #{item.ticket.code}
                      </Link>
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
                    <p className="flex items-center gap-2 truncate">
                      <MapPin className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{item.location}</span>
                    </p>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Novo Agendamento</DialogTitle>
            <DialogDescription>
              Programe uma visita técnica vinculada a um chamado existente.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-3.5" noValidate>
            {formError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:border-red-800/70 dark:bg-red-950/60 dark:text-red-300">
                {formError}
              </div>
            )}

            <Select
              label="Chamado"
              required
              placeholder="Selecione um chamado"
              options={tickets.map((t) => ({
                value: t.id,
                label: `#${t.code} — ${t.title}`,
              }))}
              error={errors.ticket?.message}
              {...register('ticket')}
            />

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Select
                label="Técnico"
                required
                placeholder="Selecione o técnico"
                options={technicians.map((tech) => ({
                  value: tech.id,
                  label: tech.name || tech.email,
                }))}
                error={errors.technician?.message}
                {...register('technician')}
              />

              <Select
                label="Veículo (opcional)"
                placeholder="Nenhum veículo"
                options={vehicles.map((v) => ({
                  value: v.id,
                  label: `${v.plate} — ${v.brand} ${v.model}`,
                }))}
                error={errors.vehicle?.message}
                {...register('vehicle')}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                label="Início"
                type="datetime-local"
                required
                error={errors.start_datetime?.message}
                {...register('start_datetime')}
              />
              <Input
                label="Término"
                type="datetime-local"
                required
                error={errors.end_datetime?.message}
                {...register('end_datetime')}
              />
            </div>

            <Textarea
              label="Observações"
              rows={2}
              placeholder="Instruções de acesso, contato no local..."
              error={errors.notes?.message}
              {...register('notes')}
            />

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" isLoading={createSchedule.isPending}>
                Salvar Agendamento
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
