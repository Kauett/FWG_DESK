"""Django Admin configuration for AuditLog model."""
from django.contrib import admin

from apps.core.admin import SoftDeleteAdminMixin

from .models import AuditLog


@admin.register(AuditLog)
class AuditLogAdmin(SoftDeleteAdminMixin):
    list_display = (
        'timestamp',
        'action',
        'model_name',
        'object_id',
        'user',
        'ip_address',
        'organization',
    )
    list_filter = ('action', 'model_name', 'organization', 'timestamp')
    search_fields = ('model_name', 'object_id', 'user__email', 'ip_address')
    readonly_fields = (
        'id',
        'organization',
        'user',
        'action',
        'model_name',
        'object_id',
        'changes',
        'ip_address',
        'user_agent',
        'timestamp',
        'created_at',
        'updated_at',
    )

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False
