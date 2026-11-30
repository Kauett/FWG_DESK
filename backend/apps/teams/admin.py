"""Django Admin configuration for Team and TeamMember models."""
from django.contrib import admin

from apps.core.admin import SoftDeleteAdminMixin

from .models import Team, TeamMember


@admin.register(Team)
class TeamAdmin(SoftDeleteAdminMixin):
    list_display = ('name', 'region', 'organization', 'is_active', 'is_deleted', 'created_at')
    list_filter = ('is_active', 'is_deleted', 'region', 'organization')
    search_fields = ('name', 'region', 'description')
    readonly_fields = ('id', 'created_at', 'updated_at')


@admin.register(TeamMember)
class TeamMemberAdmin(SoftDeleteAdminMixin):
    list_display = ('team', 'user', 'is_leader', 'organization', 'is_deleted', 'created_at')
    list_filter = ('is_leader', 'is_deleted', 'team', 'organization')
    search_fields = ('team__name', 'user__email', 'user__first_name', 'user__last_name')
    readonly_fields = ('id', 'created_at', 'updated_at')
