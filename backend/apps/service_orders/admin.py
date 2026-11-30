"""Django Admin configuration for ServiceOrder models."""
from django.contrib import admin

from apps.core.admin import SoftDeleteAdminMixin

from .models import ServiceOrder, ServiceOrderPhoto


class ServiceOrderPhotoInline(admin.TabularInline):
    model = ServiceOrderPhoto
    extra = 0
    readonly_fields = ('uploaded_by', 'created_at')


@admin.register(ServiceOrder)
class ServiceOrderAdmin(SoftDeleteAdminMixin):
    list_display = (
        'order_number',
        'ticket',
        'technician',
        'status',
        'customer_signature',
        'started_at',
        'completed_at',
        'organization',
        'is_deleted',
    )
    list_filter = ('status', 'customer_signature', 'is_deleted', 'organization')
    search_fields = ('order_number', 'ticket__protocol', 'technician__email', 'diagnosis', 'solution')
    readonly_fields = ('id', 'order_number', 'created_at', 'updated_at')
    inlines = [ServiceOrderPhotoInline]


@admin.register(ServiceOrderPhoto)
class ServiceOrderPhotoAdmin(SoftDeleteAdminMixin):
    list_display = ('service_order', 'caption', 'uploaded_by', 'organization', 'created_at')
    list_filter = ('organization', 'is_deleted')
    readonly_fields = ('id', 'created_at', 'updated_at')
