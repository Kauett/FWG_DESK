"""
Role-based access control (RBAC) and multi-tenant object permissions.
"""
from rest_framework.permissions import SAFE_METHODS, BasePermission


def _is_authenticated_active(user) -> bool:
    return bool(
        user
        and user.is_authenticated
        and getattr(user, 'is_active', False)
        and not getattr(user, 'is_deleted', False)
    )


class IsAdmin(BasePermission):
    """Allow access only to platform superusers or organization admins."""

    message = 'Acesso restrito a administradores.'

    def has_permission(self, request, view):
        user = request.user
        return _is_authenticated_active(user) and (
            user.is_superuser or getattr(user, 'role', None) == 'admin'
        )


class IsManager(BasePermission):
    """Allow access to managers, admins, and platform superusers."""

    message = 'Acesso restrito a gerentes ou administradores.'

    def has_permission(self, request, view):
        user = request.user
        return _is_authenticated_active(user) and (
            user.is_superuser or getattr(user, 'role', None) in ('admin', 'manager')
        )


class IsAdminOrManager(IsManager):
    """Explicit alias for IsManager."""


class IsTechnician(BasePermission):
    """Allow access to technicians (and superusers)."""

    message = 'Acesso restrito a técnicos.'

    def has_permission(self, request, view):
        user = request.user
        return _is_authenticated_active(user) and (
            user.is_superuser or getattr(user, 'role', None) == 'technician'
        )


class IsActiveOrganizationMember(BasePermission):
    """Ensure the authenticated user belongs to an active organization (or is superuser)."""

    message = 'Usuário precisa estar vinculado a uma organização ativa.'

    def has_permission(self, request, view):
        user = request.user
        if not _is_authenticated_active(user):
            return False
        if user.is_superuser:
            return True
        org = getattr(user, 'organization', None)
        return bool(org is not None and org.is_active and not org.is_deleted)


class IsSameOrganization(BasePermission):
    """Object-level permission enforcing tenant isolation."""

    message = 'Você não tem permissão para acessar recursos de outra organização.'

    def has_object_permission(self, request, view, obj):
        user = request.user
        if not _is_authenticated_active(user):
            return False
        if user.is_superuser:
            return True
        user_org_id = getattr(user, 'organization_id', None)
        if user_org_id is None:
            return False
        if hasattr(obj, 'organization_id'):
            return obj.organization_id == user_org_id
        return getattr(obj, 'id', None) == user_org_id


class IsAdminOrManagerOrReadOnly(BasePermission):
    """Allow read-only operations for all org members; restrict writes to admin/manager."""

    message = 'Apenas administradores ou gerentes podem modificar este recurso.'

    def has_permission(self, request, view):
        user = request.user
        if not _is_authenticated_active(user):
            return False
        if request.method in SAFE_METHODS:
            return True
        return user.is_superuser or getattr(user, 'role', None) in ('admin', 'manager')


class IsOwnerOrManager(BasePermission):
    """Allow object access to admins/managers or the owning user/technician."""

    message = 'Você só pode gerenciar seus próprios registros.'

    def has_object_permission(self, request, view, obj):
        user = request.user
        if not _is_authenticated_active(user):
            return False
        if user.is_superuser or getattr(user, 'role', None) in ('admin', 'manager'):
            return True
        owner_fields = (
            'user_id',
            'technician_id',
            'assigned_technician_id',
            'recipient_id',
            'created_by_id',
        )
        return any(getattr(obj, field, None) == user.id for field in owner_fields)


class IsTicketParticipantOrManager(BasePermission):
    """Allow managers/admins full access; restrict technicians to assigned/created/team tickets."""

    message = 'Você só pode modificar chamados atribuídos a você ou à sua equipe.'

    def has_object_permission(self, request, view, obj):
        user = request.user
        if not _is_authenticated_active(user):
            return False
        if user.is_superuser or getattr(user, 'role', None) in ('admin', 'manager'):
            return True
        if request.method in SAFE_METHODS:
            return True
        if getattr(obj, 'assigned_technician_id', None) == user.id:
            return True
        if getattr(obj, 'created_by_id', None) == user.id:
            return True
        team_id = getattr(obj, 'assigned_team_id', None)
        if team_id:
            from apps.teams.models import TeamMember

            if TeamMember.all_objects.filter(
                team_id=team_id, user_id=user.id, is_deleted=False
            ).exists():
                return True
        return False
