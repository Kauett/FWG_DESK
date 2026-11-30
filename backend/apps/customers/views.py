"""
Views and filters for Customer management.
"""
import django_filters
from drf_spectacular.utils import extend_schema, extend_schema_view
from rest_framework import viewsets

from apps.core.permissions import (
    IsActiveOrganizationMember,
    IsAdminOrManagerOrReadOnly,
    IsSameOrganization,
)
from apps.core.views import TenantViewSetMixin

from .models import Customer
from .serializers import CustomerSerializer


class CustomerFilter(django_filters.FilterSet):
    """FilterSet for querying customers by location, status, and document."""

    name = django_filters.CharFilter(field_name='name', lookup_expr='icontains')
    trade_name = django_filters.CharFilter(field_name='trade_name', lookup_expr='icontains')
    cnpj = django_filters.CharFilter(field_name='cnpj', lookup_expr='icontains')
    city = django_filters.CharFilter(field_name='city', lookup_expr='icontains')
    state = django_filters.CharFilter(field_name='state', lookup_expr='iexact')

    class Meta:
        model = Customer
        fields = ['name', 'trade_name', 'cnpj', 'city', 'state', 'is_active']


@extend_schema_view(
    list=extend_schema(tags=['Customers'], summary='Listar clientes'),
    retrieve=extend_schema(tags=['Customers'], summary='Detalhar cliente'),
    create=extend_schema(tags=['Customers'], summary='Cadastrar cliente'),
    update=extend_schema(tags=['Customers'], summary='Atualizar cliente'),
    partial_update=extend_schema(tags=['Customers'], summary='Atualizar parcialmente cliente'),
    destroy=extend_schema(tags=['Customers'], summary='Remover cliente (soft delete)'),
)
class CustomerViewSet(TenantViewSetMixin, viewsets.ModelViewSet):
    """CRUD ViewSet for tenant-scoped customers."""

    queryset = Customer.objects.select_related('organization').all()
    serializer_class = CustomerSerializer
    permission_classes = [
        IsActiveOrganizationMember,
        IsSameOrganization,
        IsAdminOrManagerOrReadOnly,
    ]
    filterset_class = CustomerFilter
    search_fields = ['name', 'trade_name', 'cnpj', 'email', 'contact_name', 'city']
    ordering_fields = ['name', 'trade_name', 'city', 'state', 'created_at']
