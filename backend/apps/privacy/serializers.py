"""
Serializers for LGPD privacy compliance models.
"""
from rest_framework import serializers

from apps.core.serializers import TenantModelSerializer

from .models import ConsentRecord, DataSubjectRequest, PrivacyIncident
from .services import calculate_anpd_deadline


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
        read_only_fields = [
            'id',
            'status',
            'completed_at',
            'handled_by',
            'handled_by_name',
            'response_notes',
            'created_at',
            'updated_at',
        ]

    def to_internal_value(self, data):
        protected_fields = {'status', 'completed_at', 'handled_by', 'response_notes'}
        attempted = protected_fields.intersection(data.keys())
        if attempted:
            raise serializers.ValidationError({
                field: 'Este campo é controlado pelas ações específicas do fluxo LGPD.'
                for field in sorted(attempted)
            })
        return super().to_internal_value(data)

    def validate(self, attrs):
        attrs = super().validate(attrs)
        org = self.get_target_organization(attrs)
        handled_by = attrs.get('handled_by', getattr(self.instance, 'handled_by', None))
        if handled_by is not None and org is not None and handled_by.organization_id != org.id:
            raise serializers.ValidationError(
                {'handled_by': 'Responsável pertence a outra organização.'}
            )
        return attrs


class CorrectionResolutionSerializer(serializers.Serializer):
    """Evidence required to confirm a correction performed outside this endpoint."""

    evidence = serializers.CharField(
        min_length=10,
        max_length=2000,
        trim_whitespace=True,
        help_text='Descreva a alteração realizada e informe referência verificável (ex.: ID do registro/ticket).',
    )

    def validate_evidence(self, value):
        if len(value.strip()) < 10:
            raise serializers.ValidationError('Informe uma evidência concreta da correção realizada.')
        return value.strip()


class SelfServiceDSRSerializer(serializers.ModelSerializer):
    """Serializer for authenticated data subjects to submit and track their own LGPD requests."""

    class Meta:
        model = DataSubjectRequest
        fields = [
            'id',
            'request_type',
            'status',
            'description',
            'due_date',
            'completed_at',
            'response_notes',
            'created_at',
        ]
        read_only_fields = ['id', 'status', 'due_date', 'completed_at', 'response_notes', 'created_at']


class ConsentRecordSerializer(TenantModelSerializer):
    """Immutable-evidence serializer for ConsentRecord (use /revoke/ to revoke)."""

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
        read_only_fields = [
            'id',
            'is_granted',
            'granted_at',
            'revoked_at',
            'ip_address',
            'created_at',
            'updated_at',
        ]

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
    """Serializer for PrivacyIncident reporting and ANPD deadline tracking."""

    reported_by_name = serializers.CharField(
        source='reported_by.full_name',
        read_only=True,
        default=None,
    )
    anpd_notification_deadline = serializers.SerializerMethodField()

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
            'anpd_notification_deadline',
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
        read_only_fields = ['id', 'anpd_notification_deadline', 'created_at', 'updated_at']

    def get_anpd_notification_deadline(self, obj):
        deadline = calculate_anpd_deadline(obj.detected_at)
        return deadline.isoformat() if deadline else None

    def validate_affected_data_categories(self, value):
        if value is None:
            return []
        if not isinstance(value, list):
            raise serializers.ValidationError('Informe uma lista JSON para categorias afetadas.')
        return value
"