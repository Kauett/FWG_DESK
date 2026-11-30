import * as React from 'react';
import { Mail, MapPin, Phone, Plus, RefreshCw, Trash2, Users } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { DataTable, type DataTableColumn } from '@/components/shared/DataTable';
import { PageHeader } from '@/components/shared/PageHeader';
import { SearchInput } from '@/components/shared/SearchInput';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { useCustomers, useDeleteCustomer } from '@/hooks/useCustomers';
import { formatDocument, formatPhone } from '@/lib/utils';
import type { Customer } from '@/types';

export function CustomerListPage() {
  const navigate = useNavigate();

  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<'all' | 'active' | 'inactive'>('all');
  const [page, setPage] = React.useState(1);
  const [customerToDelete, setCustomerToDelete] = React.useState<Customer | null>(null);

  const isActiveParam =
    statusFilter === 'all' ? '' : statusFilter === 'active';

  const { data, isLoading, isError, refetch } = useCustomers({
    search,
    is_active: isActiveParam,
    page,
    per_page: 15,
  });

  const deleteCustomer = useDeleteCustomer();
  const customers = data?.data ?? [];

  const handleConfirmDelete = async () => {
    if (!customerToDelete) return;
    try {
      await deleteCustomer.mutateAsync(customerToDelete.id);
    } finally {
      setCustomerToDelete(null);
    }
  };

  const columns: DataTableColumn<Customer>[] = [
    {
      key: 'name',
      header: 'Cliente',
      cell: (customer) => (
        <div>
          <p className="font-semibold text-foreground">{customer.name}</p>
          {customer.document && (
            <p className="text-xs text-muted-foreground">
              {formatDocument(customer.document)}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'contact',
      header: 'Contato',
      cell: (customer) => (
        <div className="space-y-0.5 text-xs">
          <p className="font-medium text-foreground">{formatPhone(customer.phone)}</p>
          {customer.email && (
            <p className="text-muted-foreground">{customer.email}</p>
          )}
        </div>
      ),
    },
    {
      key: 'location',
      header: 'Cidade / UF',
      cell: (customer) => (
        <span className="text-sm text-muted-foreground">
          {customer.city
            ? `${customer.city}${customer.state ? `/${customer.state}` : ''}`
            : '—'}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (customer) => (
        <Badge variant={customer.is_active ? 'success' : 'secondary'}>
          {customer.is_active ? 'Ativo' : 'Inativo'}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Ações',
      headerClassName: 'text-right',
      className: 'text-right',
      cell: (customer) => (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={`Excluir ${customer.name}`}
          onClick={(e) => {
            e.stopPropagation();
            setCustomerToDelete(customer);
          }}
          className="text-muted-foreground hover:text-red-600"
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-5 page-enter">
      <PageHeader
        title="Clientes"
        subtitle="Gerencie sua base de clientes e locais de atendimento"
        actions={
          <Button onClick={() => navigate('/admin/customers/new')}>
            <Plus className="h-4 w-4" />
            Novo Cliente
          </Button>
        }
      />

      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <SearchInput
            value={search}
            onChange={(val) => {
              setSearch(val);
              setPage(1);
            }}
            placeholder="Buscar por nome, CPF/CNPJ, telefone ou cidade..."
            className="sm:col-span-2"
          />

          <Select
            aria-label="Filtrar por status do cliente"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as 'all' | 'active' | 'inactive');
              setPage(1);
            }}
            options={[
              { value: 'all', label: 'Todos os status' },
              { value: 'active', label: 'Somente ativos' },
              { value: 'inactive', label: 'Somente inativos' },
            ]}
          />
        </div>
      </Card>

      {isError ? (
        <Card className="p-6 text-center space-y-3">
          <p className="text-sm text-red-600 dark:text-red-400">
            Erro ao carregar a lista de clientes.
          </p>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            <RefreshCw className="h-4 w-4" />
            Recarregar
          </Button>
        </Card>
      ) : (
        <DataTable
          data={customers}
          columns={columns}
          keyExtractor={(item) => item.id}
          isLoading={isLoading}
          pagination={data?.pagination}
          onPageChange={setPage}
          emptyIcon={Users}
          emptyTitle="Nenhum cliente cadastrado"
          emptyDescription="Cadastre seu primeiro cliente para vincular a chamados e agendamentos."
          emptyAction={
            <Button onClick={() => navigate('/admin/customers/new')}>
              <Plus className="h-4 w-4" />
              Novo Cliente
            </Button>
          }
          renderMobileCard={(customer) => (
            <Card className="p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="truncate font-semibold text-foreground">
                    {customer.name}
                  </h3>
                  {customer.document && (
                    <p className="text-xs text-muted-foreground">
                      {formatDocument(customer.document)}
                    </p>
                  )}
                </div>
                <Badge variant={customer.is_active ? 'success' : 'secondary'}>
                  {customer.is_active ? 'Ativo' : 'Inativo'}
                </Badge>
              </div>

              <div className="mt-3 space-y-1.5 text-xs text-muted-foreground">
                <p className="flex items-center gap-2 text-foreground">
                  <Phone className="h-3.5 w-3.5 text-primary" />
                  {formatPhone(customer.phone)}
                </p>
                {customer.email && (
                  <p className="flex items-center gap-2 truncate">
                    <Mail className="h-3.5 w-3.5" />
                    {customer.email}
                  </p>
                )}
                {customer.city && (
                  <p className="flex items-center gap-2">
                    <MapPin className="h-3.5 w-3.5" />
                    {customer.city}
                    {customer.state ? `/${customer.state}` : ''}
                  </p>
                )}
              </div>

              <div className="mt-3 flex justify-end border-t border-border pt-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-red-600 hover:bg-red-50 dark:text-red-400"
                  onClick={() => setCustomerToDelete(customer)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Excluir
                </Button>
              </div>
            </Card>
          )}
        />
      )}

      <ConfirmDialog
        open={Boolean(customerToDelete)}
        onOpenChange={(open) => {
          if (!open) setCustomerToDelete(null);
        }}
        title="Excluir cliente"
        description={`Deseja realmente remover "${customerToDelete?.name}"? Esta ação não pode ser desfeita.`}
        confirmLabel="Excluir"
        isLoading={deleteCustomer.isPending}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
