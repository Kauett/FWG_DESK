"""
Base serializers for FWG Service Desk.
"""
from rest_framework import serializers

from .models import get_current_organization


class HealthCheckSerializer(serializers.Serializer):
    """Schema serializer for health check responses."""

    status = serializers.CharField()
    database = serializers.CharField()


class TimeStampedModelSerializer(serializers.ModelSerializer):
    """Base serializer marking UUID primary key and timestamps as read-only."""

    id = serializers.UUIDField(read_only=True)
    created_at = serializers.DateTimeField(read_only=True)
    updated_at = serializers.DateTimeField(read_only=True)


class TenantModelSerializer(TimeStampedModelSerializer):
    """Base serializer for multi-tenant models scoped to an Organization."""

    def _is_superuser_request(self) -> bool:
        request = self.context.get('request')
        user = getattr(request, 'user', None)
        return bool(user and user.is_authenticated and user.is_superuser)

    def get_fields(self):
        fields = super().get_fields()
        if 'organization' in fields:
            fields['organization'].required = False
            fields['organization'].allow_null = True
            if not self._is_superuser_request():
                fields['organization'].read_only = True
        return fields

    def to_internal_value(self, data):
        ret = super().to_internal_value(data)
        if not self._is_superuser_request():
            ret.pop('organization', None)
        if self.instance is None and ('organization' not in ret or ret['organization'] is None):
            org = self.get_target_organization(ret)
            if org is not None:
                ret['organization'] = org
        return ret

    def get_target_organization(self, attrs=None):
        """Resolve the organization for validation during create or update."""
        if attrs and attrs.get('organization') is not None:
            return attrs['organization']
        if self.instance is not None and getattr(self.instance, 'organization', None) is not None:
            return self.instance.organization
        request = self.context.get('request')
        if request is not None:
            org = getattr(request, 'organization', None)
            if org is not None:
                return org
            user = getattr(request, 'user', None)
            if user is not None and user.is_authenticated:
                return getattr(user, 'organization', None)
        return get_current_organization()
