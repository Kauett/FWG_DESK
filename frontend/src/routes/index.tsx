import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { PageLoading } from '@/components/ui/loading';
import { useAuth } from '@/hooks/useAuth';
import { AdminLayout } from '@/layouts/AdminLayout';
import { AuthLayout } from '@/layouts/AuthLayout';
import { TechnicianLayout } from '@/layouts/TechnicianLayout';
import { AdminPanelPage } from '@/pages/admin/AdminPanelPage';
import { DashboardPage } from '@/pages/admin/DashboardPage';
import { CustomerCreatePage } from '@/pages/admin/customers/CustomerCreatePage';
import { CustomerListPage } from '@/pages/admin/customers/CustomerListPage';
import { ScheduleListPage } from '@/pages/admin/schedule/ScheduleListPage';
import { SettingsPage } from '@/pages/admin/settings/SettingsPage';
import { TeamListPage } from '@/pages/admin/teams/TeamListPage';
import { TicketCreatePage } from '@/pages/admin/tickets/TicketCreatePage';
import { TicketDetailPage } from '@/pages/admin/tickets/TicketDetailPage';
import { TicketListPage } from '@/pages/admin/tickets/TicketListPage';
import { VehicleListPage } from '@/pages/admin/vehicles/VehicleListPage';
import { LoginPage } from '@/pages/auth/LoginPage';
import { RegisterPage } from '@/pages/auth/RegisterPage';
import { MyTicketsPage } from '@/pages/technician/MyTicketsPage';
import { TechnicianProfilePage } from '@/pages/technician/TechnicianProfilePage';
import { TechnicianSchedulePage } from '@/pages/technician/TechnicianSchedulePage';
import { TicketExecutionPage } from '@/pages/technician/TicketExecutionPage';
import { UserRole } from '@/types';

const ADMIN_ROLES = [UserRole.ADMIN, UserRole.MANAGER, UserRole.DISPATCHER];

function getDefaultRouteForRole(role?: UserRole): string {
  if (role === UserRole.TECHNICIAN) {
    return '/technician/tickets';
  }
  return '/admin/dashboard';
}

export function ProtectedRoute({ allowedRoles }: { allowedRoles?: UserRole[] }) {
  const { isAuthenticated, isLoading, user } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return <PageLoading message="Verificando autenticação..." />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (allowedRoles && user && !allowedRoles.includes(user.role)) {
    return <Navigate to={getDefaultRouteForRole(user.role)} replace />;
  }

  return <Outlet />;
}

function PublicRoute() {
  const { isAuthenticated, isLoading, user } = useAuth();

  if (isLoading) {
    return <PageLoading />;
  }

  if (isAuthenticated) {
    return <Navigate to={getDefaultRouteForRole(user?.role)} replace />;
  }

  return <Outlet />;
}

function RootRedirect() {
  const { isAuthenticated, isLoading, user } = useAuth();

  if (isLoading) {
    return <PageLoading />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return <Navigate to={getDefaultRouteForRole(user?.role)} replace />;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<RootRedirect />} />

      {/* Public Auth Routes */}
      <Route element={<PublicRoute />}>
        <Route element={<AuthLayout />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
        </Route>
      </Route>

      {/* Protected Admin Routes */}
      <Route element={<ProtectedRoute allowedRoles={ADMIN_ROLES} />}>
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<Navigate to="/admin/dashboard" replace />} />
          <Route path="dashboard" element={<DashboardPage />} />
          <Route path="tickets" element={<TicketListPage />} />
          <Route path="tickets/new" element={<TicketCreatePage />} />
          <Route path="tickets/:id" element={<TicketDetailPage />} />
          <Route path="customers" element={<CustomerListPage />} />
          <Route path="customers/new" element={<CustomerCreatePage />} />
          <Route path="teams" element={<TeamListPage />} />
          <Route path="vehicles" element={<VehicleListPage />} />
          <Route path="schedule" element={<ScheduleListPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route element={<ProtectedRoute allowedRoles={[UserRole.ADMIN, UserRole.MANAGER]} />}>
            <Route path="administration" element={<AdminPanelPage />} />
          </Route>
        </Route>
      </Route>

      {/* Protected Technician Routes */}
      <Route element={<ProtectedRoute allowedRoles={[UserRole.TECHNICIAN]} />}>
        <Route path="/technician" element={<TechnicianLayout />}>
          <Route index element={<Navigate to="/technician/tickets" replace />} />
          <Route path="tickets" element={<MyTicketsPage />} />
          <Route path="tickets/new" element={<TicketCreatePage />} />
          <Route path="tickets/:id" element={<TicketExecutionPage />} />
          <Route path="schedule" element={<TechnicianSchedulePage />} />
          <Route path="profile" element={<TechnicianProfilePage />} />
        </Route>
      </Route>

      {/* Fallback */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
