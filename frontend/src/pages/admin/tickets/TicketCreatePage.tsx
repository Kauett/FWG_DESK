import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { Save } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { PageHeader } from '@/components/shared/PageHeader';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/hooks/useAuth';
import { useCustomers } from '@/hooks/useCustomers';
import { useCreateTicket } from '@/hooks/useTickets';
import api from '@/lib/axios';
import { TICKET_CATEGORY_CONFIG, TICKET_PRIORITY_CONFIG } from '@/lib/constants';
import { getApiErrorMessage } from '@/lib/utils';
import {
  TicketCategory,
  TicketPriority,
  UserRole,
  type ApiResponse,
  type Team,
  type User,
} from '@/types';

const createTicketSchema = z.object({
  customer_id: z.string().min(1, 'Selecione um cliente.'),
  title: z.string().min(4, 'O título deve ter pelo menos 4 caracteres.'),
  category: z.nativeEnum(TicketCategory),
  priority: z.nativeEnum(TicketPriority),
  assigned_to_id: z.string().optional(),
  team_id: z.string().optional(),
  service_address: z.string().optional(),
  scheduled_at: z.string().optional(),
  description: z.string().min(10, 'Descreva o problema com pelo menos 10 caracteres.'),
  notes: z.string().optional(),
});

type CreateTicketFormValues = z.infer<typeof createTicketSchema>;

