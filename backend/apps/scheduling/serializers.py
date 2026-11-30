"""
Serializers for Schedule CRUD and conflict validation.
"""
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from rest_framework import serializers

from apps.core.serializers import TenantModelSerializer

from .models import Schedule


class ScheduleSerializer(TenantModelSerializer):
    """Serializer for Schedule validating tenant scope, time window, and resource conflicts."""

    ticket_protocol = serializers.CharField(source='ticket.protocol', read_only=True)
    customer_name = serializers.CharField(source='ticket.customer.name', read_only=True)
    team_name = serializers.CharField(source='team.name', read_only=True, default=None)
    technician_name = serializers.CharField(source='technician.full_name', read_only=True)
    vehicle_plate = serializers.CharField(source='vehicle.plate', read_only=True, default=None)

    class Meta:
        model = Schedule
        fields = [
            'id',
            'organization',
            'ticket',
            'ticket_protocol',
            'customer_name',
            'team',
            'team_name',
            'technician',
            'technician_name',
            'vehicle',
            'vehicle_plate',
            'start_datetime',
            'end_datetime',
            'timezone',
            'status',
            'notes',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']

    def validate_timezone(self, value):
        try:
            ZoneInfo(value)
        except ZoneInfoNotFoundError:
            raise serializers.ValidationError(f'Fuso horário inválido: {value}')
        return value

    def validate(self, attrs):
        attrs = super().validate(attrs)
        org = self.get_target_organization(attrs)

        ticket = attrs.get('ticket', getattr(self.instance, 'ticket', None))
        team = attrs.get('team', getattr(self.instance, 'team', None))
        technician = attrs.get('technician', getattr(self.instance, 'technician', None))
        vehicle = attrs.get('vehicle', getattr(self.instance, 'vehicle', None))
        start_dt = attrs.get('start_datetime', getattr(self.instance, 'start_datetime', None))
        end_dt = attrs.get('end_datetime', getattr(self.instance, 'end_datetime', None))
        schedule_status = attrs.get(
            'status',
            getattr(self.instance, 'status', Schedule.Status.SCHEDULED),
        )

        if org is not None:
            if ticket is not None and ticket.organization_id != org.id:
                raise serializers.ValidationError({'ticket': 'Chamado pertence a outra organização.'})
            if team is not None and team.organization_id != org.id:
                raise serializers.ValidationError({'team': 'Equipe pertence a outra organização.'})
            if technician is not None and technician.organization_id != org.id:
                raise serializers.ValidationError({'technician': 'Técnico pertence a outra organização.'})
            if vehicle is not None and vehicle.organization_id != org.id:
                raise serializers.ValidationError({'vehicle': 'Veículo pertence a outra organização.'})

        if start_dt and end_dt and end_dt <= start_dt:
            raise serializers.ValidationError(
                {'end_datetime': 'A data/hora de término deve ser posterior à data/hora de início.'}
            )

        if schedule_status in Schedule.ACTIVE_STATUSES:
            if vehicle is not None and not vehicle.is_available:
                changing_vehicle = self.instance is None or self.instance.vehicle_id != vehicle.id
                if changing_vehicle:
                    raise serializers.ValidationError(
                        {'vehicle': 'O veículo selecionado está marcado como indisponível.'}
                    )

            if start_dt and end_dt:
                tech_conflicts, vehicle_conflicts = Schedule.find_conflicts(
                    start_datetime=start_dt,
                    end_datetime=end_dt,
                    technician=technician,
                    vehicle=vehicle,
                    organization=org,
                    exclude_id=self.instance.pk if self.instance else None,
                )
                errors = {}
                if tech_conflicts.exists():
                    conflict = tech_conflicts.first()
                    errors['technician'] = (
                        f'Conflito de agenda: o técnico já está alocado no chamado '
                        f'{conflict.ticket.protocol} ({conflict.start_datetime:%d/%m %H:%M} - '
                        f'{conflict.end_datetime:%H:%M}).'
                    )
                if vehicle_conflicts.exists():
                    conflict = vehicle_conflicts.first()
                    errors['vehicle'] = (
                        f'Conflito de frota: o veículo já está reservado para o chamado '
                        f'{conflict.ticket.protocol} ({conflict.start_datetime:%d/%m %H:%M} - '
                        f'{conflict.end_datetime:%H:%M}).'
                    )
                if errors:
                    raise serializers.ValidationError(errors)

        return attrs

    def to_representation(self, instance):
        rep = super().to_representation(instance)
        ticket = instance.ticket
        customer = ticket.customer if ticket else None

        rep['title'] = (ticket.title or ticket.protocol) if ticket else 'Agendamento'
        rep['description'] = instance.notes or (ticket.description if ticket else '')
        rep['start_time'] = instance.start_datetime.isoformat() if instance.start_datetime else None
        rep['end_time'] = instance.end_datetime.isoformat() if instance.end_datetime else None
        rep['ticket_id'] = str(ticket.id) if ticket else None
        rep['ticket'] = (
            {
                'id': str(ticket.id),
                'code': ticket.protocol,
                'title': ticket.title,
            }
            if ticket
            else None
        )
        rep['technician_id'] = str(instance.technician_id) if instance.technician_id else None
        rep['technician'] = (
            {
                'id': str(instance.technician.id),
                'name': instance.technician.full_name,
                'email': instance.technician.email,
            }
            if instance.technician_id and instance.technician
            else None
        )
        location_parts = (
            [customer.address, customer.city, customer.state] if customer else []
        )
        rep['location'] = ', '.join(p for p in location_parts if p) or (
            customer.name if customer else ''
        )
        status_map = {
            Schedule.Status.SCHEDULED: 'scheduled',
            Schedule.Status.CONFIRMED: 'confirmed',
            Schedule.Status.IN_PROGRESS: 'in_progress',
            Schedule.Status.COMPLETED: 'completed',
            Schedule.Status.CANCELLED: 'cancelled',
            Schedule.Status.RESCHEDULED: 'scheduled',
        }
        rep['status'] = status_map.get(instance.status, str(instance.status).lower())
        return rep


class ScheduleConflictCheckSerializer(serializers.Serializer):
    """Query/response schema for pre-checking scheduling conflicts."""

    has_conflicts = serializers.BooleanField()
    technician_conflicts = ScheduleSerializer(many=True)
    vehicle_conflicts = ScheduleSerializer(many=True)
