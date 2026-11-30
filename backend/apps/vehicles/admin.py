"""Django Admin configuration for Vehicle model."""
from django.contrib import admin

from apps.core.admin import SoftDeleteAdminMixin

from .models import Vehicle


@admin.register(Vehicle)
class VehicleAdmin(SoftDeleteAdminMixin):
    list_display = (
        'plate',
        'brand',
        'model',
        'year',
        'team',
        'is_available',
        'organization',
        'is_deleted',
    )
    list_filter = ('is_available', 'is_deleted', 'brand', 'year', 'organization')
    search_fields = ('plate', 'model', 'brand', 'color')
    readonly_fields = ('id', 'created_at', 'updated_at')
