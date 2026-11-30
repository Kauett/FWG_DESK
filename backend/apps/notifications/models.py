"""
Notification model for user alerts across channels.
"""
from django.conf import settings
from django.db import models
from django.utils import timezone

from apps.core.models import OrganizationMixin, TimeStampedModel


class Notification(OrganizationMixin, TimeStampedModel):
    """Notification delivered to a tenant user."""

    class NotificationType(models.TextChoices):
        INFO = 'INFO', 'Informativa'
        TICKET_ASSIGNED = 'TICKET_ASSIGNED', 'Chamado Atribuído'
        TICKET_STATUS = 'TICKET_STATUS', 'Atualização de Chamado'
        SCHEDULE_REMINDER = 'SCHEDULE_REMINDER', 'Lembrete de Agendamento'
        SLA_WARNING = 'SLA_WARNING', 'Alerta de SLA'
        SERVICE_ORDER = 'SERVICE_ORDER', 'Ordem de Serviço'
        SYSTEM = 'SYSTEM', 'Sistema'

    class Channel(models.TextChoices):
        IN_APP = 'IN_APP', 'In-App'
        EMAIL = 'EMAIL', 'E-mail'
        PUSH = 'PUSH', 'Push'

    recipient = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='notifications',
        verbose_name='Destinatário',
    )
    title = models.CharField(max_length=255, verbose_name='Título')
    message = models.TextField(verbose_name='Mensagem')
    notification_type = models.CharField(
        max_length=30,
        choices=NotificationType.choices,
        default=NotificationType.INFO,
        db_index=True,
        verbose_name='Tipo',
    )
    channel = models.CharField(
        max_length=20,
        choices=Channel.choices,
        default=Channel.IN_APP,
        verbose_name='Canal',
    )
    is_read = models.BooleanField(default=False, db_index=True, verbose_name='Lida')
    read_at = models.DateTimeField(null=True, blank=True, verbose_name='Lida em')
    related_model = models.CharField(
        max_length=100,
        blank=True,
        default='',
        verbose_name='Modelo Relacionado',
    )
    related_object_id = models.UUIDField(
        null=True,
        blank=True,
        verbose_name='ID do Objeto Relacionado',
    )
    metadata = models.JSONField(default=dict, blank=True, verbose_name='Metadados')

    class Meta(TimeStampedModel.Meta):
        verbose_name = 'Notificação'
        verbose_name_plural = 'Notificações'
        ordering = ['-created_at']

    def __str__(self) -> str:
        return f'{self.title} -> {self.recipient}'

    def mark_as_read(self) -> None:
        if not self.is_read:
            self.is_read = True
            self.read_at = timezone.now()
            self.save(update_fields=['is_read', 'read_at', 'updated_at'])
