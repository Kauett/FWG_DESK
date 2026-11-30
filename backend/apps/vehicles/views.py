"""
Views and filters for Vehicle fleet management.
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

from .models import Vehicle
from .serializers import VehicleSerializer


class VehicleFilter(django_filters.FilterSet):
    """FilterSet for fleet vehicles."""

    plate = django_filters.CharFilter(field_name='plate', lookup_expr='icontains')
    brand = django_filters.CharFilter(field_name='brand', lookup_expr='icontains')
    model = django_filters.CharFilter(field_name='model', lookup_expr='icontains')

    class Meta:
        model = Vehicle
        fields = ['is_available', 'team', 'brand', 'year', 'plate']


@extend_schema_view(
    list=extend_schema(tags=['Vehicles'], summary='Listar veículos'),
    retrieve=extend_schema(tags=['Vehicles'], summary='Detalhar veículo'),
    create=extend_schema(tags=['Vehicles'], summary='Cadastrar veículo'),
    update=extend_schema(tags=['Vehicles'], summary='Atualizar veículo'),
    partial_update=extend_schema(tags=['Vehicles'], summary='Atualizar parcialmente veículo'),
    destroy=extend_schema(tags=['Vehicles'], summary='Remover veículo (soft delete)'),
)
class VehicleViewSet(TenantViewSetMixin, viewsets.ModelViewSet):
    """CRUD ViewSet for fleet vehicles."""

    queryset = Vehicle.objects.select_related('team', 'organization').all()
    serializer_class = VehicleSerializer
    permission_classes = [
        IsActiveOrganizationMember,
        IsSameOrganization,
        IsAdminOrManagerOrReadOnly,
    ]
    filterset_class = VehicleFilter
    search_fields = ['plate', 'model', 'brand', 'color']
    ordering_fields = ['plate', 'brand', 'model', 'year', 'created_at']
