"""Django Admin configuration for Customer model."""
from django.contrib import admin

from apps.core.admin import SoftDeleteAdminMixin

from .models import Customer


@admin.register(Customer)
class CustomerAdmin(SoftDeleteAdminMixin):
    list_display = (
        'name',
        'trade_name',
        'cnpj',
        'city',
        'state',
        'organization',
        'is_active',
        'is_deleted',
    )
    list_filter = ('is_active', 'is_deleted', 'state', 'organization')
    search_fields = ('name', 'trade_name', 'cnpj', 'email', 'contact_name')
    readonly_fields = ('id', 'created_at', 'updated_at')
