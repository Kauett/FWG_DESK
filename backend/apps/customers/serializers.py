"""
Serializers for Customer CRUD.
"""
from rest_framework import serializers

from apps.core.serializers import TenantModelSerializer

from .models import Customer


class CustomerSerializer(TenantModelSerializer):
    """Serializer for tenant-scoped Customer records."""

    document = serializers.CharField(source='cnpj', read_only=True)

    class Meta:
        model = Customer
        fields = [
            'id',
            'organization',
            'name',
            'trade_name',
            'cnpj',
            'document',
            'email',
            'phone',
            'address',
            'city',
            'state',
            'zip_code',
            'notes',
            'contact_name',
            'contact_phone',
            'contact_email',
            'is_active',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']

    def to_internal_value(self, data):
        data_copy = data.copy() if hasattr(data, 'copy') else dict(data)
        raw_doc = data_copy.pop('document', None)
        if isinstance(raw_doc, list):
            raw_doc = raw_doc[0] if raw_doc else None
        if raw_doc is not None and not data_copy.get('cnpj'):
            data_copy['cnpj'] = raw_doc
        return super().to_internal_value(data_copy)

    def validate(self, attrs):
        attrs = super().validate(attrs)
        cnpj = attrs.get('cnpj', self.instance.cnpj if self.instance else '')
        org = self.get_target_organization(attrs)
        if cnpj and org is not None:
            qs = Customer.all_objects.filter(
                organization=org,
                cnpj=cnpj,
                is_deleted=False,
            )
            if self.instance is not None:
                qs = qs.exclude(pk=self.instance.pk)
            if qs.exists():
                raise serializers.ValidationError(
                    {'cnpj': 'Já existe um cliente ativo com este CNPJ/CPF nesta organização.'}
                )
        return attrs
