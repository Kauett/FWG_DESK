"""Django Admin configuration for Ticket and TicketHistory models."""
from django.contrib import admin

from apps.core.admin import SoftDeleteAdminMixin

from .models import Ticket, TicketHistory


class TicketHistoryInline(admin.TabularInline):
    model = TicketHistory
    extra = 0
    readonly_fields = ('changed_by', 'field_changed', 'old_value', 'new_value', 'notes', 'created_at')
    can_delete = False


@admin.register(Ticket)
class TicketAdmin(SoftDeleteAdminMixin):
    list_display = (
        'protocol',
        'customer',
        'category',
        'type',
        'priority',
        'status',
        'assigned_team',
        'assigned_technician',
        'sla_deadline',
        'organization',
        'is_deleted',
    )
    list_filter = ('status', 'priority', 'category', 'type', 'is_deleted', 'organization')
    search_fields = ('protocol', 'title', 'description', 'customer__name', 'requester_name')
    readonly_fields = ('id', 'protocol', 'created_at', 'updated_at')
    inlines = [TicketHistoryInline]


@admin.register(TicketHistory)
class TicketHistoryAdmin(SoftDeleteAdminMixin):
    list_display = (
        'ticket',
        'field_changed',
        'old_value',
        'new_value',
        'changed_by',
        'organization',
        'created_at',
    )
    list_filter = ('field_changed', 'organization', 'created_at')
    search_fields = ('ticket__protocol', 'field_changed', 'notes')
    readonly_fields = ('id', 'created_at', 'updated_at')
