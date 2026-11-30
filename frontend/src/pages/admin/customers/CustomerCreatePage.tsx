import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Save } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { PageHeader } from '@/components/shared/PageHeader';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useCreateCustomer } from '@/hooks/useCustomers';
import { BRAZIL_STATES } from '@/lib/constants';
import { getApiErrorMessage } from '@/lib/utils';

const customerSchema = z.object({
  name: z.string().min(2, 'Informe o nome ou razão social do cliente.'),
  document: z.string().optional(),
  phone: z.string().min(10, 'Informe um telefone válido com DDD.'),
  email: z
    .string()
    .email('E-mail inválido.')
    .optional()
    .or(z.literal('')),
  zip_code: z.string().optional(),
  address: z.string().optional(),
  neighborhood: z.string().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
  complement: z.string().optional(),
  notes: z.string().optional(),
  lgpd_accepted: z.boolean().refine((val) => val === true, {
    message: 'Confirme a ciência de conformidade com a LGPD para salvar o cliente.',
  }),
});

type CustomerFormValues = z.infer<typeof customerSchema>;

export function CustomerCreatePage() {
  const navigate = useNavigate();
  const createCustomer = useCreateCustomer();
  const [submitError, setSubmitError] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<CustomerFormValues>({
    resolver: zodResolver(customerSchema),
    defaultValues: {
      name: '',
      document: '',
      phone: '',
      email: '',
      zip_code: '',
      address: '',
      neighborhood: '',
      city: '',
      state: '',
      complement: '',
      notes: '',
      lgpd_accepted: false,
    },
  });

  const onSubmit = async (values: CustomerFormValues) => {
    setSubmitError(null);
    try {
      await createCustomer.mutateAsync({
        name: values.name,
        phone: values.phone,
        email: values.email || undefined,
        document: values.document || undefined,
        zip_code: values.zip_code || undefined,
        address: values.address || undefined,
        neighborhood: values.neighborhood || undefined,
        city: values.city || undefined,
        state: values.state || undefined,
        complement: values.complement || undefined,
        notes: values.notes || undefined,
        is_active: true,
      });
      navigate('/admin/customers', { replace: true });
    } catch (error) {
      setSubmitError(
        getApiErrorMessage(error, 'Não foi possível cadastrar o cliente.'),
      );
    }
  };

  return (
    <div className="space-y-5 page-enter">
      <PageHeader
        title="Novo Cliente"
        subtitle="Cadastre um cliente residencial ou corporativo"
        backTo="/admin/customers"
        backLabel="Voltar para Clientes"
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

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Dados Principais</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <Input
                label="Nome / Razão Social"
                required
                placeholder="Ex: Supermercado Central Ltda"
                error={errors.name?.message}
                {...register('name')}
              />

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="CPF / CNPJ"
                  placeholder="00.000.000/0001-00"
                  error={errors.document?.message}
                  {...register('document')}
                />
                <Input
                  label="Telefone / WhatsApp"
                  required
                  type="tel"
                  placeholder="(11) 99999-9999"
                  error={errors.phone?.message}
                  {...register('phone')}
                />
              </div>

              <Input
                label="E-mail"
                type="email"
                placeholder="contato@empresa.com.br"
                error={errors.email?.message}
                {...register('email')}
              />

              <Textarea
                label="Observações"
                rows={3}
                placeholder="Horário preferencial de atendimento, responsável no local..."
                error={errors.notes?.message}
                {...register('notes')}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Endereço</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <Input
                  label="CEP"
                  placeholder="00000-000"
                  error={errors.zip_code?.message}
                  {...register('zip_code')}
                />
                <Input
                  label="Endereço"
                  placeholder="Rua, Avenida e número"
                  containerClassName="sm:col-span-2"
                  error={errors.address?.message}
                  {...register('address')}
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="Bairro"
                  placeholder="Centro"
                  error={errors.neighborhood?.message}
                  {...register('neighborhood')}
                />
                <Input
                  label="Complemento"
                  placeholder="Sala 402, Galpão B"
                  error={errors.complement?.message}
                  {...register('complement')}
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <Input
                  label="Cidade"
                  placeholder="São Paulo"
                  containerClassName="sm:col-span-2"
                  error={errors.city?.message}
                  {...register('city')}
                />
                <Select
                  label="UF"
                  placeholder="UF"
                  error={errors.state?.message}
                  options={BRAZIL_STATES.map((uf) => ({ value: uf, label: uf }))}
                  {...register('state')}
                />
              </div>
            </CardContent>
          </Card>
        </div>

        <Card className="p-4">
          <label className="flex items-start gap-2.5 cursor-pointer text-sm text-muted-foreground">
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4 rounded border-border accent-primary shrink-0"
              {...register('lgpd_accepted')}
            />
            <span>
              <strong className="text-foreground">Ciência LGPD (Lei nº 13.709/2018):</strong>{' '}
              Confirmo que os dados cadastrados deste cliente serão utilizados exclusivamente para
              prestação de serviços e atendimento técnico, em conformidade com a LGPD.
            </span>
          </label>
          {errors.lgpd_accepted?.message && (
            <p className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-400">
              {errors.lgpd_accepted.message}
            </p>
          )}
        </Card>

        <div className="flex flex-col-reverse justify-end gap-2 sm:flex-row">
          <Button
            type="button"
            variant="outline"
            onClick={() => navigate('/admin/customers')}
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            isLoading={isSubmitting || createCustomer.isPending}
          >
            <Save className="h-4 w-4" />
            Salvar Cliente
          </Button>
        </div>
      </form>
    </div>
  );
}
