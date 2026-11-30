"""
Core Django Admin mixins supporting soft-deleted records.
"""
from django.contrib import admin


class SoftDeleteAdminMixin(admin.ModelAdmin):
    """Admin mixin exposing soft-deleted records and a bulk restore action."""

    actions = ['restore_selected']

    def get_queryset(self, request):
        model = self.model
        if hasattr(model, 'all_objects'):
            qs = model.all_objects.get_queryset()
        else:
            qs = super().get_queryset(request)
        ordering = self.get_ordering(request)
        if ordering:
            qs = qs.order_by(*ordering)
        return qs

    @admin.action(description='Restaurar registros selecionados')
    def restore_selected(self, request, queryset):
        updated = queryset.update(is_deleted=False)
        self.message_user(request, f'{updated} registro(s) restaurado(s) com sucesso.')