export function TicketCreatePage() {
  const { user } = useAuth();
  const isTechnician = user?.role === UserRole.TECHNICIAN;
  const ticketsBasePath = isTechnician ? '/technician/tickets' : '/admin/tickets';

  const navigate = useNavigate();
  const createTicket = useCreateTicket();
  const { data: customersRes } = useCustomers({ per_page: 100 });

  const { data: technicians = [] } = useQuery<User[]>({
    queryKey: ['users', 'technicians'],
    queryFn: async () => {
      const response = await api.get<ApiResponse<User[]> | User[]>('/users', {
        params: { role: UserRole.TECHNICIAN },
      });
      return Array.isArray(response.data) ? response.data : response.data.data ?? [];
    },
  });

  const { data: teams = [] } = useQuery<Team[]>({
    queryKey: ['teams', 'select'],
    queryFn: async () => {
      const response = await api.get<ApiResponse<Team[]> | Team[]>('/teams');
      return Array.isArray(response.data) ? response.data : response.data.data ?? [];
    },
  });

  const customers = React.useMemo(() => customersRes?.data ?? [], [customersRes]);
  const [submitError, setSubmitError] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<CreateTicketFormValues>({
    resolver: zodResolver(createTicketSchema),
    defaultValues: {
      customer_id: '',
      title: '',
      category: TicketCategory.MAINTENANCE,
      priority: TicketPriority.MEDIUM,
      assigned_to_id: isTechnician && user?.id ? user.id : '',
      team_id: '',
      service_address: '',
      scheduled_at: '',
      description: '',
      notes: '',
    },
  });

  const selectedCustomerId = watch('customer_id');
  const currentAddress = watch('service_address');

  React.useEffect(() => {
    if (!selectedCustomerId || currentAddress) return;
    const foundCustomer = customers.find((c) => c.id === selectedCustomerId);
    if (foundCustomer?.address) {
      const fullAddress = [
        foundCustomer.address,
        foundCustomer.neighborhood,
        foundCustomer.city,
        foundCustomer.state,
      ]
        .filter(Boolean)
        .join(', ');
      setValue('service_address', fullAddress);
    }
  }, [selectedCustomerId, customers, currentAddress, setValue]);

  const onSubmit = async (values: CreateTicketFormValues) => {
    setSubmitError(null);
    try {
      const created = await createTicket.mutateAsync({
        customer_id: values.customer_id,
        title: values.title,
        category: values.category,
        priority: values.priority,
        description: values.description,
        assigned_to_id: values.assigned_to_id || null,
        team_id: values.team_id || null,
        service_address: values.service_address || undefined,
        scheduled_at: values.scheduled_at
          ? new Date(values.scheduled_at).toISOString()
          : null,
        notes: values.notes || undefined,
      });

      navigate(created?.id ? `${ticketsBasePath}/${created.id}` : ticketsBasePath, {
        replace: true,
      });
    } catch (error) {
      setSubmitError(
        getApiErrorMessage(error, 'Não foi possível criar o chamado. Tente novamente.'),
      );
    }
  };

  return (
    <div className="space-y-5 page-enter">
      <PageHeader
        title="Novo Chamado"
        subtitle="Preencha os dados para abrir uma nova ordem de serviço"
        backTo={ticketsBasePath}
        backLabel="Voltar para Chamados"
      />

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
        {submitError && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-800/70 dark:bg-red-950/60 dark:text-red-300"
          >
            {submitError}
          </div>
        )}

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Informações do Chamado</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Select
                  label="Cliente"
                  required
                  placeholder="Selecione o cliente"
                  error={errors.customer_id?.message}
                  options={customers.map((c) => ({
                    value: c.id,
                    label: c.name,
                  }))}
                  {...register('customer_id')}
                />
                {customers.length === 0 && (
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    Nenhum cliente encontrado.{' '}
                    <Link to="/admin/customers/new" className="text-primary hover:underline">
                      Cadastrar novo cliente
                    </Link>
                  </p>
                )}
              </div>

              <Input
                label="Título do Chamado"
                required
                placeholder="Ex: Manutenção preventiva no sistema de refrigeração"
                error={errors.title?.message}
                {...register('title')}
              />

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Select
                  label="Categoria"
                  required
                  error={errors.category?.message}
                  options={Object.entries(TICKET_CATEGORY_CONFIG).map(([value, cfg]) => ({
                    value,
                    label: cfg.label,
                  }))}
                  {...register('category')}
                />

                <Select
                  label="Prioridade"
                  required
                  error={errors.priority?.message}
                  options={Object.entries(TICKET_PRIORITY_CONFIG).map(([value, cfg]) => ({
                    value,
                    label: cfg.label,
                  }))}
                  {...register('priority')}
                />
              </div>

              <Textarea
                label="Descrição do Problema"
                required
                rows={5}
                placeholder="Descreva os sintomas, equipamento envolvido, modelo e detalhes relevantes..."
                error={errors.description?.message}
                {...register('description')}
              />

              <Textarea
                label="Observações Internas"
                rows={3}
                placeholder="Instruções de acesso, contato no local ou observações para o técnico..."
                error={errors.notes?.message}
                {...register('notes')}
              />
            </CardContent>
          </Card>

          <div className="space-y-5">
            <Card>
              <CardHeader>
                <CardTitle>Atribuição e Local</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <Select
                  label="Técnico Responsável"
                  placeholder="Selecionar depois"
                  error={errors.assigned_to_id?.message}
                  options={technicians.map((tech) => ({
                    value: tech.id,
                    label: tech.name,
                  }))}
                  {...register('assigned_to_id')}
                />

                <Select
                  label="Equipe"
                  placeholder="Nenhuma equipe"
                  error={errors.team_id?.message}
                  options={teams.map((team) => ({
                    value: team.id,
                    label: team.name,
                  }))}
                  {...register('team_id')}
                />

                <Input
                  label="Data e Hora Agendada"
                  type="datetime-local"
                  error={errors.scheduled_at?.message}
                  {...register('scheduled_at')}
                />

                <Input
                  label="Endereço de Atendimento"
                  placeholder="Rua, número, bairro, cidade"
                  error={errors.service_address?.message}
                  {...register('service_address')}
                />
              </CardContent>
            </Card>

            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={() => navigate(ticketsBasePath)}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                className="flex-1"
                isLoading={isSubmitting || createTicket.isPending}
              >
                <Save className="h-4 w-4" />
                Criar Chamado
              </Button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
