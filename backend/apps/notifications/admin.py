"""Django Admin configuration for Notification model."""
from django.contrib import admin

from apps.core.admin import SoftDeleteAdminMixin

from .models import Notification


@admin.register(Notification)
class NotificationAdmin(SoftDeleteAdminMixin):
    list_display = (
        'title',
        'recipient',
        'notification_type',
        'channel',
        'is_read',
        'organization',
        'created_at',
    )
    list_filter = ('notification_type', 'channel', 'is_read', 'is_deleted', 'organization')
    search_fields = ('title', 'message', 'recipient__email')
    readonly_fields = ('id', 'read_at', 'created_at', 'updated_at')
