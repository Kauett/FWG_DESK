"""
Views, filters, and workflow actions for Ticket and TicketHistory.
"""
import django_filters
from django.contrib.auth import get_user_model
from django.db.models import Q
from django.utils import timezone
from drf_spectacular.utils import extend_schema, extend_schema_view
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.core.exceptions import BusinessRuleException, TenantAccessDeniedException
from apps.core.permissions import (
    IsActiveOrganizationMember,
    IsAdmin,
    IsManager,
    IsSameOrganization,
    IsTicketParticipantOrManager,
)
from apps.core.views import TenantViewSetMixin
from apps.teams.models import Team

from .models import Ticket, TicketHistory
from .serializers import (
    TicketAssignSerializer,
    TicketHistorySerializer,
    TicketSerializer,
    TicketTransitionSerializer,
)

User = get_user_model()


class TicketFilter(django_filters.FilterSet):
    """FilterSet supporting category, type, priority, status, SLA, and date range."""

    created_after = django_filters.DateTimeFilter(field_name='created_at', lookup_expr='gte')
    created_before = django_filters.DateTimeFilter(field_name='created_at', lookup_expr='lte')
    sla_overdue = django_filters.BooleanFilter(method='filter_sla_overdue')
    protocol = django_filters.CharFilter(field_name='protocol', lookup_expr='icontains')
    assigned_to_id = django_filters.UUIDFilter(field_name='assigned_technician_id')
    status = django_filters.CharFilter(method='filter_status')
    priority = django_filters.CharFilter(method='filter_priority')

    class Meta:
        model = Ticket
        fields = [
            'status',
            'priority',
            'category',
            'type',
            'customer',
            'assigned_team',
            'assigned_technician',
            'protocol',
        ]

    def filter_status(self, queryset, name, value):
        if not value:
            return queryset
        norm = str(value).strip().upper()
        status_groups = {
            'OPEN': [Ticket.Status.OPEN],
            'ASSIGNED': [Ticket.Status.TRIAGE, Ticket.Status.SCHEDULED],
            'TRIAGE': [Ticket.Status.TRIAGE],
            'SCHEDULED': [Ticket.Status.SCHEDULED],
            'IN_PROGRESS': [Ticket.Status.IN_PROGRESS],
            'WAITING_PARTS': [Ticket.Status.WAITING_VALIDATION],
            'WAITING_VALIDATION': [Ticket.Status.WAITING_VALIDATION],
            'PAUSED': [Ticket.Status.TRIAGE],
            'COMPLETED': [Ticket.Status.COMPLETED],
            'CANCELLED': [Ticket.Status.CANCELLED],
        }
        return queryset.filter(status__in=status_groups.get(norm, [norm]))

    def filter_priority(self, queryset, name, value):
        if not value:
            return queryset
        norm = str(value).strip().upper()
        if norm == 'URGENT':
            norm = Ticket.Priority.CRITICAL
        return queryset.filter(priority=norm)

    def filter_sla_overdue(self, queryset, name, value):
        now = timezone.now()
        active_q = ~Q(status__in=[Ticket.Status.COMPLETED, Ticket.Status.CANCELLED])
        if value is True:
            return queryset.filter(active_q, sla_deadline__lt=now)
        if value is False:
            return queryset.filter(Q(sla_deadline__gte=now) | Q(sla_deadline__isnull=True) | ~active_q)
        return queryset


