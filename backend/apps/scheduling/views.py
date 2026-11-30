"""
Views and filters for Schedule management with conflict checking and ticket sync.
"""
import uuid

import django_filters
from django.utils.dateparse import parse_datetime
from drf_spectacular.utils import OpenApiParameter, extend_schema, extend_schema_view
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.core.permissions import (
    IsActiveOrganizationMember,
    IsAdminOrManagerOrReadOnly,
    IsSameOrganization,
)
from apps.core.views import TenantViewSetMixin
from apps.tickets.models import Ticket, TicketHistory

from .models import Schedule
from .serializers import ScheduleConflictCheckSerializer, ScheduleSerializer


class ScheduleFilter(django_filters.FilterSet):
    """FilterSet for querying schedules by date range, resource, and status."""

    start_after = django_filters.DateTimeFilter(field_name='start_datetime', lookup_expr='gte')
    start_before = django_filters.DateTimeFilter(field_name='start_datetime', lookup_expr='lte')
    end_after = django_filters.DateTimeFilter(field_name='end_datetime', lookup_expr='gte')
    end_before = django_filters.DateTimeFilter(field_name='end_datetime', lookup_expr='lte')
    date = django_filters.DateFilter(field_name='start_datetime', lookup_expr='date')
    technician_id = django_filters.UUIDFilter(field_name='technician_id')

    class Meta:
        model = Schedule
        fields = ['ticket', 'team', 'technician', 'vehicle', 'status', 'date']


@extend_schema_view(
    list=extend_schema(tags=['Scheduling'], summary='Listar agendamentos'),
    retrieve=extend_schema(tags=['Scheduling'], summary='Detalhar agendamento'),
    create=extend_schema(tags=['Scheduling'], summary='Criar agendamento (com validação de conflitos)'),
    update=extend_schema(tags=['Scheduling'], summary='Atualizar agendamento'),
    partial_update=extend_schema(tags=['Scheduling'], summary='Atualizar parcialmente agendamento'),
    destroy=extend_schema(tags=['Scheduling'], summary='Remover agendamento (soft delete)'),
)
class ScheduleViewSet(TenantViewSetMixin, viewsets.ModelViewSet):
    """CRUD ViewSet for field schedules with overlap conflict validation."""

    queryset = Schedule.objects.select_related(
        'organization',
        'ticket',
        'ticket__customer',
        'team',
        'technician',
        'vehicle',
    ).all()
    serializer_class = ScheduleSerializer
    permission_classes = [
        IsActiveOrganizationMember,
        IsSameOrganization,
        IsAdminOrManagerOrReadOnly,
    ]
    filterset_class = ScheduleFilter
    search_fields = [
        'ticket__protocol',
        'ticket__customer__name',
        'technician__first_name',
        'technician__last_name',
        'vehicle__plate',
        'notes',
    ]
    ordering_fields = ['start_datetime', 'end_datetime', 'status', 'created_at']

    def perform_create(self, serializer):
        super().perform_create(serializer)
        schedule = serializer.instance
        ticket = schedule.ticket
        if schedule.status in Schedule.ACTIVE_STATUSES and ticket.status in (
            Ticket.Status.OPEN,
            Ticket.Status.TRIAGE,
        ):
            old_status = ticket.status
            ticket.status = Ticket.Status.SCHEDULED
            update_fields = ['status', 'updated_at']
            if not ticket.assigned_technician_id:
                ticket.assigned_technician = schedule.technician
                update_fields.append('assigned_technician')
            if not ticket.assigned_team_id and schedule.team_id:
                ticket.assigned_team = schedule.team
                update_fields.append('assigned_team')
            ticket.save(update_fields=update_fields)

            TicketHistory.objects.create(
                organization=ticket.organization,
                ticket=ticket,
                changed_by=self.request.user if self.request.user.is_authenticated else None,
                field_changed='status',
                old_value=old_status,
                new_value=ticket.status,
                notes=f'Agendado para {schedule.start_datetime:%d/%m/%Y %H:%M}.',
            )

    @extend_schema(
        tags=['Scheduling'],
        summary='Verificar conflitos de agenda para técnico ou veículo',
        parameters=[
            OpenApiParameter(name='start_datetime', required=True, type=str),
            OpenApiParameter(name='end_datetime', required=True, type=str),
            OpenApiParameter(name='technician', required=False, type=str),
            OpenApiParameter(name='vehicle', required=False, type=str),
            OpenApiParameter(name='exclude_id', required=False, type=str),
        ],
        responses={200: ScheduleConflictCheckSerializer},
    )
    @action(detail=False, methods=['get'], url_path='check-conflicts')
    def check_conflicts(self, request):
        start_raw = request.query_params.get('start_datetime')
        end_raw = request.query_params.get('end_datetime')
        if not start_raw or not end_raw:
            return Response(
                {'detail': 'Parâmetros start_datetime e end_datetime são obrigatórios.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        start_dt = parse_datetime(start_raw)
        end_dt = parse_datetime(end_raw)
        if not start_dt or not end_dt or end_dt <= start_dt:
            return Response(
                {'detail': 'Intervalo de datas inválido.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        tech_id = request.query_params.get('technician') or None
        vehicle_id = request.query_params.get('vehicle') or None
        exclude_id = request.query_params.get('exclude_id') or None

        for param_name, raw_val in (
            ('technician', tech_id),
            ('vehicle', vehicle_id),
            ('exclude_id', exclude_id),
        ):
            if raw_val is not None:
                try:
                    uuid.UUID(str(raw_val))
                except ValueError:
                    return Response(
                        {'detail': f'UUID inválido para o parâmetro {param_name}.'},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

        tech_conflicts, vehicle_conflicts = Schedule.find_conflicts(
            start_datetime=start_dt,
            end_datetime=end_dt,
            technician=tech_id,
            vehicle=vehicle_id,
            organization=self.get_organization(),
            exclude_id=exclude_id,
        )

        return Response(
            {
                'has_conflicts': tech_conflicts.exists() or vehicle_conflicts.exists(),
                'technician_conflicts': ScheduleSerializer(
                    tech_conflicts, many=True, context={'request': request}
                ).data,
                'vehicle_conflicts': ScheduleSerializer(
                    vehicle_conflicts, many=True, context={'request': request}
                ).data,
            }
        )
