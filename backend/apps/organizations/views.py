"""
Views for Organization CRUD and current tenant endpoint.
"""
from drf_spectacular.utils import extend_schema, extend_schema_view
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.core.permissions import IsAdmin, IsSameOrganization

from .models import Organization
from .serializers import OrganizationSerializer


@extend_schema_view(
    list=extend_schema(tags=['Organizations'], summary='Listar organizações'),
    retrieve=extend_schema(tags=['Organizations'], summary='Detalhar organização'),
    create=extend_schema(tags=['Organizations'], summary='Criar organização'),
    update=extend_schema(tags=['Organizations'], summary='Atualizar organização'),
    partial_update=extend_schema(tags=['Organizations'], summary='Atualizar parcialmente organização'),
    destroy=extend_schema(tags=['Organizations'], summary='Remover organização (soft delete)'),
)
class OrganizationViewSet(viewsets.ModelViewSet):
    """ViewSet for managing tenant organizations."""

    queryset = Organization.objects.all()
    serializer_class = OrganizationSerializer
    filterset_fields = ['is_active']
    search_fields = ['name', 'slug', 'cnpj', 'email']
    ordering_fields = ['name', 'created_at', 'updated_at']

    def get_permissions(self):
        if self.action in ('create', 'destroy'):
            return [IsAdmin()]
        if self.action in ('update', 'partial_update'):
            return [IsAdmin(), IsSameOrganization()]
        return [IsAuthenticated(), IsSameOrganization()]

    def get_queryset(self):
        user = self.request.user
        if not user or not user.is_authenticated:
            return Organization.objects.none()
        if user.is_superuser:
            return Organization.objects.all()
        if user.organization_id:
            return Organization.objects.filter(id=user.organization_id)
        return Organization.objects.none()

    def perform_destroy(self, instance):
        instance.delete()

    @extend_schema(
        tags=['Organizations'],
        summary='Obter ou atualizar a organização atual do usuário autenticado',
        responses={200: OrganizationSerializer},
    )
    @action(detail=False, methods=['get', 'patch'], url_path='current')
    def current(self, request):
        """Return or partially update the authenticated user's organization."""
        organization = getattr(request.user, 'organization', None)
        if organization is None:
            return Response(
                {'detail': 'Usuário não está vinculado a nenhuma organização.'},
                status=status.HTTP_404_NOT_FOUND,
            )

        if request.method == 'PATCH':
            if not (request.user.is_superuser or request.user.role == 'admin'):
                return Response(
                    {'detail': 'Apenas administradores podem atualizar a organização.'},
                    status=status.HTTP_403_FORBIDDEN,
                )
            serializer = self.get_serializer(organization, data=request.data, partial=True)
            serializer.is_valid(raise_exception=True)
            serializer.save()
            return Response(serializer.data)

        serializer = self.get_serializer(organization)
        return Response(serializer.data)
