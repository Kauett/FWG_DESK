"""Admin configuration for Organization model."""
from django.contrib import admin

from apps.core.admin import SoftDeleteAdminMixin

from .models import Organization


@admin.register(Organization)
class OrganizationAdmin(SoftDeleteAdminMixin):
    list_display = ('name', 'slug', 'cnpj', 'email', 'phone', 'is_active', 'is_deleted', 'created_at')
    list_filter = ('is_active', 'is_deleted', 'created_at')
    search_fields = ('name', 'slug', 'cnpj', 'email')
    prepopulated_fields = {'slug': ('name',)}
    readonly_fields = ('id', 'created_at', 'updated_at')
