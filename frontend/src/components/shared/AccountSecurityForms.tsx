import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, KeyRound, Phone, Save, ShieldCheck, User as UserIcon } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/hooks/useAuth';
import api from '@/lib/axios';
import { formatDate, getApiErrorMessage } from '@/lib/utils';
import type { User } from '@/types';

interface MyDsrRecord {
  id: string;
  request_type: string;
  status: string;
  description: string;
  due_date?: string | null;
  response_notes?: string;
  created_at: string;
}

const DSR_TYPE_OPTIONS = [
  { value: 'ACCESS', label: 'Acesso aos dados pessoais' },
  { value: 'PORTABILITY', label: 'Portabilidade de dados' },
  { value: 'CORRECTION', label: 'Correção de dados incompletos/inexatos' },
  { value: 'REVOCATION', label: 'Revogação de consentimento' },
  { value: 'DELETION', label: 'Eliminação / Anonimização de dados' },
  { value: 'INFORMATION', label: 'Informação sobre compartilhamento' },
];

const profileSchema = z.object({
  first_name: z.string().min(2, 'Informe seu nome.'),
  last_name: z.string().optional(),
  phone: z.string().optional(),
});

type ProfileFormValues = z.infer<typeof profileSchema>;

const passwordSchema = z
  .object({
    old_password: z.string().min(1, 'Informe sua senha atual.'),
    new_password: z.string().min(8, 'A nova senha deve ter no mínimo 8 caracteres.'),
    new_password_confirm: z.string().min(8, 'Confirme a nova senha.'),
  })
  .refine((data) => data.new_password === data.new_password_confirm, {
    message: 'As novas senhas não coincidem.',
    path: ['new_password_confirm'],
  });

type PasswordFormValues = z.infer<typeof passwordSchema>;

