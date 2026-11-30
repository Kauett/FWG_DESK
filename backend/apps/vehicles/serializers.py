"""
Serializers for Vehicle fleet management.
"""
from rest_framework import serializers

from apps.core.serializers import TenantModelSerializer

from .models import Vehicle


class VehicleSerializer(TenantModelSerializer):
    """Serializer for fleet Vehicle CRUD."""

    team_name = serializers.CharField(source='team.name', read_only=True, default=None)
    status = serializers.CharField(required=False, write_only=True)

    class Meta:
        model = Vehicle
        fields = [
            'id',
            'organization',
            'plate',
            'model',
            'brand',
            'year',
            'color',
            'team',
            'team_name',
            'is_available',
            'status',
            'notes',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']

    def to_internal_value(self, data):
        data_copy = data.copy() if hasattr(data, 'copy') else dict(data)
        raw_status = data_copy.pop('status', None)
        if isinstance(raw_status, list):
            raw_status = raw_status[0] if raw_status else None
        if raw_status is not None and 'is_available' not in data_copy:
            data_copy['is_available'] = str(raw_status).upper() in ('AVAILABLE', 'DISPONIVEL', 'TRUE', '1')
        return super().to_internal_value(data_copy)

    def validate_plate(self, value):
        return value.strip().upper()

    def validate(self, attrs):
        attrs.pop('status', None)
        attrs = super().validate(attrs)
        org = self.get_target_organization(attrs)
        plate = attrs.get('plate', getattr(self.instance, 'plate', None))
        team = attrs.get('team', getattr(self.instance, 'team', None))

        if team is not None and org is not None and team.organization_id != org.id:
            raise serializers.ValidationError({'team': 'Equipe pertence a outra organização.'})

        if plate and org is not None:
            qs = Vehicle.all_objects.filter(
                organization=org,
                plate__iexact=plate,
                is_deleted=False,
            )
            if self.instance is not None:
                qs = qs.exclude(pk=self.instance.pk)
            if qs.exists():
                raise serializers.ValidationError(
                    {'plate': 'Já existe um veículo ativo com esta placa nesta organização.'}
                )
        return attrs
