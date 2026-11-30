import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  CheckCircle2,
  ExternalLink,
  MapPin,
  PackagePlus,
  PauseCircle,
  Phone,
  Play,
  Save,
  Trash2,
  Wrench,
} from 'lucide-react';
import { useFieldArray, useForm } from 'react-hook-form';
import { useNavigate, useParams } from 'react-router-dom';
import { z } from 'zod';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { PageHeader } from '@/components/shared/PageHeader';
import { PriorityBadge } from '@/components/shared/PriorityBadge';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PageLoading } from '@/components/ui/loading';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import {
  useTicket,
  useUpdateTicket,
  useUpdateTicketStatus,
} from '@/hooks/useTickets';
import { formatPhone, getApiErrorMessage } from '@/lib/utils';
import { TicketStatus } from '@/types';

const materialSchema = z.object({
  name: z.string().min(1, 'Informe o nome do material.'),
  quantity: z.coerce.number().min(0.01, 'Quantidade inválida.'),
  unit: z.string().min(1, 'Unidade obrigatória.'),
});

const executionSchema = z.object({
  diagnosis: z.string().min(5, 'Informe o diagnóstico encontrado (mín. 5 caracteres).'),
  solution: z.string().min(5, 'Informe a solução aplicada (mín. 5 caracteres).'),
  materials_used: z.array(materialSchema),
});

type ExecutionFormValues = z.infer<typeof executionSchema>;