@extend_schema_view(
    list=extend_schema(tags=['Tickets'], summary='Listar chamados'),
    retrieve=extend_schema(tags=['Tickets'], summary='Detalhar chamado'),
    create=extend_schema(tags=['Tickets'], summary='Abrir novo chamado'),
    update=extend_schema(tags=['Tickets'], summary='Atualizar chamado'),
    partial_update=extend_schema(tags=['Tickets'], summary='Atualizar parcialmente chamado'),
    destroy=extend_schema(tags=['Tickets'], summary='Remover chamado (soft delete)'),
)
class TicketViewSet(TenantViewSetMixin, viewsets.ModelViewSet):
    """CRUD and workflow ViewSet for Service Desk tickets."""

    TRACKED_FIELDS = (
        'status',
        'priority',
        'category',
        'type',
        'customer_id',
        'assigned_team_id',
        'assigned_technician_id',
        'sla_deadline',
    )

    queryset = Ticket.objects.select_related(
        'organization',
        'customer',
        'assigned_team',
        'assigned_technician',
        'created_by',
    ).all()
    serializer_class = TicketSerializer
    filterset_class = TicketFilter
    search_fields = [
        'protocol',
        'title',
        'description',
        'requester_name',
        'customer__name',
        'customer__trade_name',
    ]
    ordering_fields = ['created_at', 'updated_at', 'priority', 'status', 'sla_deadline']

    def get_permissions(self):
        if self.action in ('destroy', 'assign'):
            return [IsActiveOrganizationMember(), IsSameOrganization(), IsManager()]
        if self.action in ('update', 'partial_update', 'transition', 'update_status'):
            return [
                IsActiveOrganizationMember(),
                IsSameOrganization(),
                IsTicketParticipantOrManager(),
            ]
        return [IsActiveOrganizationMember(), IsSameOrganization()]

    def _record_history(self, ticket, field_changed, old_value, new_value, notes=''):
        TicketHistory.objects.create(
            organization=ticket.organization,
            ticket=ticket,
            changed_by=self.request.user if self.request.user.is_authenticated else None,
            field_changed=field_changed,
            old_value='' if old_value is None else str(old_value),
            new_value='' if new_value is None else str(new_value),
            notes=notes,
        )

    def perform_create(self, serializer):
        user = self.request.user
        explicit_org = serializer.validated_data.get('organization')
        if explicit_org is not None and user.is_superuser:
            ticket = serializer.save(created_by=user)
        else:
            org = self.get_organization()
            if org is None:
                raise TenantAccessDeniedException(
                    'Organização não identificada para criação do chamado.'
                )
            ticket = serializer.save(organization=org, created_by=user)

        self._record_history(
            ticket=ticket,
            field_changed='status',
            old_value='',
            new_value=ticket.status,
            notes='Chamado aberto.',
        )

        # Auto-create a Schedule entry when a ticket is opened with scheduled_at
        if self.request.data.get('scheduled_at') and ticket.sla_deadline:
            tech = ticket.assigned_technician or (user if user and user.is_authenticated else None)
            if tech is not None:
                try:
                    from datetime import timedelta
                    from apps.scheduling.models import Schedule

                    Schedule.objects.create(
                        organization=ticket.organization,
                        ticket=ticket,
                        team=ticket.assigned_team,
                        technician=tech,
                        start_datetime=ticket.sla_deadline,
                        end_datetime=ticket.sla_deadline + timedelta(hours=1),
                        status=Schedule.Status.SCHEDULED,
                        notes=ticket.title or '',
                    )
                except Exception:
                    pass

    def perform_update(self, serializer):
        instance = self.get_object()
        old_values = {field: getattr(instance, field) for field in self.TRACKED_FIELDS}
        updated_ticket = serializer.save()

        for field in self.TRACKED_FIELDS:
            old_val = old_values[field]
            new_val = getattr(updated_ticket, field)
            if old_val != new_val:
                field_label = field[:-3] if field.endswith('_id') else field
                self._record_history(
                    ticket=updated_ticket,
                    field_changed=field_label,
                    old_value=old_val,
                    new_value=new_val,
                )

    @extend_schema(
        tags=['Tickets'],
        summary='Alterar status do chamado seguindo o fluxo',
        request=TicketTransitionSerializer,
        responses={200: TicketSerializer},
    )
    @action(detail=True, methods=['post'], url_path='transition')
    def transition(self, request, pk=None):
        ticket = self.get_object()
        serializer = TicketTransitionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        new_status = serializer.validated_data['status']
        notes = serializer.validated_data.get('notes', '')

        if not ticket.can_transition_to(new_status):
            allowed = ticket.VALID_TRANSITIONS.get(ticket.status, [])
            raise BusinessRuleException(
                f'Transição inválida de {ticket.status} para {new_status}. Permitidos: {allowed}'
            )

        old_status = ticket.status
        if old_status != new_status:
            ticket.status = new_status
            ticket.save(update_fields=['status', 'updated_at'])
            self._record_history(
                ticket=ticket,
                field_changed='status',
                old_value=old_status,
                new_value=new_status,
                notes=notes,
            )
            if new_status in (Ticket.Status.COMPLETED, Ticket.Status.CANCELLED):
                try:
                    from apps.scheduling.models import Schedule

                    target_sched_status = (
                        Schedule.Status.COMPLETED
                        if new_status == Ticket.Status.COMPLETED
                        else Schedule.Status.CANCELLED
                    )
                    Schedule.all_objects.filter(
                        ticket=ticket,
                        is_deleted=False,
                        status__in=Schedule.ACTIVE_STATUSES,
                    ).update(status=target_sched_status)
                except Exception:
                    pass

        return Response(TicketSerializer(ticket, context={'request': request}).data)

    @extend_schema(
        tags=['Tickets'],
        summary='Atualizar status do chamado (compatível com frontend)',
        responses={200: TicketSerializer},
    )
    @action(detail=True, methods=['patch', 'post'], url_path='status')
    def update_status(self, request, pk=None):
        ticket = self.get_object()
        raw_status = str(request.data.get('status') or '').strip().upper()
        notes = str(request.data.get('notes') or '').strip()

        status_map = {
            'OPEN': Ticket.Status.OPEN,
            'ASSIGNED': Ticket.Status.SCHEDULED,
            'SCHEDULED': Ticket.Status.SCHEDULED,
            'TRIAGE': Ticket.Status.TRIAGE,
            'IN_PROGRESS': Ticket.Status.IN_PROGRESS,
            'WAITING_PARTS': Ticket.Status.WAITING_VALIDATION,
            'WAITING_VALIDATION': Ticket.Status.WAITING_VALIDATION,
            'PAUSED': Ticket.Status.TRIAGE,
            'COMPLETED': Ticket.Status.COMPLETED,
            'CANCELLED': Ticket.Status.CANCELLED,
        }
        new_status = status_map.get(raw_status)
        if not new_status:
            raise BusinessRuleException(f'Status inválido: {raw_status or "(vazio)"}.')

        old_status = ticket.status
        if old_status != new_status:
            ticket.status = new_status
            ticket.save(update_fields=['status', 'updated_at'])
            self._record_history(
                ticket=ticket,
                field_changed='status',
                old_value=old_status,
                new_value=new_status,
                notes=notes,
            )
            if new_status in (Ticket.Status.COMPLETED, Ticket.Status.CANCELLED):
                try:
                    from apps.scheduling.models import Schedule

                    target_sched_status = (
                        Schedule.Status.COMPLETED
                        if new_status == Ticket.Status.COMPLETED
                        else Schedule.Status.CANCELLED
                    )
                    Schedule.all_objects.filter(
                        ticket=ticket,
                        is_deleted=False,
                        status__in=Schedule.ACTIVE_STATUSES,
                    ).update(status=target_sched_status)
                except Exception:
                    pass

        return Response(TicketSerializer(ticket, context={'request': request}).data)

    @extend_schema(
        tags=['Tickets'],
        summary='Atribuir equipe e/ou técnico ao chamado',
        request=TicketAssignSerializer,
        responses={200: TicketSerializer},
    )
    @action(detail=True, methods=['post'], url_path='assign')
    def assign(self, request, pk=None):
        ticket = self.get_object()
        serializer = TicketAssignSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        notes = data.get('notes', '')

        update_fields = ['updated_at']
        old_team_id = ticket.assigned_team_id
        old_tech_id = ticket.assigned_technician_id

        if 'assigned_team' in data:
            team_id = data['assigned_team']
            if team_id is not None:
                team = Team.objects.filter(id=team_id, organization=ticket.organization).first()
                if team is None:
                    raise BusinessRuleException('Equipe não encontrada nesta organização.')
                ticket.assigned_team = team
            else:
                ticket.assigned_team = None
            update_fields.append('assigned_team')

        if 'assigned_technician' in data:
            tech_id = data['assigned_technician']
            if tech_id is not None:
                tech = User.objects.filter(id=tech_id, organization=ticket.organization).first()
                if tech is None:
                    raise BusinessRuleException('Técnico não encontrado nesta organização.')
                ticket.assigned_technician = tech
            else:
                ticket.assigned_technician = None
            update_fields.append('assigned_technician')

        old_status = ticket.status
        if ticket.status == Ticket.Status.OPEN and (
            ticket.assigned_team_id or ticket.assigned_technician_id
        ):
            ticket.status = Ticket.Status.TRIAGE
            update_fields.append('status')

        ticket.save(update_fields=update_fields)

        if old_team_id != ticket.assigned_team_id:
            self._record_history(
                ticket=ticket,
                field_changed='assigned_team',
                old_value=old_team_id,
                new_value=ticket.assigned_team_id,
                notes=notes,
            )
        if old_tech_id != ticket.assigned_technician_id:
            self._record_history(
                ticket=ticket,
                field_changed='assigned_technician',
                old_value=old_tech_id,
                new_value=ticket.assigned_technician_id,
                notes=notes,
            )
        if old_status != ticket.status:
            self._record_history(
                ticket=ticket,
                field_changed='status',
                old_value=old_status,
                new_value=ticket.status,
                notes=notes or 'Movido para triagem após atribuição.',
            )

        return Response(TicketSerializer(ticket, context={'request': request}).data)

    @extend_schema(
        tags=['Tickets'],
        summary='Listar histórico de alterações do chamado',
        responses={200: TicketHistorySerializer(many=True)},
    )
    @action(detail=True, methods=['get'], url_path='history')
    def history(self, request, pk=None):
        ticket = self.get_object()
        qs = TicketHistory.objects.filter(ticket=ticket).select_related('changed_by', 'ticket')
        page = self.paginate_queryset(qs)
        if page is not None:
            serializer = TicketHistorySerializer(page, many=True, context={'request': request})
            return self.get_paginated_response(serializer.data)
        serializer = TicketHistorySerializer(qs, many=True, context={'request': request})
        return Response(serializer.data)


@extend_schema_view(
    list=extend_schema(tags=['Tickets'], summary='Listar histórico geral de chamados'),
    retrieve=extend_schema(tags=['Tickets'], summary='Detalhar entrada de histórico de chamado'),
)
class TicketHistoryViewSet(TenantViewSetMixin, viewsets.ReadOnlyModelViewSet):
    """Read-only ViewSet for TicketHistory records (restricted to admins)."""

    queryset = TicketHistory.objects.select_related('ticket', 'changed_by', 'organization').all()
    serializer_class = TicketHistorySerializer
    permission_classes = [IsActiveOrganizationMember, IsSameOrganization, IsAdmin]
    filterset_fields = ['ticket', 'changed_by', 'field_changed']
    search_fields = ['ticket__protocol', 'field_changed', 'notes']
    ordering_fields = ['created_at']
