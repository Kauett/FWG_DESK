"""Django Admin configuration for Schedule model."""
from django.contrib import admin

from apps.core.admin import SoftDeleteAdminMixin

from .models import Schedule


@admin.register(Schedule)
class ScheduleAdmin(SoftDeleteAdminMixin):
    list_display = (
        'ticket',
        'technician',
        'team',
        'vehicle',
        'start_datetime',
        'end_datetime',
        'status',
        'organization',
        'is_deleted',
    )
    list_filter = ('status', 'timezone', 'is_deleted', 'organization')
    search_fields = ('ticket__protocol', 'technician__email', 'vehicle__plate', 'notes')
    readonly_fields = ('id', 'created_at', 'updated_at')
