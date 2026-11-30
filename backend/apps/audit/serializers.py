"""
Serializers for AuditLog records.
"""
from rest_framework import serializers

from apps.core.serializers import TenantModelSerializer

from .models import AuditLog


class AuditLogSerializer(TenantModelSerializer):
    """Read-only serializer for AuditLog entries."""

    user_email = serializers.EmailField(source='user.email', read_only=True, default=None)
    user_name = serializers.CharField(source='user.full_name', read_only=True, default=None)

    class Meta:
        model = AuditLog
        fields = [
            'id',
            'organization',
            'user',
            'user_email',
            'user_name',
            'action',
            'model_name',
            'object_id',
            'changes',
            'ip_address',
            'user_agent',
            'timestamp',
            'created_at',
            'updated_at',
        ]
        read_only_fields = fields
