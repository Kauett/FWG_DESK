"""
Serializers for Integrations module (never exposing decrypted secrets/tokens).
"""
from rest_framework import serializers

from apps.core.serializers import TenantModelSerializer

from .models import (
    CalendarEvent,
    GoogleAccount,
    Integration,
    IntegrationLog,
    NotificationPreference,
    WhatsAppMessage,
    WhatsAppConnection,
)


class IntegrationSerializer(TenantModelSerializer):
    """Read serializer for Integration status and non-sensitive config."""

    provider_display = serializers.CharField(source='get_provider_display', read_only=True)
    has_credentials = serializers.SerializerMethodField()
    google_accounts_count = serializers.SerializerMethodField()

    class Meta:
        model = Integration
        fields = [
            'id',
            'organization',
            'provider',
            'provider_display',
            'status',
            'is_enabled',
            'config',
            'has_credentials',
            'google_accounts_count',
            'last_sync_at',
            'last_error',
            'created_at',
            'updated_at',
        ]
        read_only_fields = [
            'id',
            'provider',
            'status',
            'last_sync_at',
            'last_error',
            'created_at',
            'updated_at',
        ]

    def get_has_credentials(self, obj) -> bool:
        return bool(obj.credentials_encrypted)

    def get_google_accounts_count(self, obj) -> int:
        if obj.provider != Integration.Provider.GOOGLE_CALENDAR:
            return 0
        return obj.google_accounts.filter(is_active=True, is_deleted=False).count()


class IntegrationConfigureSerializer(serializers.Serializer):
    """Write serializer for configuring an integration and its encrypted credentials."""

    is_enabled = serializers.BooleanField(required=False)
    config = serializers.DictField(required=False)
    credentials = serializers.DictField(required=False, write_only=True)


class WhatsAppTestSendSerializer(serializers.Serializer):
    """Input serializer for sending a test WhatsApp template message."""

    recipient_phone = serializers.CharField(max_length=32)
    template_name = serializers.CharField(max_length=120, default='fwg_ticket_update')
    dry_run = serializers.BooleanField(default=True, required=False)



class WhatsAppConnectionSerializer(TenantModelSerializer):
    user_name = serializers.CharField(source='user.full_name', read_only=True)

    class Meta:
        model = WhatsAppConnection
        fields = [
            'id',
            'organization',
            'user',
            'user_name',
            'waba_id',
            'phone_number_id',
            'display_phone_number',
            'verified_name',
            'status',
            'connected_at',
            'token_expires_at',
            'last_error',
            'created_at',
            'updated_at',
        ]
        read_only_fields = fields


class GoogleAccountSerializer(TenantModelSerializer):
    user_name = serializers.CharField(source='user.full_name', read_only=True, default=None)

    class Meta:
        model = GoogleAccount
        fields = [
            'id',
            'organization',
            'integration',
            'user',
            'user_name',
            'google_email',
            'calendar_id',
            'token_expires_at',
            'is_active',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'token_expires_at', 'created_at', 'updated_at']


class CalendarEventSerializer(TenantModelSerializer):
    class Meta:
        model = CalendarEvent
        fields = [
            'id',
            'organization',
            'schedule',
            'google_account',
            'external_event_id',
            'sync_status',
            'last_synced_at',
            'error_message',
            'created_at',
        ]
        read_only_fields = ['id', 'created_at']


class WhatsAppMessageSerializer(TenantModelSerializer):
    class Meta:
        model = WhatsAppMessage
        fields = [
            'id',
            'organization',
            'ticket',
            'schedule',
            'recipient_phone',
            'template_name',
            'template_variables',
            'external_message_id',
            'status',
            'error_message',
            'sent_at',
            'created_at',
        ]
        read_only_fields = ['id', 'external_message_id', 'status', 'error_message', 'sent_at', 'created_at']


class NotificationPreferenceSerializer(TenantModelSerializer):
    class Meta:
        model = NotificationPreference
        fields = [
            'id',
            'organization',
            'user',
            'customer',
            'whatsapp_enabled',
            'calendar_sync_enabled',
            'opted_out_at',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']


class IntegrationLogSerializer(TenantModelSerializer):
    provider = serializers.CharField(source='integration.provider', read_only=True)
    provider_display = serializers.CharField(source='integration.get_provider_display', read_only=True)

    class Meta:
        model = IntegrationLog
        fields = [
            'id',
            'organization',
            'integration',
            'provider',
            'provider_display',
            'event_type',
            'level',
            'message',
            'payload_summary',
            'created_at',
        ]
        read_only_fields = fields
