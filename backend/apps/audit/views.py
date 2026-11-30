"""
Read-only views and filters for AuditLog inspection by managers/admins.
"""
import django_filters
from drf_spectacular.utils import extend_schema, extend_schema_view
from rest_framework import viewsets

from apps.core.permissions import IsActiveOrganizationMember, IsManager, IsSameOrganization
from apps.core.views import TenantViewSetMixin

from .models import AuditLog
from .serializers import AuditLogSerializer


class AuditLogFilter(django_filters.FilterSet):
    """FilterSet for audit log queries."""

    timestamp_after = django_filters.DateTimeFilter(field_name='timestamp', lookup_expr='gte')
    timestamp_before = django_filters.DateTimeFilter(field_name='timestamp', lookup_expr='lte')
    model_name = django_filters.CharFilter(field_name='model_name', lookup_expr='icontains')

    class Meta:
        model = AuditLog
        fields = ['action', 'model_name', 'user', 'object_id']


@extend_schema_view(
    list=extend_schema(tags=['Audit'], summary='Listar logs de auditoria'),
    retrieve=extend_schema(tags=['Audit'], summary='Detalhar log de auditoria'),
)
class AuditLogViewSet(TenantViewSetMixin, viewsets.ReadOnlyModelViewSet):
    """Read-only ViewSet exposing tenant audit logs to admins and managers."""

    queryset = AuditLog.objects.select_related('organization', 'user').all()
    serializer_class = AuditLogSerializer
    permission_classes = [IsActiveOrganizationMember, IsSameOrganization, IsManager]
    filterset_class = AuditLogFilter
    search_fields = ['model_name', 'object_id', 'user__email', 'ip_address']
    ordering_fields = ['timestamp', 'action', 'model_name']
