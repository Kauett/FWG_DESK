"""
Serializers for ServiceOrder and ServiceOrderPhoto.
"""
from rest_framework import serializers

from apps.core.serializers import TenantModelSerializer

from .models import ServiceOrder, ServiceOrderPhoto


class ServiceOrderPhotoSerializer(TenantModelSerializer):
    """Serializer for uploaded service order photos."""

    uploaded_by_name = serializers.CharField(
        source='uploaded_by.full_name',
        read_only=True,
        default=None,
    )

    class Meta:
        model = ServiceOrderPhoto
        fields = [
            'id',
            'organization',
            'service_order',
            'image',
            'caption',
            'uploaded_by',
            'uploaded_by_name',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'service_order', 'uploaded_by', 'created_at', 'updated_at']


class ServiceOrderSerializer(TenantModelSerializer):
    """Serializer for ServiceOrder CRUD with tenant and relationship validation."""

    ticket_protocol = serializers.CharField(source='ticket.protocol', read_only=True)
    customer_name = serializers.CharField(source='ticket.customer.name', read_only=True)
    technician_name = serializers.CharField(source='technician.full_name', read_only=True)
    photo_files = ServiceOrderPhotoSerializer(many=True, read_only=True)

    class Meta:
        model = ServiceOrder
        fields = [
            'id',
            'organization',
            'order_number',
            'ticket',
            'ticket_protocol',
            'customer_name',
            'schedule',
            'technician',
            'technician_name',
            'status',
            'diagnosis',
            'solution',
            'materials_used',
            'started_at',
            'completed_at',
            'customer_signature',
            'customer_signer_name',
            'photos',
            'photo_files',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'order_number', 'created_at', 'updated_at']

    def validate_photos(self, value):
        if value is None:
            return []
        if not isinstance(value, list):
            raise serializers.ValidationError('O campo photos deve ser uma lista JSON.')
        return value

    def validate(self, attrs):
        attrs = super().validate(attrs)
        org = self.get_target_organization(attrs)

        ticket = attrs.get('ticket', getattr(self.instance, 'ticket', None))
        schedule = attrs.get('schedule', getattr(self.instance, 'schedule', None))
        technician = attrs.get('technician', getattr(self.instance, 'technician', None))
        started_at = attrs.get('started_at', getattr(self.instance, 'started_at', None))
        completed_at = attrs.get('completed_at', getattr(self.instance, 'completed_at', None))

        if org is not None:
            if ticket is not None and ticket.organization_id != org.id:
                raise serializers.ValidationError({'ticket': 'Chamado pertence a outra organização.'})
            if schedule is not None and schedule.organization_id != org.id:
                raise serializers.ValidationError(
                    {'schedule': 'Agendamento pertence a outra organização.'}
                )
            if technician is not None and technician.organization_id != org.id:
                raise serializers.ValidationError({'technician': 'Técnico pertence a outra organização.'})

        if schedule is not None and ticket is not None and schedule.ticket_id != ticket.id:
            raise serializers.ValidationError(
                {'schedule': 'O agendamento selecionado não pertence ao chamado informado.'}
            )

        if started_at and completed_at and completed_at < started_at:
            raise serializers.ValidationError(
                {'completed_at': 'A data de conclusão não pode ser anterior ao início.'}
            )
        return attrs


class ServiceOrderCompleteSerializer(serializers.Serializer):
    """Input serializer for completing a ServiceOrder."""

    diagnosis = serializers.CharField(required=False, allow_blank=True)
    solution = serializers.CharField(required=False, allow_blank=True)
    materials_used = serializers.CharField(required=False, allow_blank=True)
    customer_signature = serializers.BooleanField(required=False)
    customer_signer_name = serializers.CharField(required=False, allow_blank=True)
    photos = serializers.ListField(required=False)


class ServiceOrderPhotoUploadSerializer(serializers.Serializer):
    """Input serializer for uploading a photo to a ServiceOrder."""

    image = serializers.ImageField()
    caption = serializers.CharField(required=False, allow_blank=True, default='')
