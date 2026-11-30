"""
Views, filters, and lifecycle actions for ServiceOrder management.
"""
import django_filters
from django.utils import timezone
from drf_spectacular.utils import extend_schema, extend_schema_view
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response

from apps.core.exceptions import BusinessRuleException
from apps.core.media_utils import build_protected_media_url
from apps.core.permissions import (
    IsActiveOrganizationMember,
    IsManager,
    IsOwnerOrManager,
    IsSameOrganization,
)
from apps.core.views import TenantViewSetMixin
from apps.scheduling.models import Schedule
from apps.teams.models import TeamMember
from apps.tickets.models import Ticket, TicketHistory

from .models import ServiceOrder, ServiceOrderPhoto
from .serializers import (
    ServiceOrderCompleteSerializer,
    ServiceOrderPhotoSerializer,
    ServiceOrderPhotoUploadSerializer,
    ServiceOrderSerializer,
)


class IsServiceOrderParticipantOrManager(IsOwnerOrManager):
    """Allow managers/admins, the OS technician, or the ticket's assigned technician/team."""

    def has_object_permission(self, request, view, obj):
        if super().has_object_permission(request, view, obj):
            return True
        user = request.user
        ticket = getattr(obj, 'ticket', None)
        if ticket is None:
            return False
        if ticket.assigned_technician_id == user.id or ticket.created_by_id == user.id:
            return True
        if ticket.assigned_team_id:
            return TeamMember.all_objects.filter(
                team_id=ticket.assigned_team_id,
                user_id=user.id,
                is_deleted=False,
            ).exists()
        return False


class ServiceOrderFilter(django_filters.FilterSet):
    """FilterSet for service orders."""

    started_after = django_filters.DateTimeFilter(field_name='started_at', lookup_expr='gte')
    completed_after = django_filters.DateTimeFilter(field_name='completed_at', lookup_expr='gte')
    order_number = django_filters.CharFilter(field_name='order_number', lookup_expr='icontains')

    class Meta:
        model = ServiceOrder
        fields = ['status', 'ticket', 'schedule', 'technician', 'customer_signature', 'order_number']


