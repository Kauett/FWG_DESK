"""
Serializers for LGPD privacy compliance models.
"""
from rest_framework import serializers

from apps.core.serializers import TenantModelSerializer

from .models import ConsentRecord, DataSubjectRequest, PrivacyIncident


class DataSubjectRequestSerializer(TenantModelSerializer):
    """Serializer for DataSubjectRequest management."""

    handled_by_name = serializers.CharField(
        source='handled_by.full_name',
        read_only=True,
        default=None,
    )

    class Meta:
        model = DataSubjectRequest
        fields = [
            'id',
            'organization',
            'requester_name',
            'requester_email',
            'requester_document',
            'request_type',
            'status',
            'description',
            'due_date',
            'completed_at',
            'handled_by',
            'handled_by_name',
            'response_notes',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']

    def validate(self, attrs):
        attrs = super().validate(attrs)
        org = self.get_target_organization(attrs)
        handled_by = attrs.get('handled_by', getattr(self.instance, 'handled_by', None))
        if handled_by is not None and org is not None and handled_by.organization_id != org.id:
            raise serializers.ValidationError(
                {'handled_by': 'Responsável pertence a outra organização.'}
            )
        return attrs


class ConsentRecordSerializer(TenantModelSerializer):
    """Serializer for ConsentRecord tracking."""

    class Meta:
        model = ConsentRecord
        fields = [
            'id',
            'organization',
            'user',
            'customer',
            'subject_email',
            'purpose',
            'policy_version',
            'is_granted',
            'granted_at',
            'revoked_at',
            'ip_address',
            'metadata',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']

    def validate(self, attrs):
        attrs = super().validate(attrs)
        org = self.get_target_organization(attrs)
        user = attrs.get('user', getattr(self.instance, 'user', None))
        customer = attrs.get('customer', getattr(self.instance, 'customer', None))
        if org is not None:
            if user is not None and user.organization_id != org.id:
                raise serializers.ValidationError({'user': 'Usuário pertence a outra organização.'})
            if customer is not None and customer.organization_id != org.id:
                raise serializers.ValidationError({'customer': 'Cliente pertence a outra organização.'})
        return attrs


class PrivacyIncidentSerializer(TenantModelSerializer):
    """Serializer for PrivacyIncident reporting and tracking."""

    reported_by_name = serializers.CharField(
        source='reported_by.full_name',
        read_only=True,
        default=None,
    )

    class Meta:
        model = PrivacyIncident
        fields = [
            'id',
            'organization',
            'title',
            'description',
            'severity',
            'status',
            'detected_at',
            'reported_by',
            'reported_by_name',
            'affected_data_categories',
            'estimated_affected_subjects',
            'notified_authority',
            'notified_subjects',
            'authority_notified_at',
            'mitigation_steps',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']

    def validate_affected_data_categories(self, value):
        if value is None:
            return []
        if not isinstance(value, list):
            raise serializers.ValidationError('Informe uma lista JSON para categorias afetadas.')
        return value
