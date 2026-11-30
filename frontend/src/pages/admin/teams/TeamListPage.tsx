import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Crown, Plus, RefreshCw, UsersRound } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { EmptyState } from '@/components/shared/EmptyState';
import { PageHeader } from '@/components/shared/PageHeader';
import { SearchInput } from '@/components/shared/SearchInput';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
import { Textarea } from '@/components/ui/textarea';
import api from '@/lib/axios';
import { getApiErrorMessage } from '@/lib/utils';
import type { ApiResponse, Team } from '@/types';

const createTeamSchema = z.object({
  name: z.string().min(2, 'Informe o nome da equipe.'),
  specialty: z.string().optional(),
  description: z.string().optional(),
  color: z.string().optional(),
});

type CreateTeamValues = z.infer<typeof createTeamSchema>;

export function TeamListPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = React.useState('');
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);

  const { data: teams = [], isLoading, isError, refetch } = useQuery<Team[]>({
    queryKey: ['teams', { search }],
    queryFn: async () => {
      const response = await api.get<ApiResponse<Team[]> | Team[]>('/teams', {
        params: search ? { search } : undefined,
      });
      return Array.isArray(response.data) ? response.data : response.data.data ?? [];
    },
  });

  const createTeam = useMutation({
    mutationFn: async (values: CreateTeamValues) => {
      const response = await api.post<ApiResponse<Team> | Team>('/teams', values);
      return response.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['teams'] });
      setDialogOpen(false);
    },
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CreateTeamValues>({
    resolver: zodResolver(createTeamSchema),
    defaultValues: {
      name: '',
      specialty: '',
      description: '',
      color: '#DC2626',
    },
  });

  const filteredTeams = React.useMemo(() => {
    if (!search.trim()) return teams;
    const term = search.toLowerCase();
    return teams.filter(
      (team) =>
        team.name.toLowerCase().includes(term) ||
        team.specialty?.toLowerCase().includes(term) ||
        team.members?.some((m) => m.user?.name.toLowerCase().includes(term)),
    );
  }, [teams, search]);

  const onSubmit = async (values: CreateTeamValues) => {
    setFormError(null);
    try {
      await createTeam.mutateAsync(values);
      reset();
    } catch (error) {
      setFormError(getApiErrorMessage(error, 'Erro ao criar equipe.'));
    }
  };

  return (
    <div className="space-y-5 page-enter">
      <PageHeader
        title="Equipes"
        subtitle="Organize seus técnicos de campo por região ou especialidade"
        actions={
          <Button
            onClick={() => {
              setFormError(null);
              reset();
              setDialogOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Nova Equipe
          </Button>
        }
      />

      <Card className="p-4">
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Buscar por nome da equipe, especialidade ou técnico..."
        />
      </Card>

      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, idx) => (
            <CardSkeleton key={idx} rows={4} />
          ))}
        </div>
      ) : isError ? (
        <Card className="p-6 text-center space-y-3">
          <p className="text-sm text-red-600 dark:text-red-400">
            Erro ao carregar as equipes.
          </p>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            <RefreshCw className="h-4 w-4" />
            Tentar novamente
          </Button>
        </Card>
      ) : filteredTeams.length === 0 ? (
        <EmptyState
          icon={UsersRound}
          title="Nenhuma equipe encontrada"
          description="Crie equipes técnicas para distribuir chamados e veículos de forma organizada."
          action={
            <Button onClick={() => setDialogOpen(true)}>
              <Plus className="h-4 w-4" />
              Criar Equipe
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredTeams.map((team) => (
            <Card key={team.id} className="flex flex-col">
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="h-3.5 w-3.5 shrink-0 rounded-full"
                      style={{ backgroundColor: team.color || '#DC2626' }}
                    />
                    <CardTitle className="truncate">{team.name}</CardTitle>
                  </div>
                  <Badge variant={team.is_active ? 'success' : 'secondary'}>
                    {team.is_active ? 'Ativa' : 'Inativa'}
                  </Badge>
                </div>
                {team.specialty && (
                  <CardDescription>{team.specialty}</CardDescription>
                )}
              </CardHeader>

              <CardContent className="flex-1 space-y-4">
                {team.description && (
                  <p className="text-sm text-muted-foreground line-clamp-2">
                    {team.description}
                  </p>
                )}

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                    <span>Membros ({team.members?.length ?? 0})</span>
                    {typeof team.active_tickets_count === 'number' && (
                      <span>{team.active_tickets_count} chamados ativos</span>
                    )}
                  </div>

                  {!team.members || team.members.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-border p-3 text-center text-xs text-muted-foreground">
                      Nenhum membro vinculado
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {team.members.map((member) => (
                        <div
                          key={member.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-border bg-muted/25 px-3 py-2"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Avatar
                              size="sm"
                              name={member.user?.name}
                              src={member.user?.avatar_url}
                            />
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-foreground">
                                {member.user?.name || 'Técnico'}
                              </p>
                              <p className="truncate text-xs text-muted-foreground">
                                {member.role_in_team || 'Técnico de campo'}
                              </p>
                            </div>
                          </div>

                          {member.is_leader && (
                            <Badge variant="warning" className="shrink-0">
                              <Crown className="h-3 w-3" />
                              Líder
                            </Badge>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nova Equipe</DialogTitle>
            <DialogDescription>
              Cadastre uma nova equipe operacional para atender chamados.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit(onSubmit)} className="mt-4 space-y-4">
            {formError && (
              <p className="rounded-xl bg-red-50 px-3 py-2 text-xs text-red-600 dark:bg-red-950/60 dark:text-red-300">
                {formError}
              </p>
            )}

            <Input
              label="Nome da Equipe"
              required
              placeholder="Ex: Equipe Zona Sul"
              error={errors.name?.message}
              {...register('name')}
            />

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Input
                label="Especialidade"
                placeholder="Ex: Climatização"
                containerClassName="sm:col-span-2"
                {...register('specialty')}
              />
              <Input
                label="Cor"
                type="color"
                className="h-10 p-1 cursor-pointer"
                {...register('color')}
              />
            </div>

            <Textarea
              label="Descrição"
              rows={3}
              placeholder="Região de cobertura ou atribuições..."
              {...register('description')}
            />

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" isLoading={createTeam.isPending}>
                Criar Equipe
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
