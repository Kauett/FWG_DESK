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

    code = serializers.CharField(source='protocol', read_only=True)
    customer_id = serializers.UUIDField(source='customer.id', read_only=True)
    customer_name = serializers.CharField(source='customer.name', read_only=True)
    team_id = serializers.UUIDField(source='assigned_team.id', read_only=True, default=None)
    assigned_team_name = serializers.CharField(
        source='assigned_team.name',
        read_only=True,
        default=None,
    )
    assigned_to_id = serializers.UUIDField(source='assigned_technician.id', read_only=True, default=None)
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
            'code',
            'customer',
            'customer_id',
            'customer_name',
            'category',
            'type',
            'priority',
            'status',
            'assigned_team',
            'team_id',
            'assigned_team_name',
            'assigned_technician',
            'assigned_to_id',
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
        read_only_fields = ['id', 'protocol', 'code', 'created_by', 'created_at', 'updated_at']

    def to_internal_value(self, data):
        data_copy = data.copy() if hasattr(data, 'copy') else dict(data)

        def _pop_scalar(key):
            val = data_copy.pop(key, None)
            if isinstance(val, list):
                return val[0] if val else None
            return val

        customer_id = _pop_scalar('customer_id')
        if customer_id and not data_copy.get('customer'):
            data_copy['customer'] = customer_id

        assigned_to_id = _pop_scalar('assigned_to_id')
        if assigned_to_id and not data_copy.get('assigned_technician'):
            data_copy['assigned_technician'] = assigned_to_id

        team_id = _pop_scalar('team_id')
        if team_id and not data_copy.get('assigned_team'):
            data_copy['assigned_team'] = team_id

        scheduled_at = _pop_scalar('scheduled_at')
        if scheduled_at and not data_copy.get('sla_deadline'):
            data_copy['sla_deadline'] = scheduled_at

        # Normalize priority (frontend sends low/medium/high/urgent)
        raw_priority = data_copy.get('priority')
        if isinstance(raw_priority, str) and raw_priority.strip():
            norm_priority = raw_priority.strip().upper()
            if norm_priority == 'URGENT':
                norm_priority = Ticket.Priority.CRITICAL
            data_copy['priority'] = norm_priority

        # Normalize category (frontend sends installation/maintenance/repair/inspection/support/other)
        raw_category = data_copy.get('category')
        if isinstance(raw_category, str) and raw_category.strip():
            norm_cat = raw_category.strip().upper()
            if norm_cat not in Ticket.Category.values:
                if norm_cat in ('MAINTENANCE', 'INSPECTION') and not data_copy.get('type'):
                    data_copy['type'] = Ticket.TicketType.PREVENTIVE
                norm_cat = Ticket.Category.GENERAL
            data_copy['category'] = norm_cat

        # Normalize status if sent in lowercase by frontend
        raw_status = data_copy.get('status')
        if isinstance(raw_status, str) and raw_status.strip():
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
            norm_status = raw_status.strip().upper()
            data_copy['status'] = status_map.get(norm_status, norm_status)

        return super().to_internal_value(data_copy)

    def to_representation(self, instance):
        rep = super().to_representation(instance)

        if instance.customer_id and instance.customer:
            c = instance.customer
            rep['customer'] = {
                'id': str(c.id),
                'name': c.name,
                'document': c.cnpj,
                'cnpj': c.cnpj,
                'phone': c.phone,
                'email': c.email,
                'address': c.address,
                'city': c.city,
                'state': c.state,
            }
        else:
            rep['customer'] = None

        if instance.assigned_team_id and instance.assigned_team:
            t = instance.assigned_team
            rep['team'] = {
                'id': str(t.id),
                'name': t.name,
            }
        else:
            rep['team'] = None

        if instance.assigned_technician_id and instance.assigned_technician:
            u = instance.assigned_technician
            rep['assigned_to'] = {
                'id': str(u.id),
                'name': u.full_name,
                'email': u.email,
                'phone': u.phone,
            }
        else:
            rep['assigned_to'] = None

        priority_out = {
            Ticket.Priority.LOW: 'low',
            Ticket.Priority.MEDIUM: 'medium',
            Ticket.Priority.HIGH: 'high',
            Ticket.Priority.CRITICAL: 'urgent',
        }
        status_out = {
            Ticket.Status.OPEN: 'open',
            Ticket.Status.TRIAGE: 'assigned',
            Ticket.Status.SCHEDULED: 'assigned',
            Ticket.Status.IN_PROGRESS: 'in_progress',
            Ticket.Status.WAITING_VALIDATION: 'waiting_parts',
            Ticket.Status.COMPLETED: 'completed',
            Ticket.Status.CANCELLED: 'cancelled',
        }
        rep['priority'] = priority_out.get(instance.priority, str(instance.priority).lower())
        rep['status'] = status_out.get(instance.status, str(instance.status).lower())

        # Expose scheduled_at (from linked schedule or sla_deadline) and completed_at
        scheduled_at_val = None
        if instance.sla_deadline:
            scheduled_at_val = instance.sla_deadline.isoformat()
        rep['scheduled_at'] = scheduled_at_val

        completed_at_val = None
        if instance.status == Ticket.Status.COMPLETED:
            completed_entry = (
                TicketHistory.objects.filter(
                    ticket=instance,
                    field_changed='status',
                    new_value=Ticket.Status.COMPLETED,
                )
                .order_by('-created_at')
                .first()
            )
            completed_at_val = (
                completed_entry.created_at.isoformat()
                if completed_entry
                else instance.updated_at.isoformat()
            )
        rep['completed_at'] = completed_at_val
        return rep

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
