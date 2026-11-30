"""
Views for user Notification listing, read marking, and management.
"""
from django.utils import timezone
from drf_spectacular.utils import extend_schema, extend_schema_view, inline_serializer
from rest_framework import serializers, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.core.permissions import IsActiveOrganizationMember, IsManager, IsSameOrganization
from apps.core.views import TenantViewSetMixin

from .models import Notification
from .serializers import NotificationSerializer


@extend_schema_view(
    list=extend_schema(tags=['Notifications'], summary='Listar notificações do usuário'),
    retrieve=extend_schema(tags=['Notifications'], summary='Detalhar notificação'),
    create=extend_schema(tags=['Notifications'], summary='Criar notificação'),
    update=extend_schema(tags=['Notifications'], summary='Atualizar notificação'),
    partial_update=extend_schema(tags=['Notifications'], summary='Atualizar parcialmente notificação'),
    destroy=extend_schema(tags=['Notifications'], summary='Remover notificação (soft delete)'),
)
class NotificationViewSet(TenantViewSetMixin, viewsets.ModelViewSet):
    """ViewSet for notifications scoped to the authenticated user (or all for managers)."""

    queryset = Notification.objects.select_related('organization', 'recipient').all()
    serializer_class = NotificationSerializer
    filterset_fields = ['is_read', 'notification_type', 'channel', 'recipient']
    search_fields = ['title', 'message', 'related_model']
    ordering_fields = ['created_at', 'is_read', 'read_at']

    def get_permissions(self):
        if self.action in ('create', 'destroy'):
            return [IsActiveOrganizationMember(), IsSameOrganization(), IsManager()]
        return [IsActiveOrganizationMember(), IsSameOrganization()]

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        if user.is_superuser or user.role in ('admin', 'manager'):
            if self.action == 'list' and 'recipient' not in self.request.query_params:
                return qs.filter(recipient=user)
            return qs
        return qs.filter(recipient=user)

    @extend_schema(
        tags=['Notifications'],
        summary='Marcar notificação como lida',
        request=None,
        responses={200: NotificationSerializer},
    )
    @action(detail=True, methods=['post'], url_path='mark-read')
    def mark_read(self, request, pk=None):
        notification = self.get_object()
        notification.mark_as_read()
        return Response(self.get_serializer(notification).data)

    @extend_schema(
        tags=['Notifications'],
        summary='Marcar todas as notificações do usuário como lidas',
        request=None,
        responses={
            200: inline_serializer(
                name='MarkAllReadResponse',
                fields={'marked_as_read': serializers.IntegerField()},
            )
        },
    )
    @action(detail=False, methods=['post'], url_path='mark-all-read')
    def mark_all_read(self, request):
        now = timezone.now()
        updated = (
            self.get_queryset()
            .filter(recipient=request.user, is_read=False)
            .update(is_read=True, read_at=now, updated_at=now)
        )
        return Response({'marked_as_read': updated})

    @extend_schema(
        tags=['Notifications'],
        summary='Obter contagem de notificações não lidas',
        responses={
            200: inline_serializer(
                name='UnreadCountResponse',
                fields={'unread_count': serializers.IntegerField()},
            )
        },
    )
    @action(detail=False, methods=['get'], url_path='unread-count')
    def unread_count(self, request):
        count = self.get_queryset().filter(recipient=request.user, is_read=False).count()
        return Response({'unread_count': count})