export function TicketExecutionPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const { data: ticket, isLoading, isError, refetch } = useTicket(id);
  const updateTicket = useUpdateTicket();
  const updateStatus = useUpdateTicketStatus();

  const [feedback, setFeedback] = React.useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [finishDialogOpen, setFinishDialogOpen] = React.useState(false);
  const [pendingValues, setPendingValues] = React.useState<ExecutionFormValues | null>(null);

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ExecutionFormValues>({
    resolver: zodResolver(executionSchema),
    defaultValues: {
      diagnosis: '',
      solution: '',
      materials_used: [],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: 'materials_used',
  });

  React.useEffect(() => {
    if (ticket) {
      reset({
        diagnosis: ticket.diagnosis || '',
        solution: ticket.solution || '',
        materials_used:
          ticket.materials_used?.map((m) => ({
            name: m.name,
            quantity: m.quantity,
            unit: m.unit,
          })) ?? [],
      });
    }
  }, [ticket, reset]);

  if (isLoading) {
    return <PageLoading message="Carregando atendimento..." />;
  }

  if (isError || !ticket) {
    return (
      <Card className="p-8 text-center space-y-4">
        <p className="text-sm text-muted-foreground">
          Não foi possível carregar este chamado.
        </p>
        <div className="flex justify-center gap-2">
          <Button variant="outline" onClick={() => navigate('/technician/tickets')}>
            Voltar
          </Button>
          <Button onClick={() => void refetch()}>Tentar novamente</Button>
        </div>
      </Card>
    );
  }

  const handleStatusChange = async (nextStatus: TicketStatus, notes: string) => {
    setFeedback(null);
    try {
      await updateStatus.mutateAsync({
        id: ticket.id,
        status: nextStatus,
        notes,
      });
      setFeedback({
        type: 'success',
        message: 'Status do atendimento atualizado com sucesso.',
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        message: getApiErrorMessage(error, 'Erro ao atualizar status.'),
      });
    }
  };

  const handleSaveProgress = async (values: ExecutionFormValues) => {
    setFeedback(null);
    try {
      await updateTicket.mutateAsync({
        id: ticket.id,
        data: {
          diagnosis: values.diagnosis,
          solution: values.solution,
          materials_used: values.materials_used,
        },
      });
      setFeedback({
        type: 'success',
        message: 'Diagnóstico e materiais salvos.',
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        message: getApiErrorMessage(error, 'Não foi possível salvar os dados.'),
      });
    }
  };

  const handleRequestComplete = (values: ExecutionFormValues) => {
    setPendingValues(values);
    setFinishDialogOpen(true);
  };

  const handleConfirmComplete = async () => {
    if (!pendingValues) return;
    setFeedback(null);
    try {
      await updateTicket.mutateAsync({
        id: ticket.id,
        data: {
          diagnosis: pendingValues.diagnosis,
          solution: pendingValues.solution,
          materials_used: pendingValues.materials_used,
          status: TicketStatus.COMPLETED,
        },
      });
      setFinishDialogOpen(false);
      navigate('/technician/tickets', { replace: true });
    } catch (error) {
      setFinishDialogOpen(false);
      setFeedback({
        type: 'error',
        message: getApiErrorMessage(error, 'Erro ao finalizar atendimento.'),
      });
    }
  };

  const isCompleted = ticket.status === TicketStatus.COMPLETED;
  const canStart =
    ticket.status === TicketStatus.OPEN ||
    ticket.status === TicketStatus.ASSIGNED ||
    ticket.status === TicketStatus.PAUSED ||
    ticket.status === TicketStatus.WAITING_PARTS;

  return (
    <div className="space-y-4 page-enter">
      <PageHeader
        title={`#${ticket.code} — ${ticket.title}`}
        subtitle={ticket.customer?.name || 'Cliente'}
        backTo="/technician/tickets"
        backLabel="Voltar aos chamados"
        actions={
          <div className="flex items-center gap-2">
            <PriorityBadge priority={ticket.priority} />
            <StatusBadge status={ticket.status} />
          </div>
        }
      />

      {feedback && (
        <div
          role="status"
          className={
            feedback.type === 'success'
              ? 'rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300'
              : 'rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-800/70 dark:bg-red-950/60 dark:text-red-300'
          }
        >
          {feedback.message}
        </div>
      )}

      {/* Quick Action Bar */}
      {!isCompleted && (
        <Card className="p-4">
          <div className="flex flex-wrap items-center gap-2">
            {canStart && (
              <Button
                type="button"
                className="flex-1 sm:flex-none"
                isLoading={updateStatus.isPending}
                onClick={() =>
                  void handleStatusChange(
                    TicketStatus.IN_PROGRESS,
                    'Atendimento em execução pelo técnico.',
                  )
                }
              >
                <Play className="h-4 w-4" />
                Iniciar Atendimento
              </Button>
            )}

            {ticket.status === TicketStatus.IN_PROGRESS && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1 sm:flex-none"
                  isLoading={updateStatus.isPending}
                  onClick={() =>
                    void handleStatusChange(
                      TicketStatus.WAITING_PARTS,
                      'Aguardando peças para conclusão.',
                    )
                  }
                >
                  <Wrench className="h-4 w-4" />
                  Aguardar Peças
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  className="flex-1 sm:flex-none"
                  isLoading={updateStatus.isPending}
                  onClick={() =>
                    void handleStatusChange(
                      TicketStatus.PAUSED,
                      'Atendimento pausado temporariamente.',
                    )
                  }
                >
                  <PauseCircle className="h-4 w-4" />
                  Pausar
                </Button>
              </>
            )}
          </div>
        </Card>
      )}

      {/* Customer & Problem Summary */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle>Dados do Atendimento</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <p className="whitespace-pre-line text-foreground">{ticket.description}</p>

          <div className="flex flex-wrap gap-2 pt-1">
            {ticket.customer?.phone && (
              <a
                href={`tel:${ticket.customer.phone}`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-xs font-medium text-foreground hover:bg-accent"
              >
                <Phone className="h-3.5 w-3.5 text-primary" />
                {formatPhone(ticket.customer.phone)}
              </a>
            )}

            {ticket.service_address && (
              <a
                href={`https://maps.google.com/?q=${encodeURIComponent(ticket.service_address)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-xs font-medium text-foreground hover:bg-accent"
              >
                <MapPin className="h-3.5 w-3.5 text-primary" />
                <span className="max-w-[220px] truncate">{ticket.service_address}</span>
                <ExternalLink className="h-3 w-3 text-muted-foreground" />
              </a>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Execution Form */}
      <form className="space-y-4" noValidate>
        <Card>
          <CardHeader>
            <CardTitle>Diagnóstico e Solução</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Textarea
              label="Diagnóstico Técnico"
              required
              disabled={isCompleted}
              rows={4}
              placeholder="Descreva o defeito identificado após inspeção..."
              error={errors.diagnosis?.message}
              {...register('diagnosis')}
            />

            <Textarea
              label="Solução Aplicada"
              required
              disabled={isCompleted}
              rows={4}
              placeholder="Descreva os procedimentos realizados para resolver o problema..."
              error={errors.solution?.message}
              {...register('solution')}
            />
          </CardContent>
        </Card>

        {/* Materials Used */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle>Materiais Utilizados</CardTitle>
            {!isCompleted && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => append({ name: '', quantity: 1, unit: 'un' })}
              >
                <PackagePlus className="h-4 w-4" />
                Adicionar
              </Button>
            )}
          </CardHeader>
          <CardContent className="space-y-3">
            {fields.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                Nenhum material adicionado até o momento.
              </p>
            ) : (
              fields.map((field, index) => (
                <div
                  key={field.id}
                  className="grid grid-cols-1 gap-2 rounded-xl border border-border bg-muted/20 p-3 sm:grid-cols-12 sm:items-start"
                >
                  <Input
                    label="Material / Peça"
                    disabled={isCompleted}
                    placeholder="Ex: Cabo coaxial RG6"
                    containerClassName="sm:col-span-6"
                    error={errors.materials_used?.[index]?.name?.message}
                    {...register(`materials_used.${index}.name`)}
                  />
                  <Input
                    label="Qtd"
                    type="number"
                    step="0.1"
                    disabled={isCompleted}
                    containerClassName="sm:col-span-2"
                    error={errors.materials_used?.[index]?.quantity?.message}
                    {...register(`materials_used.${index}.quantity`)}
                  />
                  <Select
                    label="Unid."
                    disabled={isCompleted}
                    containerClassName="sm:col-span-3"
                    options={[
                      { value: 'un', label: 'un' },
                      { value: 'm', label: 'm' },
                      { value: 'kg', label: 'kg' },
                      { value: 'L', label: 'L' },
                      { value: 'cx', label: 'cx' },
                    ]}
                    {...register(`materials_used.${index}.unit`)}
                  />
                  {!isCompleted && (
                    <div className="flex justify-end sm:col-span-1 sm:pt-7">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label="Remover material"
                        onClick={() => remove(index)}
                        className="text-muted-foreground hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  )}
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {!isCompleted && (
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button
              type="button"
              variant="outline"
              className="flex-1 h-11"
              isLoading={updateTicket.isPending}
              onClick={handleSubmit(handleSaveProgress)}
            >
              <Save className="h-4 w-4" />
              Salvar Progresso
            </Button>
            <Button
              type="button"
              className="flex-1 h-11"
              isLoading={updateTicket.isPending}
              onClick={handleSubmit(handleRequestComplete)}
            >
              <CheckCircle2 className="h-4 w-4" />
              Concluir Atendimento
            </Button>
          </div>
        )}
      </form>

      <ConfirmDialog
        open={finishDialogOpen}
        onOpenChange={setFinishDialogOpen}
        variant="default"
        title="Concluir atendimento"
        description={`Confirmar a conclusão do chamado #${ticket.code}? O relatório técnico e os materiais serão registrados.`}
        confirmLabel="Confirmar Conclusão"
        isLoading={updateTicket.isPending}
        onConfirm={handleConfirmComplete}
      />
    </div>
  );
}
