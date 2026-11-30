import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import api from '@/lib/axios';
import type {
  ApiResponse,
  MaterialUsed,
  Ticket,
  TicketCategory,
  TicketPriority,
  TicketStatus,
} from '@/types';

export interface TicketFilters {
  status?: TicketStatus | '';
  priority?: TicketPriority | '';
  category?: TicketCategory | '';
  search?: string;
  assigned_to_id?: string;
  customer_id?: string;
  team_id?: string;
  page?: number;
  per_page?: number;
}

export interface CreateTicketInput {
  customer_id: string;
  title: string;
  description: string;
  priority: TicketPriority;
  category: TicketCategory;
  assigned_to_id?: string | null;
  team_id?: string | null;
  vehicle_id?: string | null;
  service_address?: string;
  scheduled_at?: string | null;
  notes?: string;
}

export interface UpdateTicketInput {
  id: string;
  data: Partial<CreateTicketInput> & {
    status?: TicketStatus;
    diagnosis?: string;
    solution?: string;
    materials_used?: MaterialUsed[];
  };
}

export const TICKET_KEYS = {
  all: ['tickets'] as const,
  lists: () => [...TICKET_KEYS.all, 'list'] as const,
  list: (filters: TicketFilters) => [...TICKET_KEYS.lists(), filters] as const,
  details: () => [...TICKET_KEYS.all, 'detail'] as const,
  detail: (id: string) => [...TICKET_KEYS.details(), id] as const,
};

function cleanParams(filters: TicketFilters): Record<string, string | number> {
  const params: Record<string, string | number> = {};
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      params[key] = value;
    }
  });
  return params;
}

export function useTickets(filters: TicketFilters = {}) {
  return useQuery<ApiResponse<Ticket[]>>({
    queryKey: TICKET_KEYS.list(filters),
    queryFn: async () => {
      const response = await api.get<ApiResponse<Ticket[]> | Ticket[]>('/tickets', {
        params: cleanParams(filters),
      });
      if (Array.isArray(response.data)) {
        return { data: response.data };
      }
      return response.data;
    },
  });
}

export function useTicket(id?: string) {
  return useQuery<Ticket>({
    queryKey: TICKET_KEYS.detail(id || ''),
    enabled: Boolean(id),
    queryFn: async () => {
      const response = await api.get<ApiResponse<Ticket> | Ticket>(`/tickets/${id}`);
      const payload = response.data;
      return 'data' in payload && !('code' in payload) ? payload.data : (payload as Ticket);
    },
  });
}

export function useCreateTicket() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: CreateTicketInput) => {
      const response = await api.post<ApiResponse<Ticket> | Ticket>('/tickets', input);
      const payload = response.data;
      return 'data' in payload && !('code' in payload) ? payload.data : (payload as Ticket);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: TICKET_KEYS.lists() });
    },
  });
}

export function useUpdateTicket() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, data }: UpdateTicketInput) => {
      const response = await api.patch<ApiResponse<Ticket> | Ticket>(`/tickets/${id}`, data);
      const payload = response.data;
      return 'data' in payload && !('code' in payload) ? payload.data : (payload as Ticket);
    },
    onSuccess: (updatedTicket) => {
      void queryClient.invalidateQueries({ queryKey: TICKET_KEYS.lists() });
      if (updatedTicket?.id) {
        queryClient.setQueryData(TICKET_KEYS.detail(updatedTicket.id), updatedTicket);
      }
      void queryClient.invalidateQueries({ queryKey: TICKET_KEYS.details() });
    },
  });
}

export function useUpdateTicketStatus() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      status,
      notes,
    }: {
      id: string;
      status: TicketStatus;
      notes?: string;
    }) => {
      const response = await api.patch<ApiResponse<Ticket> | Ticket>(`/tickets/${id}/status`, {
        status,
        notes,
      });
      const payload = response.data;
      return 'data' in payload && !('code' in payload) ? payload.data : (payload as Ticket);
    },
    onSuccess: (updatedTicket, variables) => {
      void queryClient.invalidateQueries({ queryKey: TICKET_KEYS.lists() });
      void queryClient.invalidateQueries({ queryKey: TICKET_KEYS.detail(variables.id) });
      if (updatedTicket?.id) {
        queryClient.setQueryData(TICKET_KEYS.detail(updatedTicket.id), updatedTicket);
      }
    },
  });
}

export function useDeleteTicket() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/tickets/${id}`);
      return id;
    },
    onSuccess: (id) => {
      void queryClient.invalidateQueries({ queryKey: TICKET_KEYS.lists() });
      queryClient.removeQueries({ queryKey: TICKET_KEYS.detail(id) });
    },
  });
}
