import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Car,
  Crown,
  MapPin,
  Plus,
  RefreshCw,
  Settings2,
  Trash2,
  UserPlus,
  UsersRound,
} from 'lucide-react';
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
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import api from '@/lib/axios';
import { getApiErrorMessage } from '@/lib/utils';
import type { ApiResponse, Team, TeamMember, User, Vehicle } from '@/types';

const createTeamSchema = z.object({
  name: z.string().min(2, 'Informe o nome da equipe.'),
  region: z.string().optional(),
  description: z.string().optional(),
});

type CreateTeamValues = z.infer<typeof createTeamSchema>;

function getMemberName(member: TeamMember): string {
  if (member.user_name) return member.user_name;
  if (member.user && typeof member.user === 'object' && member.user.name) {
    return member.user.name;
  }
  return member.user_email || 'Técnico';
}

function getMemberUserId(member: TeamMember): string {
  if (typeof member.user === 'string') return member.user;
  if (member.user && typeof member.user === 'object') return member.user.id;
  return member.user_id || '';
}

function getMemberSubtitle(member: TeamMember): string {
  if (member.user_email) return member.user_email;
  return member.role_in_team || 'Técnico de campo';
}

export function TeamListPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = React.useState('');
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);

  // Manage members & vehicles dialog state
  const [managingTeamId, setManagingTeamId] = React.useState<string | null>(null);
  const [selectedUserId, setSelectedUserId] = React.useState('');
  const [newMemberIsLeader, setNewMemberIsLeader] = React.useState(false);
  const [selectedVehicleId, setSelectedVehicleId] = React.useState('');
  const [manageError, setManageError] = React.useState<string | null>(null);

  const { data: teams = [], isLoading, isError, refetch } = useQuery<Team[]>({
    queryKey: ['teams', { search }],
    queryFn: async () => {
      const response = await api.get<ApiResponse<Team[]> | Team[]>('/teams/', {
        params: search ? { search } : undefined,
      });
      return Array.isArray(response.data) ? response.data : response.data.data ?? [];
    },
  });

  const { data: users = [] } = useQuery<User[]>({
    queryKey: ['users', 'team-assignment'],
    enabled: Boolean(managingTeamId),
    queryFn: async () => {
      const response = await api.get<ApiResponse<User[]> | User[]>('/users/', {
        params: { is_active: true, page_size: 100 },
      });
      return Array.isArray(response.data) ? response.data : response.data.data ?? [];
    },
  });

  const { data: allVehicles = [] } = useQuery<Vehicle[]>({
    queryKey: ['vehicles', 'team-assignment'],
    enabled: Boolean(managingTeamId),
    queryFn: async () => {
      const response = await api.get<ApiResponse<Vehicle[]> | Vehicle[]>('/vehicles/', {
        params: { page_size: 100 },
      });
      return Array.isArray(response.data) ? response.data : response.data.data ?? [];
    },
  });

  const managingTeam = React.useMemo(
    () => teams.find((t) => t.id === managingTeamId) ?? null,
    [teams, managingTeamId],
  );

  const createTeam = useMutation({
    mutationFn: async (values: CreateTeamValues) => {
      const response = await api.post<ApiResponse<Team> | Team>('/teams/', {
        name: values.name,
        region: values.region || '',
        description: values.description || '',
      });
      return response.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['teams'] });
      setDialogOpen(false);
    },
  });

  const addMember = useMutation({
    mutationFn: async ({
      teamId,
      userId,
      isLeader,
    }: {
      teamId: string;
      userId: string;
      isLeader: boolean;
    }) => {
      const response = await api.post(`/teams/${teamId}/add-member/`, {
        user: userId,
        is_leader: isLeader,
      });
      return response.data;
    },
    onSuccess: () => {
      setManageError(null);
      setSelectedUserId('');
      setNewMemberIsLeader(false);
      void queryClient.invalidateQueries({ queryKey: ['teams'] });
    },
    onError: (error) => {
      setManageError(getApiErrorMessage(error, 'Não foi possível adicionar o membro.'));
    },
  });

  const removeMember = useMutation({
    mutationFn: async ({ teamId, userId }: { teamId: string; userId: string }) => {
      await api.post(`/teams/${teamId}/remove-member/`, { user: userId });
    },
    onSuccess: () => {
      setManageError(null);
      void queryClient.invalidateQueries({ queryKey: ['teams'] });
    },
    onError: (error) => {
      setManageError(getApiErrorMessage(error, 'Não foi possível remover o membro.'));
    },
  });

  const assignVehicle = useMutation({
    mutationFn: async ({ vehicleId, teamId }: { vehicleId: string; teamId: string | null }) => {
      const response = await api.patch(`/vehicles/${vehicleId}/`, { team: teamId });
      return response.data;
    },
    onSuccess: () => {
      setManageError(null);
      setSelectedVehicleId('');
      void queryClient.invalidateQueries({ queryKey: ['teams'] });
      void queryClient.invalidateQueries({ queryKey: ['vehicles'] });
    },
    onError: (error) => {
      setManageError(getApiErrorMessage(error, 'Não foi possível atualizar o veículo da equipe.'));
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
      region: '',
      description: '',
    },
  });

  const filteredTeams = React.useMemo(() => {
    if (!search.trim()) return teams;
    const term = search.toLowerCase();
    return teams.filter(
      (team) =>
        team.name.toLowerCase().includes(term) ||
        team.region?.toLowerCase().includes(term) ||
        team.description?.toLowerCase().includes(term) ||
        team.members?.some((m) => getMemberName(m).toLowerCase().includes(term)),
    );
  }, [teams, search]);

  const availableUsersForTeam = React.useMemo(() => {
    if (!managingTeam) return [];
    const memberIds = new Set(managingTeam.members.map((m) => getMemberUserId(m)));
    return users.filter((u) => !memberIds.has(u.id));
  }, [managingTeam, users]);

  const availableVehiclesForTeam = React.useMemo(() => {
    if (!managingTeam) return [];
    const teamVehicleIds = new Set((managingTeam.vehicles ?? []).map((v) => v.id));
    return allVehicles.filter((v) => !teamVehicleIds.has(v.id));
  }, [managingTeam, allVehicles]);

  const onSubmit = async (values: CreateTeamValues) => {
    setFormError(null);
    try {
      await createTeam.mutateAsync(values);
      reset();
    } catch (error) {
      setFormError(getApiErrorMessage(error, 'Erro ao criar equipe.'));
    }
  };

  const openManageDialog = (teamId: string) => {
    setManageError(null);
    setSelectedUserId('');
    setNewMemberIsLeader(false);
    setSelectedVehicleId('');
    setManagingTeamId(teamId);
  };

  return (
    <div className="space-y-5 page-enter">
      <PageHeader
        title="Equipes"
        subtitle="Organize técnicos de campo, líderes e veículos por região"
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
          placeholder="Buscar por nome da equipe, região ou técnico..."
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
                  <div className="min-w-0">
                    <CardTitle className="truncate">{team.name}</CardTitle>
                    {team.region && (
                      <CardDescription className="mt-1 flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-primary" />
                        <span className="truncate">{team.region}</span>
                      </CardDescription>
                    )}
                  </div>
                  <Badge variant={team.is_active ? 'success' : 'secondary'}>
                    {team.is_active ? 'Ativa' : 'Inativa'}
                  </Badge>
                </div>
              </CardHeader>

              <CardContent className="flex flex-1 flex-col justify-between space-y-4">
                <div className="space-y-4">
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
                        {team.members.map((member) => {
                          const memberName = getMemberName(member);
                          return (
                            <div
                              key={member.id}
                              className="flex items-center justify-between gap-2 rounded-xl border border-border bg-muted/25 px-3 py-2"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <Avatar size="sm" name={memberName} />
                                <div className="min-w-0">
                                  <p className="truncate text-sm font-medium text-foreground">
                                    {memberName}
                                  </p>
                                  <p className="truncate text-xs text-muted-foreground">
                                    {getMemberSubtitle(member)}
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
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Linked Vehicles */}
                  <div className="space-y-2">
                    <div className="text-xs font-medium text-muted-foreground">
                      Veículos ({team.vehicles?.length ?? 0})
                    </div>
                    {!team.vehicles || team.vehicles.length === 0 ? (
                      <p className="rounded-xl border border-dashed border-border p-2.5 text-center text-xs text-muted-foreground">
                        Nenhum veículo vinculado
                      </p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {team.vehicles.map((vehicle) => (
                          <Badge key={vehicle.id} variant="outline" className="gap-1 font-normal">
                            <Car className="h-3 w-3 text-primary" />
                            <span className="font-mono font-semibold">{vehicle.plate}</span>
                            <span className="text-muted-foreground">
                              {vehicle.brand} {vehicle.model}
                            </span>
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-full"
                  onClick={() => openManageDialog(team.id)}
                >
                  <Settings2 className="h-4 w-4" />
                  Gerenciar Membros e Veículos
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Create Team Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nova Equipe</DialogTitle>
            <DialogDescription>
              Cadastre uma nova equipe operacional para atender chamados em campo.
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

            <Input
              label="Região de Atuação"
              placeholder="Ex: Zona Sul / Grande São Paulo"
              {...register('region')}
            />

            <Textarea
              label="Descrição"
              rows={3}
              placeholder="Especialidades, horários ou área de cobertura..."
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

      {/* Manage Team Members & Vehicles Dialog */}
      <Dialog
        open={Boolean(managingTeam)}
        onOpenChange={(open) => {
          if (!open) setManagingTeamId(null);
        }}
      >
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Gerenciar Equipe — {managingTeam?.name}</DialogTitle>
            <DialogDescription>
              Adicione ou remova técnicos e vincule veículos da frota a esta equipe.
            </DialogDescription>
          </DialogHeader>

          {manageError && (
            <p className="mt-2 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-600 dark:bg-red-950/60 dark:text-red-300">
              {manageError}
            </p>
          )}

          {managingTeam && (
            <div className="mt-4 space-y-6">
              {/* Members section */}
              <div className="space-y-3">
                <h4 className="text-sm font-semibold text-foreground">
                  Membros da Equipe ({managingTeam.members.length})
                </h4>

                <div className="space-y-2">
                  {managingTeam.members.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-border p-3 text-center text-xs text-muted-foreground">
                      Nenhum técnico vinculado ainda.
                    </p>
                  ) : (
                    managingTeam.members.map((member) => {
                      const memberUserId = getMemberUserId(member);
                      const memberName = getMemberName(member);
                      return (
                        <div
                          key={member.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-border bg-muted/20 px-3 py-2"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Avatar size="sm" name={memberName} />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <p className="truncate text-sm font-medium">{memberName}</p>
                                {member.is_leader && (
                                  <Badge variant="warning" className="text-[10px]">
                                    <Crown className="h-3 w-3" />
                                    Líder
                                  </Badge>
                                )}
                              </div>
                              <p className="truncate text-xs text-muted-foreground">
                                {getMemberSubtitle(member)}
                              </p>
                            </div>
                          </div>

                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label="Remover membro"
                            disabled={removeMember.isPending}
                            onClick={() =>
                              removeMember.mutate({
                                teamId: managingTeam.id,
                                userId: memberUserId,
                              })
                            }
                            className="text-muted-foreground hover:text-red-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Add member form */}
                <div className="rounded-xl border border-border bg-muted/10 p-3 space-y-3">
                  <Select
                    label="Adicionar técnico"
                    value={selectedUserId}
                    onChange={(e) => setSelectedUserId(e.target.value)}
                    placeholder="Selecione um usuário..."
                    options={availableUsersForTeam.map((u) => ({
                      value: u.id,
                      label: `${u.name || u.email} (${u.role === 'technician' ? 'Técnico' : u.role})`,
                    }))}
                  />

                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={newMemberIsLeader}
                        onChange={(e) => setNewMemberIsLeader(e.target.checked)}
                        className="h-4 w-4 rounded border-border accent-primary"
                      />
                      Definir como líder da equipe
                    </label>

                    <Button
                      type="button"
                      size="sm"
                      disabled={!selectedUserId}
                      isLoading={addMember.isPending}
                      onClick={() =>
                        addMember.mutate({
                          teamId: managingTeam.id,
                          userId: selectedUserId,
                          isLeader: newMemberIsLeader,
                        })
                      }
                    >
                      <UserPlus className="h-4 w-4" />
                      Adicionar
                    </Button>
                  </div>
                </div>
              </div>

              {/* Vehicles section */}
              <div className="space-y-3 border-t border-border pt-4">
                <h4 className="text-sm font-semibold text-foreground">
                  Veículos Vinculados ({managingTeam.vehicles?.length ?? 0})
                </h4>

                <div className="space-y-2">
                  {!managingTeam.vehicles || managingTeam.vehicles.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-border p-3 text-center text-xs text-muted-foreground">
                      Nenhum veículo vinculado a esta equipe.
                    </p>
                  ) : (
                    managingTeam.vehicles.map((vehicle) => (
                      <div
                        key={vehicle.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-border bg-muted/20 px-3 py-2"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Car className="h-4 w-4 shrink-0 text-primary" />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium">
                              <span className="font-mono font-semibold">{vehicle.plate}</span> —{' '}
                              {vehicle.brand} {vehicle.model} ({vehicle.year})
                            </p>
                          </div>
                        </div>

                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label="Desvincular veículo"
                          disabled={assignVehicle.isPending}
                          onClick={() =>
                            assignVehicle.mutate({
                              vehicleId: vehicle.id,
                              teamId: null,
                            })
                          }
                          className="text-muted-foreground hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    ))
                  )}
                </div>

                {/* Assign vehicle */}
                <div className="flex items-end gap-2">
                  <Select
                    label="Vincular veículo"
                    value={selectedVehicleId}
                    onChange={(e) => setSelectedVehicleId(e.target.value)}
                    placeholder="Selecione um veículo..."
                    containerClassName="flex-1"
                    options={availableVehiclesForTeam.map((v) => ({
                      value: v.id,
                      label: `${v.plate} — ${v.brand} ${v.model} (${v.year})`,
                    }))}
                  />
                  <Button
                    type="button"
                    size="sm"
                    className="h-10"
                    disabled={!selectedVehicleId}
                    isLoading={assignVehicle.isPending}
                    onClick={() =>
                      assignVehicle.mutate({
                        vehicleId: selectedVehicleId,
                        teamId: managingTeam.id,
                      })
                    }
                  >
                    <Plus className="h-4 w-4" />
                    Vincular
                  </Button>
                </div>
              </div>
            </div>
          )}

          <DialogFooter className="mt-5">
            <Button type="button" variant="outline" onClick={() => setManagingTeamId(null)}>
              Fechar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
