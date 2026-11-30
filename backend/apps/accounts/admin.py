"""Django Admin configuration for custom User model."""
from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin

from apps.core.admin import SoftDeleteAdminMixin

from .models import User


@admin.register(User)
class UserAdmin(SoftDeleteAdminMixin, BaseUserAdmin):
    list_display = (
        'email',
        'first_name',
        'last_name',
        'role',
        'organization',
        'is_active',
        'is_staff',
        'is_deleted',
    )
    list_filter = ('role', 'is_active', 'is_staff', 'is_superuser', 'is_deleted', 'organization')
    search_fields = ('email', 'first_name', 'last_name', 'phone')
    ordering = ('email',)
    readonly_fields = ('id', 'last_login', 'created_at', 'updated_at')

    fieldsets = (
        (None, {'fields': ('id', 'email', 'password')}),
        ('Informações Pessoais', {'fields': ('first_name', 'last_name', 'phone', 'avatar')}),
        ('Organização e Perfil', {'fields': ('organization', 'role')}),
        (
            'Permissões',
            {'fields': ('is_active', 'is_staff', 'is_superuser', 'is_deleted', 'groups', 'user_permissions')},
        ),
        ('Datas Importantes', {'fields': ('last_login', 'created_at', 'updated_at')}),
    )

    add_fieldsets = (
        (
            None,
            {
                'classes': ('wide',),
                'fields': (
                    'email',
                    'first_name',
                    'last_name',
                    'phone',
                    'organization',
                    'role',
                    'password1',
                    'password2',
                    'is_active',
                    'is_staff',
                ),
            },
        ),
    )