@extend_schema_view(
    list=extend_schema(tags=['Service Orders'], summary='Listar ordens de serviço'),
    retrieve=extend_schema(tags=['Service Orders'], summary='Detalhar ordem de serviço'),
    create=extend_schema(tags=['Service Orders'], summary='Criar ordem de serviço'),
    update=extend_schema(tags=['Service Orders'], summary='Atualizar ordem de serviço'),
    partial_update=extend_schema(tags=['Service Orders'], summary='Atualizar parcialmente ordem de serviço'),
    destroy=extend_schema(tags=['Service Orders'], summary='Remover ordem de serviço (soft delete)'),
)
class ServiceOrderViewSet(TenantViewSetMixin, viewsets.ModelViewSet):
    """CRUD and field-execution ViewSet for Service Orders."""

    queryset = ServiceOrder.objects.select_related(
        'organization',
        'ticket',
        'ticket__customer',
        'schedule',
        'technician',
    ).prefetch_related('photo_files').all()
    serializer_class = ServiceOrderSerializer
    filterset_class = ServiceOrderFilter
    search_fields = [
        'order_number',
        'ticket__protocol',
        'ticket__customer__name',
        'diagnosis',
        'solution',
        'materials_used',
    ]
    ordering_fields = ['created_at', 'started_at', 'completed_at', 'status']

    def get_permissions(self):
        if self.action == 'destroy':
            return [IsActiveOrganizationMember(), IsSameOrganization(), IsManager()]
        if self.action in (
            'update',
            'partial_update',
            'start',
            'complete',
            'cancel',
            'upload_photo',
            'delete_photo',
        ):
            return [
                IsActiveOrganizationMember(),
                IsSameOrganization(),
                IsServiceOrderParticipantOrManager(),
            ]
        return [IsActiveOrganizationMember(), IsSameOrganization()]

    def perform_create(self, serializer):
        extra = {}
        if 'technician' not in serializer.validated_data:
            extra['technician'] = self.request.user
        user = self.request.user
        explicit_org = serializer.validated_data.get('organization')
        if explicit_org is not None and user.is_superuser:
            serializer.save(**extra)
            return
        org = self.get_organization()
        serializer.save(organization=org, **extra)

    @extend_schema(
        tags=['Service Orders'],
        summary='Iniciar execução da ordem de serviço',
        request=None,
        responses={200: ServiceOrderSerializer},
    )
    @action(detail=True, methods=['post'], url_path='start')
    def start(self, request, pk=None):
        service_order = self.get_object()
        if service_order.status != ServiceOrder.Status.PENDING:
            raise BusinessRuleException(
                f'Somente OS pendentes podem ser iniciadas (status atual: {service_order.status}).'
            )

        now = timezone.now()
        service_order.status = ServiceOrder.Status.IN_PROGRESS
        if service_order.started_at is None:
            service_order.started_at = now
        service_order.save(update_fields=['status', 'started_at', 'updated_at'])

        if service_order.schedule and service_order.schedule.status in (
            Schedule.Status.SCHEDULED,
            Schedule.Status.CONFIRMED,
        ):
            service_order.schedule.status = Schedule.Status.IN_PROGRESS
            service_order.schedule.save(update_fields=['status', 'updated_at'])

        ticket = service_order.ticket
        if ticket.status in (Ticket.Status.OPEN, Ticket.Status.TRIAGE, Ticket.Status.SCHEDULED):
            old_status = ticket.status
            ticket.status = Ticket.Status.IN_PROGRESS
            ticket.save(update_fields=['status', 'updated_at'])
            TicketHistory.objects.create(
                organization=ticket.organization,
                ticket=ticket,
                changed_by=request.user,
                field_changed='status',
                old_value=old_status,
                new_value=ticket.status,
                notes=f'OS {service_order.order_number} iniciada.',
            )

        return Response(ServiceOrderSerializer(service_order, context={'request': request}).data)

    @extend_schema(
        tags=['Service Orders'],
        summary='Concluir ordem de serviço',
        request=ServiceOrderCompleteSerializer,
        responses={200: ServiceOrderSerializer},
    )
    @action(detail=True, methods=['post'], url_path='complete')
    def complete(self, request, pk=None):
        service_order = self.get_object()
        if service_order.status not in (
            ServiceOrder.Status.PENDING,
            ServiceOrder.Status.IN_PROGRESS,
        ):
            raise BusinessRuleException(
                f'Não é possível concluir OS com status {service_order.status}.'
            )

        serializer = ServiceOrderCompleteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        now = timezone.now()
        for field in (
            'diagnosis',
            'solution',
            'materials_used',
            'customer_signature',
            'customer_signer_name',
            'photos',
        ):
            if field in data:
                setattr(service_order, field, data[field])

        if service_order.started_at is None:
            service_order.started_at = now
        service_order.completed_at = now
        service_order.status = ServiceOrder.Status.COMPLETED
        service_order.save()

        if service_order.schedule and service_order.schedule.status in Schedule.ACTIVE_STATUSES:
            service_order.schedule.status = Schedule.Status.COMPLETED
            service_order.schedule.save(update_fields=['status', 'updated_at'])

        ticket = service_order.ticket
        if ticket.status == Ticket.Status.IN_PROGRESS:
            old_status = ticket.status
            ticket.status = Ticket.Status.WAITING_VALIDATION
            ticket.save(update_fields=['status', 'updated_at'])
            TicketHistory.objects.create(
                organization=ticket.organization,
                ticket=ticket,
                changed_by=request.user,
                field_changed='status',
                old_value=old_status,
                new_value=ticket.status,
                notes=f'OS {service_order.order_number} concluída pelo técnico.',
            )

        return Response(ServiceOrderSerializer(service_order, context={'request': request}).data)

    @extend_schema(
        tags=['Service Orders'],
        summary='Cancelar ordem de serviço',
        request=None,
        responses={200: ServiceOrderSerializer},
    )
    @action(detail=True, methods=['post'], url_path='cancel')
    def cancel(self, request, pk=None):
        service_order = self.get_object()
        if service_order.status == ServiceOrder.Status.COMPLETED:
            raise BusinessRuleException('Não é possível cancelar uma OS já concluída.')
        service_order.status = ServiceOrder.Status.CANCELLED
        service_order.save(update_fields=['status', 'updated_at'])
        return Response(ServiceOrderSerializer(service_order, context={'request': request}).data)

    @extend_schema(
        tags=['Service Orders'],
        summary='Enviar foto de comprovação da ordem de serviço',
        request=ServiceOrderPhotoUploadSerializer,
        responses={201: ServiceOrderPhotoSerializer},
    )
    @action(
        detail=True,
        methods=['post'],
        url_path='upload-photo',
        parser_classes=[MultiPartParser, FormParser],
    )
    def upload_photo(self, request, pk=None):
        service_order = self.get_object()
        upload_serializer = ServiceOrderPhotoUploadSerializer(data=request.data)
        upload_serializer.is_valid(raise_exception=True)

        photo = ServiceOrderPhoto.objects.create(
            organization=service_order.organization,
            service_order=service_order,
            image=upload_serializer.validated_data['image'],
            caption=upload_serializer.validated_data.get('caption', ''),
            uploaded_by=request.user,
        )

        photo_url = build_protected_media_url(request, photo.image)
        photos_list = list(service_order.photos or [])
        photos_list.append({'id': str(photo.id), 'url': photo_url, 'caption': photo.caption})
        service_order.photos = photos_list
        service_order.save(update_fields=['photos', 'updated_at'])

        return Response(
            ServiceOrderPhotoSerializer(photo, context={'request': request}).data,
            status=status.HTTP_201_CREATED,
        )

    @extend_schema(
        tags=['Service Orders'],
        summary='Remover foto da ordem de serviço',
        responses={204: None},
    )
    @action(
        detail=True,
        methods=['delete'],
        url_path=r'photos/(?P<photo_id>[^/.]+)',
    )
    def delete_photo(self, request, pk=None, photo_id=None):
        service_order = self.get_object()
        photo = service_order.photo_files.filter(id=photo_id).first()
        if photo is None:
            return Response(
                {'detail': 'Foto não encontrada nesta ordem de serviço.'},
                status=status.HTTP_404_NOT_FOUND,
            )
        photo.delete()
        photos_list = [
            item for item in (service_order.photos or [])
            if str(item.get('id')) != str(photo_id)
        ]
        service_order.photos = photos_list
        service_order.save(update_fields=['photos', 'updated_at'])
        return Response(status=status.HTTP_204_NO_CONTENT)
