import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import api from '@/lib/axios';
import type { ApiResponse, Customer } from '@/types';

export interface CustomerFilters {
  search?: string;
  is_active?: boolean | '';
  city?: string;
  page?: number;
  per_page?: number;
}

export interface CreateCustomerInput {
  name: string;
  email?: string;
  phone: string;
  document?: string;
  address?: string;
  neighborhood?: string;
  city?: string;
  state?: string;
  zip_code?: string;
  complement?: string;
  notes?: string;
  is_active?: boolean;
}

export interface UpdateCustomerInput {
  id: string;
  data: Partial<CreateCustomerInput>;
}

export const CUSTOMER_KEYS = {
  all: ['customers'] as const,
  lists: () => [...CUSTOMER_KEYS.all, 'list'] as const,
  list: (filters: CustomerFilters) => [...CUSTOMER_KEYS.lists(), filters] as const,
  details: () => [...CUSTOMER_KEYS.all, 'detail'] as const,
  detail: (id: string) => [...CUSTOMER_KEYS.details(), id] as const,
};

function cleanParams(filters: CustomerFilters): Record<string, string | number | boolean> {
  const params: Record<string, string | number | boolean> = {};
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      params[key] = value;
    }
  });
  return params;
}

export function useCustomers(filters: CustomerFilters = {}) {
  return useQuery<ApiResponse<Customer[]>>({
    queryKey: CUSTOMER_KEYS.list(filters),
    queryFn: async () => {
      const response = await api.get<ApiResponse<Customer[]> | Customer[]>('/customers', {
        params: cleanParams(filters),
      });
      if (Array.isArray(response.data)) {
        return { data: response.data };
      }
      return response.data;
    },
  });
}

export function useCustomer(id?: string) {
  return useQuery<Customer>({
    queryKey: CUSTOMER_KEYS.detail(id || ''),
    enabled: Boolean(id),
    queryFn: async () => {
      const response = await api.get<ApiResponse<Customer> | Customer>(`/customers/${id}`);
      const payload = response.data;
      return 'data' in payload && !('name' in payload) ? payload.data : (payload as Customer);
    },
  });
}

export function useCreateCustomer() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: CreateCustomerInput) => {
      const response = await api.post<ApiResponse<Customer> | Customer>('/customers', input);
      const payload = response.data;
      return 'data' in payload && !('name' in payload) ? payload.data : (payload as Customer);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: CUSTOMER_KEYS.lists() });
    },
  });
}

export function useUpdateCustomer() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, data }: UpdateCustomerInput) => {
      const response = await api.patch<ApiResponse<Customer> | Customer>(`/customers/${id}`, data);
      const payload = response.data;
      return 'data' in payload && !('name' in payload) ? payload.data : (payload as Customer);
    },
    onSuccess: (updatedCustomer) => {
      void queryClient.invalidateQueries({ queryKey: CUSTOMER_KEYS.lists() });
      if (updatedCustomer?.id) {
        queryClient.setQueryData(CUSTOMER_KEYS.detail(updatedCustomer.id), updatedCustomer);
      }
      void queryClient.invalidateQueries({ queryKey: CUSTOMER_KEYS.details() });
    },
  });
}

export function useDeleteCustomer() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/customers/${id}`);
      return id;
    },
    onSuccess: (id) => {
      void queryClient.invalidateQueries({ queryKey: CUSTOMER_KEYS.lists() });
      queryClient.removeQueries({ queryKey: CUSTOMER_KEYS.detail(id) });
    },
  });
}
