"""
Serializers for Notification management.
"""
from rest_framework import serializers

from apps.core.serializers import TenantModelSerializer

from .models import Notification


class NotificationSerializer(TenantModelSerializer):
    """Serializer for Notification CRUD and read tracking."""

    recipient_name = serializers.CharField(source='recipient.full_name', read_only=True)

    class Meta:
        model = Notification
        fields = [
            'id',
            'organization',
            'recipient',
            'recipient_name',
            'title',
            'message',
            'notification_type',
            'channel',
            'is_read',
            'read_at',
            'related_model',
            'related_object_id',
            'metadata',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'read_at', 'created_at', 'updated_at']

    def validate(self, attrs):
        attrs = super().validate(attrs)
        org = self.get_target_organization(attrs)
        recipient = attrs.get('recipient', getattr(self.instance, 'recipient', None))
        if recipient is not None and org is not None and recipient.organization_id != org.id:
            raise serializers.ValidationError(
                {'recipient': 'Destinatário pertence a outra organização.'}
            )
        return attrs
