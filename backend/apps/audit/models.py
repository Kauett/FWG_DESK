"""
AuditLog model capturing user actions, model mutations, and request metadata.
"""
from django.conf import settings
from django.db import models
from django.utils import timezone

from apps.core.models import OrganizationMixin, TimeStampedModel


class AuditLog(OrganizationMixin, TimeStampedModel):
    """Audit trail entry for system actions and entity changes."""

    class Action(models.TextChoices):
        CREATE = 'CREATE', 'Criação'
        UPDATE = 'UPDATE', 'Atualização'
        DELETE = 'DELETE', 'Exclusão'
        RESTORE = 'RESTORE', 'Restauração'
        LOGIN = 'LOGIN', 'Login'
        LOGOUT = 'LOGOUT', 'Logout'
        EXPORT = 'EXPORT', 'Exportação'
        OTHER = 'OTHER', 'Outro'

    organization = models.ForeignKey(
        'organizations.Organization',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='audit_logs',
        verbose_name='Organização',
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='audit_logs',
        verbose_name='Usuário',
    )
    action = models.CharField(
        max_length=30,
        choices=Action.choices,
        default=Action.OTHER,
        db_index=True,
        verbose_name='Ação',
    )
    model_name = models.CharField(max_length=100, db_index=True, verbose_name='Modelo')
    object_id = models.CharField(max_length=64, blank=True, default='', db_index=True, verbose_name='ID do Objeto')
    changes = models.JSONField(default=dict, blank=True, verbose_name='Alterações')
    ip_address = models.GenericIPAddressField(null=True, blank=True, verbose_name='Endereço IP')
    user_agent = models.CharField(max_length=500, blank=True, default='', verbose_name='User-Agent')
    timestamp = models.DateTimeField(default=timezone.now, db_index=True, verbose_name='Data/Hora')

    class Meta(TimeStampedModel.Meta):
        verbose_name = 'Log de Auditoria'
        verbose_name_plural = 'Logs de Auditoria'
        ordering = ['-timestamp']

    def __str__(self) -> str:
        return f'[{self.timestamp:%Y-%m-%d %H:%M:%S}] {self.action} {self.model_name} ({self.object_id})'
