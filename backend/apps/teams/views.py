"""
Views for Team and TeamMember management.
"""
from drf_spectacular.utils import extend_schema, extend_schema_view
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.core.permissions import (
    IsActiveOrganizationMember,
    IsAdminOrManagerOrReadOnly,
    IsManager,
    IsSameOrganization,
)
from apps.core.views import TenantViewSetMixin

from .models import Team, TeamMember
from .serializers import TeamMemberActionSerializer, TeamMemberSerializer, TeamSerializer


@extend_schema_view(
    list=extend_schema(tags=['Teams'], summary='Listar equipes'),
    retrieve=extend_schema(tags=['Teams'], summary='Detalhar equipe'),
    create=extend_schema(tags=['Teams'], summary='Criar equipe'),
    update=extend_schema(tags=['Teams'], summary='Atualizar equipe'),
    partial_update=extend_schema(tags=['Teams'], summary='Atualizar parcialmente equipe'),
    destroy=extend_schema(tags=['Teams'], summary='Remover equipe (soft delete)'),
)
class TeamViewSet(TenantViewSetMixin, viewsets.ModelViewSet):
    """CRUD ViewSet for technical teams."""

    queryset = Team.objects.select_related('organization').prefetch_related('members__user', 'vehicles').all()
    serializer_class = TeamSerializer
    permission_classes = [
        IsActiveOrganizationMember,
        IsSameOrganization,
        IsAdminOrManagerOrReadOnly,
    ]
    filterset_fields = ['is_active', 'region']
    search_fields = ['name', 'region', 'description']
    ordering_fields = ['name', 'region', 'created_at']

    @extend_schema(
        tags=['Teams'],
        summary='Adicionar membro à equipe',
        request=TeamMemberActionSerializer,
        responses={201: TeamMemberSerializer},
    )
    @action(
        detail=True,
        methods=['post'],
        url_path='add-member',
        permission_classes=[IsActiveOrganizationMember, IsSameOrganization, IsManager],
    )
    def add_member(self, request, pk=None):
        team = self.get_object()
        action_serializer = TeamMemberActionSerializer(data=request.data)
        action_serializer.is_valid(raise_exception=True)

        member_serializer = TeamMemberSerializer(
            data={
                'team': team.id,
                'user': action_serializer.validated_data['user'].id,
                'is_leader': action_serializer.validated_data.get('is_leader', False),
            },
            context={'request': request},
        )
        member_serializer.is_valid(raise_exception=True)
        member = member_serializer.save(organization=team.organization)
        return Response(
            TeamMemberSerializer(member, context={'request': request}).data,
            status=status.HTTP_201_CREATED,
        )

    @extend_schema(
        tags=['Teams'],
        summary='Remover membro da equipe',
        request=TeamMemberActionSerializer,
        responses={204: None},
    )
    @action(
        detail=True,
        methods=['post'],
        url_path='remove-member',
        permission_classes=[IsActiveOrganizationMember, IsSameOrganization, IsManager],
    )
    def remove_member(self, request, pk=None):
        team = self.get_object()
        action_serializer = TeamMemberActionSerializer(data=request.data)
        action_serializer.is_valid(raise_exception=True)

        user = action_serializer.validated_data['user']
        member = TeamMember.objects.filter(team=team, user=user).first()
        if member is None:
            return Response(
                {'detail': 'Usuário não é membro desta equipe.'},
                status=status.HTTP_404_NOT_FOUND,
            )
        member.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


@extend_schema_view(
    list=extend_schema(tags=['Teams'], summary='Listar membros de equipes'),
    retrieve=extend_schema(tags=['Teams'], summary='Detalhar membro de equipe'),
    create=extend_schema(tags=['Teams'], summary='Vincular membro à equipe'),
    update=extend_schema(tags=['Teams'], summary='Atualizar membro de equipe'),
    partial_update=extend_schema(tags=['Teams'], summary='Atualizar parcialmente membro de equipe'),
    destroy=extend_schema(tags=['Teams'], summary='Remover membro de equipe (soft delete)'),
)
class TeamMemberViewSet(TenantViewSetMixin, viewsets.ModelViewSet):
    """CRUD ViewSet for team memberships."""

    queryset = TeamMember.objects.select_related('team', 'user', 'organization').all()
    serializer_class = TeamMemberSerializer
    permission_classes = [
        IsActiveOrganizationMember,
        IsSameOrganization,
        IsAdminOrManagerOrReadOnly,
    ]
    filterset_fields = ['team', 'user', 'is_leader']
    search_fields = ['team__name', 'user__first_name', 'user__last_name', 'user__email']
    ordering_fields = ['is_leader', 'created_at']
