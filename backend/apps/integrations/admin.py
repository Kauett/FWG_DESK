from django.contrib import admin

from .models import (
    CalendarEvent,
    GoogleAccount,
    Integration,
    IntegrationLog,
    NotificationPreference,
    WhatsAppMessage,
    WhatsAppConnection,
)


@admin.register(Integration)
class IntegrationAdmin(admin.ModelAdmin):
    list_display = ('provider', 'organization', 'status', 'is_enabled', 'last_sync_at')
    list_filter = ('provider', 'status', 'is_enabled')


@admin.register(GoogleAccount)
class GoogleAccountAdmin(admin.ModelAdmin):
    list_display = ('google_email', 'calendar_id', 'user', 'is_active')
    list_filter = ('is_active',)


@admin.register(CalendarEvent)
class CalendarEventAdmin(admin.ModelAdmin):
    list_display = ('external_event_id', 'schedule', 'sync_status', 'last_synced_at')
    list_filter = ('sync_status',)


@admin.register(WhatsAppMessage)
class WhatsAppMessageAdmin(admin.ModelAdmin):
    list_display = ('template_name', 'recipient_phone', 'status', 'sent_at')
    list_filter = ('status', 'template_name')


@admin.register(NotificationPreference)
class NotificationPreferenceAdmin(admin.ModelAdmin):
    list_display = ('organization', 'user', 'customer', 'whatsapp_enabled', 'calendar_sync_enabled')


@admin.register(IntegrationLog)
class IntegrationLogAdmin(admin.ModelAdmin):
    list_display = ('integration', 'event_type', 'level', 'created_at')
    list_filter = ('level', 'event_type')


@admin.register(WhatsAppConnection)
class WhatsAppConnectionAdmin(admin.ModelAdmin):
    list_display = ('display_phone_number', 'user', 'organization', 'status', 'connected_at')
    list_filter = ('status', 'organization')
    search_fields = ('display_phone_number', 'phone_number_id', 'user__email')
    readonly_fields = ('access_token_encrypted',)
