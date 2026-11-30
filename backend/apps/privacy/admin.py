"""Django Admin configuration for LGPD privacy models."""
from django.contrib import admin

from apps.core.admin import SoftDeleteAdminMixin

from .models import ConsentRecord, DataSubjectRequest, PrivacyIncident


@admin.register(DataSubjectRequest)
class DataSubjectRequestAdmin(SoftDeleteAdminMixin):
    list_display = (
        'requester_name',
        'requester_email',
        'request_type',
        'status',
        'due_date',
        'handled_by',
        'organization',
        'is_deleted',
    )
    list_filter = ('request_type', 'status', 'is_deleted', 'organization')
    search_fields = ('requester_name', 'requester_email', 'requester_document')
    readonly_fields = ('id', 'created_at', 'updated_at')


@admin.register(ConsentRecord)
class ConsentRecordAdmin(SoftDeleteAdminMixin):
    list_display = (
        'subject_email',
        'purpose',
        'policy_version',
        'is_granted',
        'granted_at',
        'revoked_at',
        'organization',
        'is_deleted',
    )
    list_filter = ('is_granted', 'policy_version', 'is_deleted', 'organization')
    search_fields = ('subject_email', 'purpose')
    readonly_fields = ('id', 'created_at', 'updated_at')


@admin.register(PrivacyIncident)
class PrivacyIncidentAdmin(SoftDeleteAdminMixin):
    list_display = (
        'title',
        'severity',
        'status',
        'detected_at',
        'notified_authority',
        'notified_subjects',
        'organization',
        'is_deleted',
    )
    list_filter = ('severity', 'status', 'notified_authority', 'notified_subjects', 'is_deleted', 'organization')
    search_fields = ('title', 'description', 'mitigation_steps')
    readonly_fields = ('id', 'created_at', 'updated_at')
