export enum UserRole {
  ADMIN = 'admin',
  MANAGER = 'manager',
  DISPATCHER = 'dispatcher',
  TECHNICIAN = 'technician',
}

export enum TicketStatus {
  OPEN = 'open',
  ASSIGNED = 'assigned',
  IN_PROGRESS = 'in_progress',
  WAITING_PARTS = 'waiting_parts',
  PAUSED = 'paused',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
}

export enum TicketPriority {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  URGENT = 'urgent',
}

export enum TicketCategory {
  INSTALLATION = 'installation',
  MAINTENANCE = 'maintenance',
  REPAIR = 'repair',
  INSPECTION = 'inspection',
  SUPPORT = 'support',
  OTHER = 'other',
}

export enum VehicleStatus {
  AVAILABLE = 'available',
  IN_USE = 'in_use',
  MAINTENANCE = 'maintenance',
  INACTIVE = 'inactive',
}

export enum ScheduleStatus {
  SCHEDULED = 'scheduled',
  CONFIRMED = 'confirmed',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
}

export enum ServiceOrderStatus {
  PENDING = 'pending',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
}

export interface Organization {
  id: string;
  name: string;
  slug: string;
  document?: string;
  email?: string;
  phone?: string;
  address?: string;
  logo_url?: string;
  plan?: string;
  created_at: string;
  updated_at: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: UserRole;
  organization_id: string;
  organization?: Organization;
  avatar_url?: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface AuthTokens {
  access_token: string;
  refresh_token: string;
  token_type?: string;
  expires_in?: number;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface RegisterPayload {
  name: string;
  email: string;
  phone: string;
  password: string;
  organization_name: string;
}

export interface Customer {
  id: string;
  organization_id: string;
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
  is_active: boolean;
  tickets_count?: number;
  created_at: string;
  updated_at: string;
}

export interface TeamMember {
  id: string;
  team?: string;
  team_id?: string;
  team_name?: string;
  user?: string | User;
  user_id?: string;
  user_name?: string;
  user_email?: string;
  user_role?: string;
  role_in_team?: string;
  is_leader: boolean;
  joined_at?: string;
  created_at?: string;
}

export interface TeamVehicleSummary {
  id: string;
  plate: string;
  brand: string;
  model: string;
  year: number;
  is_available: boolean;
}

export interface Team {
  id: string;
  organization_id?: string;
  organization?: string;
  name: string;
  region?: string;
  description?: string;
  color?: string;
  specialty?: string;
  members: TeamMember[];
  members_count?: number;
  vehicles?: TeamVehicleSummary[];
  active_tickets_count?: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Vehicle {
  id: string;
  organization_id: string;
  plate: string;
  brand: string;
  model: string;
  year: number;
  color?: string;
  status: VehicleStatus;
  mileage?: number;
  fuel_type?: string;
  assigned_team_id?: string | null;
  assigned_team?: Team | null;
  assigned_driver_id?: string | null;
  assigned_driver?: User | null;
  notes?: string;
  created_at: string;
  updated_at: string;
}

export interface MaterialUsed {
  id?: string;
  name: string;
  quantity: number;
  unit: string;
  notes?: string;
}

export interface TicketHistoryItem {
  id: string;
  ticket_id: string;
  action: string;
  description: string;
  previous_status?: TicketStatus;
  new_status?: TicketStatus;
  performed_by_id?: string;
  performed_by?: Pick<User, 'id' | 'name' | 'avatar_url' | 'role'>;
  created_at: string;
}

export interface Ticket {
  id: string;
  code: string;
  organization_id: string;
  customer_id: string;
  customer?: Customer;
  title: string;
  description: string;
  status: TicketStatus;
  priority: TicketPriority;
  category: TicketCategory;
  assigned_to_id?: string | null;
  assigned_to?: User | null;
  team_id?: string | null;
  team?: Team | null;
  vehicle_id?: string | null;
  vehicle?: Vehicle | null;
  service_address?: string;
  scheduled_at?: string | null;
  started_at?: string | null;
  completed_at?: string | null;
  diagnosis?: string;
  solution?: string;
  materials_used?: MaterialUsed[];
  notes?: string;
  history?: TicketHistoryItem[];
  created_at: string;
  updated_at: string;
}

export interface Schedule {
  id: string;
  organization_id: string;
  ticket_id?: string | null;
  ticket?: Ticket | null;
  technician_id?: string | null;
  technician?: User | null;
  team_id?: string | null;
  team?: Team | null;
  vehicle_id?: string | null;
  vehicle?: Vehicle | null;
  title: string;
  description?: string;
  start_time: string;
  end_time: string;
  status: ScheduleStatus;
  location?: string;
  created_at: string;
  updated_at: string;
}

export interface ServiceOrderPhoto {
  id: string;
  service_order: string;
  image: string;
  image_url?: string | null;
  caption?: string;
  uploaded_by?: string | null;
  uploaded_by_name?: string | null;
  created_at: string;
}

export interface ServiceOrder {
  id: string;
  code?: string;
  order_number?: string;
  organization_id?: string;
  organization?: string;
  ticket_id?: string;
  ticket?: string | Ticket;
  ticket_protocol?: string;
  customer_name?: string;
  technician_id?: string;
  technician?: string | User;
  technician_name?: string;
  status: ServiceOrderStatus | string;
  checklist?: Array<{
    id: string;
    label: string;
    checked: boolean;
  }>;
  diagnosis?: string;
  solution?: string;
  materials_used?: string;
  materials?: MaterialUsed[];
  customer_signature?: string | boolean;
  customer_signer_name?: string;
  photos?: Array<{ id: string; url: string; caption?: string }>;
  photo_files?: ServiceOrderPhoto[];
  started_at?: string | null;
  completed_at?: string | null;
  finished_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Notification {
  id: string;
  user_id: string;
  title: string;
  message: string;
  type: 'info' | 'warning' | 'success' | 'error';
  read: boolean;
  link?: string;
  created_at: string;
}

export interface PaginationMeta {
  page: number;
  per_page: number;
  total: number;
  total_pages: number;
}

export interface ApiResponse<T> {
  data: T;
  message?: string;
  success?: boolean;
  pagination?: PaginationMeta;
}
