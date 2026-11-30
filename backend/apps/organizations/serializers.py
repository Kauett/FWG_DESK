"""
Serializers for Organization management.
"""
from rest_framework import serializers

from apps.core.media_utils import validate_and_strip_image_metadata
from apps.core.serializers import TimeStampedModelSerializer

from .models import Organization


class OrganizationSerializer(TimeStampedModelSerializer):
    """Serializer for creating, reading, and updating tenant organizations."""

    slug = serializers.SlugField(required=False, allow_blank=True, max_length=255)

    class Meta:
        model = Organization
        fields = [
            'id',
            'name',
            'slug',
            'cnpj',
            'address',
            'phone',
            'email',
            'logo',
            'settings',
            'is_active',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']

    def validate_logo(self, value):
        if value:
            return validate_and_strip_image_metadata(value)
        return value

    def validate_settings(self, value):
        if value is None:
            return {}
        if not isinstance(value, dict):
            raise serializers.ValidationError('O campo settings deve ser um objeto JSON.')
        return value
