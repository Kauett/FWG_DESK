"""
Serializers for Ticket and TicketHistory.
"""
from django.contrib.auth import get_user_model
from rest_framework import serializers

from apps.core.serializers import TenantModelSerializer

from .models import Ticket, TicketHistory

User = get_user_model()


class TicketHistorySerializer(TenantModelSerializer):
    """Serializer for TicketHistory entries."""

    changed_by_name = serializers.CharField(
        source='changed_by.full_name',
        read_only=True,
        default=None,
    )
    ticket_protocol = serializers.CharField(source='ticket.protocol', read_only=True)

    class Meta:
        model = TicketHistory
        fields = [
            'id',
            'organization',
            'ticket',
            'ticket_protocol',
            'changed_by',
            'changed_by_name',
            'field_changed',
            'old_value',
            'new_value',
            'notes',
            'created_at',
            'updated_at',
        ]
        read_only_fields = fields


class TicketSerializer(TenantModelSerializer):
    """Serializer for Ticket CRUD with multi-tenant relationship and status workflow validation."""

    customer_name = serializers.CharField(source='customer.name', read_only=True)
    assigned_team_name = serializers.CharField(
        source='assigned_team.name',
        read_only=True,
        default=None,
    )
    assigned_technician_name = serializers.CharField(
        source='assigned_technician.full_name',
        read_only=True,
        default=None,
    )
    created_by_name = serializers.CharField(
        source='created_by.full_name',
        read_only=True,
        default=None,
    )
    is_sla_overdue = serializers.BooleanField(read_only=True)

    class Meta:
        model = Ticket
        fields = [
            'id',
            'organization',
            'protocol',
            'customer',
            'customer_name',
            'category',
            'type',
            'priority',
            'status',
            'assigned_team',
            'assigned_team_name',
            'assigned_technician',
            'assigned_technician_name',
            'sla_deadline',
            'is_sla_overdue',
            'title',
            'description',
            'requester_name',
            'requester_phone',
            'created_by',
            'created_by_name',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'protocol', 'created_by', 'created_at', 'updated_at']

    def validate(self, attrs):
        attrs = super().validate(attrs)
        org = self.get_target_organization(attrs)

        customer = attrs.get('customer', getattr(self.instance, 'customer', None))
        assigned_team = attrs.get('assigned_team', getattr(self.instance, 'assigned_team', None))
        assigned_tech = attrs.get(
            'assigned_technician',
            getattr(self.instance, 'assigned_technician', None),
        )

        if customer is not None and org is not None and customer.organization_id != org.id:
            raise serializers.ValidationError({'customer': 'Cliente pertence a outra organização.'})

        if assigned_team is not None and org is not None and assigned_team.organization_id != org.id:
            raise serializers.ValidationError({'assigned_team': 'Equipe pertence a outra organização.'})

        if assigned_tech is not None and org is not None and assigned_tech.organization_id != org.id:
            raise serializers.ValidationError(
                {'assigned_technician': 'Técnico pertence a outra organização.'}
            )

        new_status = attrs.get('status')
        if self.instance is not None and new_status is not None and new_status != self.instance.status:
            if not self.instance.can_transition_to(new_status):
                allowed = self.instance.VALID_TRANSITIONS.get(self.instance.status, [])
                raise serializers.ValidationError(
                    {
                        'status': (
                            f'Transição de status inválida de {self.instance.status} para {new_status}. '
                            f'Permitidos: {allowed}'
                        )
                    }
                )
        return attrs


class TicketTransitionSerializer(serializers.Serializer):
    """Input serializer for Ticket status workflow transitions."""

    status = serializers.ChoiceField(choices=Ticket.Status.choices)
    notes = serializers.CharField(required=False, allow_blank=True, default='')


class TicketAssignSerializer(serializers.Serializer):
    """Input serializer for assigning a team and/or technician to a ticket."""

    assigned_team = serializers.UUIDField(required=False, allow_null=True)
    assigned_technician = serializers.UUIDField(required=False, allow_null=True)
    notes = serializers.CharField(required=False, allow_blank=True, default='')