export function AccountSecurityForms() {
  const { user, updateUser } = useAuth();
  const queryClient = useQueryClient();
  const rawUser = user as (User & { first_name?: string; last_name?: string; full_name?: string }) | null;

  const [profileSuccess, setProfileSuccess] = React.useState<string | null>(null);
  const [profileError, setProfileError] = React.useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = React.useState<string | null>(null);
  const [passwordError, setPasswordError] = React.useState<string | null>(null);
  const [dsrType, setDsrType] = React.useState('ACCESS');
  const [dsrDescription, setDsrDescription] = React.useState('');
  const [dsrMsg, setDsrMsg] = React.useState<string | null>(null);
  const [dsrErr, setDsrErr] = React.useState<string | null>(null);
  const [dsrSubmitting, setDsrSubmitting] = React.useState(false);
  const [exportingData, setExportingData] = React.useState(false);

  const myDsrQuery = useQuery<MyDsrRecord[]>({
    queryKey: ['my-privacy-requests'],
    queryFn: async () => {
      const response = await api.get('/privacy/my-requests/');
      return response.data?.data ?? response.data?.results ?? [];
    },
  });

  const handleExportMyData = async () => {
    setDsrErr(null);
    setExportingData(true);
    try {
      const response = await api.get('/privacy/my-data/');
      const blob = new Blob([JSON.stringify(response.data, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `meus-dados-lgpd-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setDsrMsg('Arquivo JSON com seus dados pessoais baixado com sucesso (LGPD Art. 18/19).');
    } catch (error) {
      setDsrErr(getApiErrorMessage(error, 'Não foi possível exportar seus dados.'));
    } finally {
      setExportingData(false);
    }
  };

  const handleSubmitDsr = async (e: React.FormEvent) => {
    e.preventDefault();
    setDsrMsg(null);
    setDsrErr(null);
    setDsrSubmitting(true);
    try {
      await api.post('/privacy/my-requests/', {
        request_type: dsrType,
        description: dsrDescription.trim(),
      });
      setDsrDescription('');
      setDsrMsg('Solicitação LGPD registrada com sucesso! Prazo legal de atendimento: até 15 dias.');
      void queryClient.invalidateQueries({ queryKey: ['my-privacy-requests'] });
    } catch (error) {
      setDsrErr(getApiErrorMessage(error, 'Não foi possível registrar a solicitação LGPD.'));
    } finally {
      setDsrSubmitting(false);
    }
  };

  const fallbackParts = (rawUser?.full_name || rawUser?.name || '').trim().split(/\s+/);

  const profileForm = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      first_name: rawUser?.first_name || fallbackParts[0] || '',
      last_name: rawUser?.last_name || fallbackParts.slice(1).join(' '),
      phone: rawUser?.phone || '',
    },
  });

  const passwordForm = useForm<PasswordFormValues>({
    resolver: zodResolver(passwordSchema),
    defaultValues: {
      old_password: '',
      new_password: '',
      new_password_confirm: '',
    },
  });

  const onSaveProfile = async (values: ProfileFormValues) => {
    setProfileSuccess(null);
    setProfileError(null);
    try {
      const response = await api.patch('/auth/me/', {
        first_name: values.first_name.trim(),
        last_name: (values.last_name || '').trim(),
        phone: (values.phone || '').trim(),
      });
      const updated = (response.data?.data ?? response.data) as User;
      updateUser({ ...user, ...updated });
      setProfileSuccess('Perfil atualizado com sucesso!');
    } catch (error) {
      setProfileError(getApiErrorMessage(error, 'Não foi possível atualizar o perfil.'));
    }
  };

  const onChangePassword = async (values: PasswordFormValues) => {
    setPasswordSuccess(null);
    setPasswordError(null);
    try {
      await api.post('/auth/change-password/', values);
      passwordForm.reset();
      setPasswordSuccess('Senha alterada com sucesso!');
    } catch (error) {
      setPasswordError(getApiErrorMessage(error, 'Não foi possível alterar a senha.'));
    }
  };

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UserIcon className="h-4 w-4 text-primary" />
            Editar Dados Pessoais
          </CardTitle>
          <CardDescription>Atualize seu nome e telefone de contato</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={profileForm.handleSubmit(onSaveProfile)} className="space-y-3.5" noValidate>
            {profileSuccess && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300">
                {profileSuccess}
              </div>
            )}
            {profileError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:border-red-800/70 dark:bg-red-950/60 dark:text-red-300">
                {profileError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                label="Nome"
                required
                error={profileForm.formState.errors.first_name?.message}
                {...profileForm.register('first_name')}
              />
              <Input
                label="Sobrenome"
                error={profileForm.formState.errors.last_name?.message}
                {...profileForm.register('last_name')}
              />
            </div>

            <Input
              label="Telefone / WhatsApp"
              type="tel"
              placeholder="(11) 99999-9999"
              leftIcon={<Phone className="h-4 w-4" />}
              error={profileForm.formState.errors.phone?.message}
              {...profileForm.register('phone')}
            />

            <Button type="submit" isLoading={profileForm.formState.isSubmitting}>
              <Save className="h-4 w-4" />
              Salvar Perfil
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-primary" />
            Alterar Senha
          </CardTitle>
          <CardDescription>Mantenha sua conta segura com uma senha forte</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={passwordForm.handleSubmit(onChangePassword)} className="space-y-3.5" noValidate>
            {passwordSuccess && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300">
                {passwordSuccess}
              </div>
            )}
            {passwordError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:border-red-800/70 dark:bg-red-950/60 dark:text-red-300">
                {passwordError}
              </div>
            )}

            <Input
              label="Senha atual"
              type="password"
              required
              autoComplete="current-password"
              error={passwordForm.formState.errors.old_password?.message}
              {...passwordForm.register('old_password')}
            />

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                label="Nova senha"
                type="password"
                required
                placeholder="Mínimo 8 caracteres"
                autoComplete="new-password"
                error={passwordForm.formState.errors.new_password?.message}
                {...passwordForm.register('new_password')}
              />
              <Input
                label="Confirmar nova senha"
                type="password"
                required
                autoComplete="new-password"
                error={passwordForm.formState.errors.new_password_confirm?.message}
                {...passwordForm.register('new_password_confirm')}
              />
            </div>

            <Button type="submit" isLoading={passwordForm.formState.isSubmitting}>
              <KeyRound className="h-4 w-4" />
              Alterar Senha
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card className="lg:col-span-2">
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-primary" />
                Privacidade e Meus Dados (LGPD — Art. 18)
              </CardTitle>
              <CardDescription>
                Exporte imediatamente seus dados pessoais ou abra uma solicitação formal ao controlador
              </CardDescription>
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={() => void handleExportMyData()}
              isLoading={exportingData}
            >
              <Download className="h-4 w-4" />
              Exportar Meus Dados (JSON)
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {dsrMsg && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300">
              {dsrMsg}
            </div>
          )}
          {dsrErr && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:border-red-800/70 dark:bg-red-950/60 dark:text-red-300">
              {dsrErr}
            </div>
          )}

          <form onSubmit={handleSubmitDsr} className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Select
              label="Tipo de Solicitação"
              value={dsrType}
              onChange={(e) => setDsrType(e.target.value)}
              options={DSR_TYPE_OPTIONS}
            />
            <div className="sm:col-span-2">
              <Textarea
                label="Detalhes da solicitação (opcional)"
                rows={2}
                value={dsrDescription}
                onChange={(e) => setDsrDescription(e.target.value)}
                placeholder="Descreva sua solicitação de acesso, correção, revogação ou eliminação..."
              />
            </div>
            <div className="sm:col-span-3 flex justify-end">
              <Button type="submit" size="sm" isLoading={dsrSubmitting}>
                Enviar Solicitação LGPD
              </Button>
            </div>
          </form>

          {(myDsrQuery.data?.length ?? 0) > 0 && (
            <div className="space-y-2 border-t border-border pt-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Minhas Solicitações Registradas
              </p>
              <div className="space-y-2">
                {myDsrQuery.data?.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-col gap-1 rounded-xl border border-border bg-muted/20 p-3 text-xs sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="font-semibold text-foreground">
                        {DSR_TYPE_OPTIONS.find((o) => o.value === item.request_type)?.label ||
                          item.request_type}
                      </p>
                      {item.response_notes && (
                        <p className="text-muted-foreground mt-0.5">{item.response_notes}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {item.due_date && (
                        <span className="text-muted-foreground">
                          Prazo: {formatDate(item.due_date)}
                        </span>
                      )}
                      <Badge variant={item.status === 'COMPLETED' ? 'success' : 'secondary'}>
                        {item.status}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
