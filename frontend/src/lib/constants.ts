import {
  ScheduleStatus,
  TicketCategory,
  TicketPriority,
  TicketStatus,
  UserRole,
  VehicleStatus,
} from '@/types';

export const STORAGE_KEYS = {
  TOKENS: 'fwg_tokens',
  USER: 'fwg_user',
  THEME: 'fwg_theme',
  SIDEBAR_COLLAPSED: 'fwg_sidebar_collapsed',
} as const;

export interface StatusStyleConfig {
  label: string;
  badgeClass: string;
  dotClass: string;
  color: string;
}

export const TICKET_STATUS_CONFIG: Record<TicketStatus, StatusStyleConfig> = {
  [TicketStatus.OPEN]: {
    label: 'Aberto',
    badgeClass:
      'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800/70',
    dotClass: 'bg-blue-500',
    color: '#3B82F6',
  },
  [TicketStatus.ASSIGNED]: {
    label: 'Atribuído',
    badgeClass:
      'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800/70',
    dotClass: 'bg-indigo-500',
    color: '#6366F1',
  },
  [TicketStatus.IN_PROGRESS]: {
    label: 'Em Andamento',
    badgeClass:
      'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70',
    dotClass: 'bg-amber-500',
    color: '#F59E0B',
  },
  [TicketStatus.WAITING_PARTS]: {
    label: 'Aguardando Peças',
    badgeClass:
      'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-800/70',
    dotClass: 'bg-orange-500',
    color: '#F97316',
  },
  [TicketStatus.PAUSED]: {
    label: 'Pausado',
    badgeClass:
      'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800/80 dark:text-slate-300 dark:border-slate-700',
    dotClass: 'bg-slate-500',
    color: '#64748B',
  },
  [TicketStatus.COMPLETED]: {
    label: 'Finalizado',
    badgeClass:
      'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70',
    dotClass: 'bg-emerald-500',
    color: '#10B981',
  },
  [TicketStatus.CANCELLED]: {
    label: 'Cancelado',
    badgeClass:
      'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/70',
    dotClass: 'bg-rose-500',
    color: '#F43F5E',
  },
};

export const TICKET_PRIORITY_CONFIG: Record<TicketPriority, StatusStyleConfig> = {
  [TicketPriority.LOW]: {
    label: 'Baixa',
    badgeClass:
      'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800/80 dark:text-slate-300 dark:border-slate-700',
    dotClass: 'bg-slate-400',
    color: '#94A3B8',
  },
  [TicketPriority.MEDIUM]: {
    label: 'Média',
    badgeClass:
      'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800/70',
    dotClass: 'bg-sky-500',
    color: '#0EA5E9',
  },
  [TicketPriority.HIGH]: {
    label: 'Alta',
    badgeClass:
      'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-800/70',
    dotClass: 'bg-orange-500',
    color: '#F97316',
  },
  [TicketPriority.URGENT]: {
    label: 'Urgente',
    badgeClass:
      'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/70 dark:text-red-300 dark:border-red-800/80',
    dotClass: 'bg-red-600',
    color: '#DC2626',
  },
};

export const TICKET_CATEGORY_CONFIG: Record<
  TicketCategory,
  { label: string; badgeClass: string }
> = {
  [TicketCategory.INSTALLATION]: {
    label: 'Instalação',
    badgeClass:
      'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/60 dark:text-purple-300 dark:border-purple-800/70',
  },
  [TicketCategory.MAINTENANCE]: {
    label: 'Manutenção Preventiva',
    badgeClass:
      'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800/70',
  },
  [TicketCategory.REPAIR]: {
    label: 'Reparo / Corretiva',
    badgeClass:
      'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70',
  },
  [TicketCategory.INSPECTION]: {
    label: 'Vistoria / Inspeção',
    badgeClass:
      'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800/70',
  },
  [TicketCategory.SUPPORT]: {
    label: 'Suporte Técnico',
    badgeClass:
      'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800/70',
  },
  [TicketCategory.OTHER]: {
    label: 'Outros',
    badgeClass:
      'bg-zinc-100 text-zinc-700 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700',
  },
};

export const USER_ROLE_LABELS: Record<UserRole, string> = {
  [UserRole.ADMIN]: 'Administrador',
  [UserRole.MANAGER]: 'Gestor',
  [UserRole.DISPATCHER]: 'Despachante',
  [UserRole.TECHNICIAN]: 'Técnico de Campo',
};

export const VEHICLE_STATUS_CONFIG: Record<VehicleStatus, StatusStyleConfig> = {
  [VehicleStatus.AVAILABLE]: {
    label: 'Disponível',
    badgeClass:
      'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70',
    dotClass: 'bg-emerald-500',
    color: '#10B981',
  },
  [VehicleStatus.IN_USE]: {
    label: 'Em Operação',
    badgeClass:
      'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800/70',
    dotClass: 'bg-blue-500',
    color: '#3B82F6',
  },
  [VehicleStatus.MAINTENANCE]: {
    label: 'Em Manutenção',
    badgeClass:
      'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70',
    dotClass: 'bg-amber-500',
    color: '#F59E0B',
  },
  [VehicleStatus.INACTIVE]: {
    label: 'Inativo',
    badgeClass:
      'bg-zinc-100 text-zinc-600 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-400 dark:border-zinc-700',
    dotClass: 'bg-zinc-400',
    color: '#71717A',
  },
};

export const SCHEDULE_STATUS_CONFIG: Record<ScheduleStatus, StatusStyleConfig> = {
  [ScheduleStatus.SCHEDULED]: {
    label: 'Agendado',
    badgeClass:
      'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800/70',
    dotClass: 'bg-blue-500',
    color: '#3B82F6',
  },
  [ScheduleStatus.CONFIRMED]: {
    label: 'Confirmado',
    badgeClass:
      'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800/70',
    dotClass: 'bg-indigo-500',
    color: '#6366F1',
  },
  [ScheduleStatus.IN_PROGRESS]: {
    label: 'Em Atendimento',
    badgeClass:
      'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70',
    dotClass: 'bg-amber-500',
    color: '#F59E0B',
  },
  [ScheduleStatus.COMPLETED]: {
    label: 'Concluído',
    badgeClass:
      'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70',
    dotClass: 'bg-emerald-500',
    color: '#10B981',
  },
  [ScheduleStatus.CANCELLED]: {
    label: 'Cancelado',
    badgeClass:
      'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/70',
    dotClass: 'bg-rose-500',
    color: '#F43F5E',
  },
};

export const BRAZIL_STATES = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA',
  'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN',
  'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
] as const;
