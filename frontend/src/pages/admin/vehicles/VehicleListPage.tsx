import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Gauge, Plus, RefreshCw, Truck } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { DataTable, type DataTableColumn } from '@/components/shared/DataTable';
import { PageHeader } from '@/components/shared/PageHeader';
import { SearchInput } from '@/components/shared/SearchInput';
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
import api from '@/lib/axios';
import { VEHICLE_STATUS_CONFIG } from '@/lib/constants';
import { cn, getApiErrorMessage } from '@/lib/utils';
import { VehicleStatus, type ApiResponse, type Vehicle } from '@/types';

const createVehicleSchema = z.object({
  plate: z.string().min(7, 'Informe uma placa válida.'),
  brand: z.string().min(2, 'Informe a marca.'),
  model: z.string().min(2, 'Informe o modelo.'),
  year: z.coerce
    .number()
    .min(1990, 'Ano inválido.')
    .max(new Date().getFullYear() + 1, 'Ano inválido.'),
  color: z.string().optional(),
  mileage: z.coerce.number().min(0).optional(),
  status: z.nativeEnum(VehicleStatus),
});

type CreateVehicleValues = z.infer<typeof createVehicleSchema>;

export function VehicleListPage() {
  const queryClient = useQueryClient();

  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<VehicleStatus | ''>('');
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);

  const { data: vehicles = [], isLoading, isError, refetch } = useQuery<Vehicle[]>({
    queryKey: ['vehicles', { search, statusFilter }],
    queryFn: async () => {
      const response = await api.get<ApiResponse<Vehicle[]> | Vehicle[]>('/vehicles', {
        params: {
          ...(search ? { search } : {}),
          ...(statusFilter ? { status: statusFilter } : {}),
        },
      });
      return Array.isArray(response.data) ? response.data : response.data.data ?? [];
    },
  });

  const createVehicle = useMutation({
    mutationFn: async (values: CreateVehicleValues) => {
      const response = await api.post<ApiResponse<Vehicle> | Vehicle>('/vehicles', {
        ...values,
        plate: values.plate.toUpperCase(),
      });
      return response.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['vehicles'] });
      setDialogOpen(false);
    },
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CreateVehicleValues>({
    resolver: zodResolver(createVehicleSchema),
    defaultValues: {
      plate: '',
      brand: '',
      model: '',
      year: new Date().getFullYear(),
      color: '',
      mileage: 0,
      status: VehicleStatus.AVAILABLE,
    },
  });

  const filteredVehicles = React.useMemo(() => {
    return vehicles.filter((vehicle) => {
      const matchesStatus = !statusFilter || vehicle.status === statusFilter;
      const term = search.trim().toLowerCase();
      const matchesSearch =
        !term ||
        vehicle.plate.toLowerCase().includes(term) ||
        vehicle.brand.toLowerCase().includes(term) ||
        vehicle.model.toLowerCase().includes(term);
      return matchesStatus && matchesSearch;
    });
  }, [vehicles, search, statusFilter]);

  const onSubmit = async (values: CreateVehicleValues) => {
    setFormError(null);
    try {
      await createVehicle.mutateAsync(values);
      reset();
    } catch (error) {
      setFormError(getApiErrorMessage(error, 'Erro ao cadastrar veículo.'));
    }
  };

  const columns: DataTableColumn<Vehicle>[] = [
    {
      key: 'plate',
      header: 'Placa',
      cell: (vehicle) => (
        <span className="inline-flex rounded-lg border border-border bg-muted/60 px-2.5 py-1 font-mono text-xs font-bold tracking-wider text-foreground">
          {vehicle.plate}
        </span>
      ),
    },
    {
      key: 'model',
      header: 'Veículo',
      cell: (vehicle) => (
        <div>
          <p className="font-semibold text-foreground">
            {vehicle.brand} {vehicle.model}
          </p>
          <p className="text-xs text-muted-foreground">
            Ano {vehicle.year}
            {vehicle.color ? ` • ${vehicle.color}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'assigned',
      header: 'Equipe / Motorista',
      cell: (vehicle) => (
        <span className="text-sm text-muted-foreground">
          {vehicle.assigned_team?.name || vehicle.assigned_driver?.name || 'Não vinculado'}
        </span>
      ),
    },
    {
      key: 'mileage',
      header: 'Quilometragem',
      cell: (vehicle) => (
        <span className="text-sm text-foreground">
          {typeof vehicle.mileage === 'number'
            ? `${vehicle.mileage.toLocaleString('pt-BR')} km`
            : '—'}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (vehicle) => {
        const cfg = VEHICLE_STATUS_CONFIG[vehicle.status];
        return (
          <Badge variant="outline" className={cn(cfg?.badgeClass)}>
            <span className={cn('h-1.5 w-1.5 rounded-full', cfg?.dotClass)} />
            {cfg?.label || vehicle.status}
          </Badge>
        );
      },
    },
  ];

  return (
    <div className="space-y-5 page-enter">
      <PageHeader
        title="Veículos"
        subtitle="Controle da frota de atendimento e disponibilidade"
        actions={
          <Button
            onClick={() => {
              setFormError(null);
              reset();
              setDialogOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Novo Veículo
          </Button>
        }
      />

      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Buscar por placa, marca ou modelo..."
            className="sm:col-span-2"
          />
          <Select
            aria-label="Filtrar por status do veículo"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as VehicleStatus | '')}
            placeholder="Todos os status"
            options={Object.entries(VEHICLE_STATUS_CONFIG).map(([value, cfg]) => ({
              value,
              label: cfg.label,
            }))}
          />
        </div>
      </Card>

      {isError ? (
        <Card className="p-6 text-center space-y-3">
          <p className="text-sm text-red-600 dark:text-red-400">
            Erro ao carregar a frota de veículos.
          </p>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            <RefreshCw className="h-4 w-4" />
            Recarregar
          </Button>
        </Card>
      ) : (
        <DataTable
          data={filteredVehicles}
          columns={columns}
          keyExtractor={(item) => item.id}
          isLoading={isLoading}
          emptyIcon={Truck}
          emptyTitle="Nenhum veículo cadastrado"
          emptyDescription="Adicione os veículos da sua frota para controlar deslocamentos e manutenções."
          emptyAction={
            <Button onClick={() => setDialogOpen(true)}>
              <Plus className="h-4 w-4" />
              Cadastrar Veículo
            </Button>
          }
          renderMobileCard={(vehicle) => {
            const cfg = VEHICLE_STATUS_CONFIG[vehicle.status];
            return (
              <Card className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <span className="inline-flex rounded-lg border border-border bg-muted/60 px-2.5 py-1 font-mono text-xs font-bold tracking-wider">
                    {vehicle.plate}
                  </span>
                  <Badge variant="outline" className={cn(cfg?.badgeClass)}>
                    <span className={cn('h-1.5 w-1.5 rounded-full', cfg?.dotClass)} />
                    {cfg?.label || vehicle.status}
                  </Badge>
                </div>

                <h3 className="mt-2.5 font-semibold text-foreground">
                  {vehicle.brand} {vehicle.model} ({vehicle.year})
                </h3>

                <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
                  <span>
                    {vehicle.assigned_team?.name ||
                      vehicle.assigned_driver?.name ||
                      'Sem equipe vinculada'}
                  </span>
                  {typeof vehicle.mileage === 'number' && (
                    <span className="flex items-center gap-1">
                      <Gauge className="h-3.5 w-3.5" />
                      {vehicle.mileage.toLocaleString('pt-BR')} km
                    </span>
                  )}
                </div>
              </Card>
            );
          }}
        />
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cadastrar Veículo</DialogTitle>
            <DialogDescription>
              Informe os dados do veículo para adicioná-lo à frota.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit(onSubmit)} className="mt-4 space-y-4">
            {formError && (
              <p className="rounded-xl bg-red-50 px-3 py-2 text-xs text-red-600 dark:bg-red-950/60 dark:text-red-300">
                {formError}
              </p>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                label="Placa"
                required
                placeholder="ABC1D23"
                className="uppercase"
                error={errors.plate?.message}
                {...register('plate')}
              />
              <Select
                label="Status"
                required
                options={Object.entries(VEHICLE_STATUS_CONFIG).map(([value, cfg]) => ({
                  value,
                  label: cfg.label,
                }))}
                {...register('status')}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                label="Marca"
                required
                placeholder="Ex: Fiat"
                error={errors.brand?.message}
                {...register('brand')}
              />
              <Input
                label="Modelo"
                required
                placeholder="Ex: Fiorino Endurance"
                error={errors.model?.message}
                {...register('model')}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Input
                label="Ano"
                type="number"
                required
                error={errors.year?.message}
                {...register('year')}
              />
              <Input
                label="Cor"
                placeholder="Branca"
                {...register('color')}
              />
              <Input
                label="KM Atual"
                type="number"
                error={errors.mileage?.message}
                {...register('mileage')}
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" isLoading={createVehicle.isPending}>
                Salvar Veículo
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
