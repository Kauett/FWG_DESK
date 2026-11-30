import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Building2, Eye, EyeOff, Lock, Mail, Phone, ShieldCheck, User } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/hooks/useAuth';
import { getApiErrorMessage } from '@/lib/utils';

const registerSchema = z
  .object({
    name: z.string().min(2, 'Informe seu nome completo.'),
    email: z.string().min(1, 'O e-mail é obrigatório.').email('E-mail inválido.'),
    phone: z
      .string()
      .min(10, 'Informe um telefone válido com DDD.')
      .max(20, 'Telefone muito longo.'),
    organization_name: z
      .string()
      .min(2, 'Informe o nome da sua empresa.'),
    password: z
      .string()
      .min(8, 'A senha deve ter no mínimo 8 caracteres.'),
    confirmPassword: z
      .string()
      .min(8, 'Confirme sua senha.'),
    lgpd_accepted: z.boolean().refine((val) => val === true, {
      message: 'Você precisa confirmar ciência da LGPD para criar a conta.',
    }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'As senhas não coincidem.',
    path: ['confirmPassword'],
  });

type RegisterFormValues = z.infer<typeof registerSchema>;

export function RegisterPage() {
  const { register: registerUser } = useAuth();
  const navigate = useNavigate();

  const [showPassword, setShowPassword] = React.useState(false);
  const [lgpdDialogOpen, setLgpdDialogOpen] = React.useState(false);
  const [serverError, setServerError] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      name: '',
      email: '',
      phone: '',
      organization_name: '',
      password: '',
      confirmPassword: '',
      lgpd_accepted: false,
    },
  });

  const onSubmit = async (values: RegisterFormValues) => {
    setServerError(null);
    try {
      await registerUser({
        name: values.name,
        email: values.email,
        phone: values.phone,
        organization_name: values.organization_name,
        password: values.password,
        lgpd_accepted: values.lgpd_accepted,
      } as Parameters<typeof registerUser>[0]);
      navigate('/admin/dashboard', { replace: true });
    } catch (error) {
      setServerError(
        getApiErrorMessage(error, 'Não foi possível criar a conta. Tente novamente.'),
      );
    }
  };

  return (
    <div className="space-y-5">
      <div className="space-y-1 text-center">
        <h1 className="text-xl font-bold tracking-tight text-foreground">
          Criar nova conta
        </h1>
        <p className="text-sm text-muted-foreground">
          Cadastre sua empresa e comece a gerenciar chamados agora
        </p>
      </div>

      {serverError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:border-red-800/70 dark:bg-red-950/60 dark:text-red-300"
        >
          {serverError}
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-3.5" noValidate>
        <Input
          label="Nome completo"
          placeholder="Ex: Carlos Mendes"
          autoComplete="name"
          leftIcon={<User className="h-4 w-4" />}
          error={errors.name?.message}
          {...register('name')}
        />

        <Input
          label="Nome da empresa"
          placeholder="Ex: FWG Climatização Ltda"
          leftIcon={<Building2 className="h-4 w-4" />}
          error={errors.organization_name?.message}
          {...register('organization_name')}
        />

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <Input
            label="E-mail"
            type="email"
            placeholder="carlos@empresa.com"
            autoComplete="email"
            leftIcon={<Mail className="h-4 w-4" />}
            error={errors.email?.message}
            {...register('email')}
          />

          <Input
            label="Telefone / WhatsApp"
            type="tel"
            placeholder="(11) 99999-9999"
            autoComplete="tel"
            leftIcon={<Phone className="h-4 w-4" />}
            error={errors.phone?.message}
            {...register('phone')}
          />
        </div>

        <Input
          label="Senha"
          type={showPassword ? 'text' : 'password'}
          placeholder="Mínimo 8 caracteres"
          autoComplete="new-password"
          leftIcon={<Lock className="h-4 w-4" />}
          rightIcon={
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
              className="text-muted-foreground transition-colors hover:text-foreground"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          }
          error={errors.password?.message}
          {...register('password')}
        />

        <Input
          label="Confirmar senha"
          type={showPassword ? 'text' : 'password'}
          placeholder="Repita a senha"
          autoComplete="new-password"
          leftIcon={<Lock className="h-4 w-4" />}
          error={errors.confirmPassword?.message}
          {...register('confirmPassword')}
        />

        <div className="rounded-xl border border-border bg-muted/30 p-3">
          <label className="flex items-start gap-2.5 cursor-pointer text-xs text-muted-foreground">
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4 rounded border-border accent-primary shrink-0"
              {...register('lgpd_accepted')}
            />
            <span>
              Declaro que tenho ciência e concordo com o tratamento dos meus dados pessoais conforme a{' '}
              <button
                type="button"
                onClick={() => setLgpdDialogOpen(true)}
                className="font-semibold text-primary hover:underline"
              >
                LGPD (Lei nº 13.709/2018)
              </button>
              .
            </span>
          </label>
          {errors.lgpd_accepted?.message && (
            <p className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-400">
              {errors.lgpd_accepted.message}
            </p>
          )}
        </div>

        <Button
          type="submit"
          className="mt-1 w-full h-11 font-semibold"
          isLoading={isSubmitting}
        >
          Criar conta e empresa
        </Button>
      </form>

      <Dialog open={lgpdDialogOpen} onOpenChange={setLgpdDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-primary" />
              Aviso de Privacidade — LGPD (Lei nº 13.709/2018)
            </DialogTitle>
            <DialogDescription>
              Transparência sobre como o FWG Service Desk trata seus dados pessoais.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-xs leading-relaxed text-muted-foreground">
            <p>
              <strong className="text-foreground">1. Dados coletados:</strong> Nome, e-mail, telefone,
              dados da empresa e registros de acesso/auditoria necessários para a operação do Service Desk.
            </p>
            <p>
              <strong className="text-foreground">2. Finalidade:</strong> Autenticação segura, gestão de
              chamados, clientes, equipes técnicas e rastreabilidade de alterações operacionais.
            </p>
            <p>
              <strong className="text-foreground">3. Direitos do titular (Art. 18 da LGPD):</strong> Você
              pode solicitar acesso, correção, portabilidade, revogação de consentimento ou eliminação dos
              seus dados a qualquer momento junto ao administrador da sua organização.
            </p>
            <p>
              <strong className="text-foreground">4. Segurança:</strong> Senhas são armazenadas com hash
              criptográfico e o tráfego ocorre exclusivamente via HTTPS com isolamento por organização.
            </p>
          </div>
          <DialogFooter>
            <Button type="button" onClick={() => setLgpdDialogOpen(false)}>
              Entendi
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <div className="border-t border-border pt-4 text-center text-sm text-muted-foreground">
        Já tem uma conta?{' '}
        <Link
          to="/login"
          className="font-semibold text-primary hover:underline"
        >
          Fazer login
        </Link>
      </div>
    </div>
  );
}
