import * as React from 'react';
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { PageLoading } from '@/components/ui/loading';
import { useAuth } from '@/hooks/useAuth';
import { AdminLayout } from '@/layouts/AdminLayout';
import { AuthLayout } from '@/layouts/AuthLayout';
import { TechnicianLayout } from '@/layouts/TechnicianLayout';
import { UserRole } from '@/types';

const LoginPage = React.lazy(() =>
  import('@/pages/auth/LoginPage').then((m) => ({ default: m.LoginPage })),
);
const RegisterPage = React.lazy(() =>
  import('@/pages/auth/RegisterPage').then((m) => ({ default: m.RegisterPage })),
);

const DashboardPage = React.lazy(() =>
  import('@/pages/admin/DashboardPage').then((m) => ({ default: m.DashboardPage })),
);
const AdminPanelPage = React.lazy(() =>
  import('@/pages/admin/AdminPanelPage').then((m) => ({ default: m.AdminPanelPage })),
);
const CustomerCreatePage = React.lazy(() =>
  import('@/pages/admin/customers/CustomerCreatePage').then((m) => ({
    default: m.CustomerCreatePage,
  })),
);
const CustomerListPage = React.lazy(() =>
  import('@/pages/admin/customers/CustomerListPage').then((m) => ({
    default: m.CustomerListPage,
  })),
);
const ScheduleListPage = React.lazy(() =>
  import('@/pages/admin/schedule/ScheduleListPage').then((m) => ({
    default: m.ScheduleListPage,
  })),
);
const SettingsPage = React.lazy(() =>
  import('@/pages/admin/settings/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);
const TeamListPage = React.lazy(() =>
  import('@/pages/admin/teams/TeamListPage').then((m) => ({ default: m.TeamListPage })),
);
const TicketCreatePage = React.lazy(() =>
  import('@/pages/admin/tickets/TicketCreatePage').then((m) => ({
    default: m.TicketCreatePage,
  })),
);
const TicketDetailPage = React.lazy(() =>
  import('@/pages/admin/tickets/TicketDetailPage').then((m) => ({
    default: m.TicketDetailPage,
  })),
);
const TicketListPage = React.lazy(() =>
  import('@/pages/admin/tickets/TicketListPage').then((m) => ({ default: m.TicketListPage })),
);
const VehicleListPage = React.lazy(() =>
  import('@/pages/admin/vehicles/VehicleListPage').then((m) => ({
    default: m.VehicleListPage,
  })),
);

const MyTicketsPage = React.lazy(() =>
  import('@/pages/technician/MyTicketsPage').then((m) => ({ default: m.MyTicketsPage })),
);
const TechnicianProfilePage = React.lazy(() =>
  import('@/pages/technician/TechnicianProfilePage').then((m) => ({
    default: m.TechnicianProfilePage,
  })),
);
const TechnicianSchedulePage = React.lazy(() =>
  import('@/pages/technician/TechnicianSchedulePage').then((m) => ({
    default: m.TechnicianSchedulePage,
  })),
);
const TicketExecutionPage = React.lazy(() =>
  import('@/pages/technician/TicketExecutionPage').then((m) => ({
    default: m.TicketExecutionPage,
  })),
);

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
    <React.Suspense fallback={<PageLoading message="Carregando página..." />}>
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
    </React.Suspense>
  );
}
