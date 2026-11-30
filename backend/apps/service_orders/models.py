"""
ServiceOrder and ServiceOrderPhoto models for field execution records.
"""
import secrets

from django.conf import settings
from django.db import models
from django.utils import timezone

from apps.core.models import OrganizationMixin, TimeStampedModel


class ServiceOrder(OrganizationMixin, TimeStampedModel):
    """Technical service order executed in the field for a ticket."""

    class Status(models.TextChoices):
        PENDING = 'PENDING', 'Pendente'
        IN_PROGRESS = 'IN_PROGRESS', 'Em Andamento'
        COMPLETED = 'COMPLETED', 'Concluída'
        CANCELLED = 'CANCELLED', 'Cancelada'

    order_number = models.CharField(
        max_length=30,
        unique=True,
        editable=False,
        db_index=True,
        verbose_name='Número da OS',
    )
    ticket = models.ForeignKey(
        'tickets.Ticket',
        on_delete=models.CASCADE,
        related_name='service_orders',
        verbose_name='Chamado',
    )
    schedule = models.ForeignKey(
        'scheduling.Schedule',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='service_orders',
        verbose_name='Agendamento',
    )
    technician = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name='service_orders',
        verbose_name='Técnico',
    )
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.PENDING,
        db_index=True,
        verbose_name='Status',
    )
    diagnosis = models.TextField(blank=True, default='', verbose_name='Diagnóstico')
    solution = models.TextField(blank=True, default='', verbose_name='Solução Aplicada')
    materials_used = models.TextField(blank=True, default='', verbose_name='Materiais Utilizados')
    started_at = models.DateTimeField(null=True, blank=True, verbose_name='Iniciada em')
    completed_at = models.DateTimeField(null=True, blank=True, verbose_name='Concluída em')
    customer_signature = models.BooleanField(default=False, verbose_name='Assinatura do Cliente')
    customer_signer_name = models.CharField(
        max_length=255,
        blank=True,
        default='',
        verbose_name='Nome do Signatário',
    )
    photos = models.JSONField(default=list, blank=True, verbose_name='Fotos (URLs/Metadados)')

    class Meta(TimeStampedModel.Meta):
        verbose_name = 'Ordem de Serviço'
        verbose_name_plural = 'Ordens de Serviço'
        ordering = ['-created_at']

    def __str__(self) -> str:
        return f'{self.order_number} ({self.ticket.protocol})'

    @classmethod
    def generate_order_number(cls) -> str:
        date_part = timezone.localtime(timezone.now()).strftime('%Y%m%d')
        while True:
            suffix = secrets.token_hex(3).upper()
            candidate = f'OS-{date_part}-{suffix}'
            if not cls.all_objects.filter(order_number=candidate).exists():
                return candidate

    def save(self, *args, **kwargs):
        if not self.order_number:
            self.order_number = self.generate_order_number()
        if self.ticket_id and not self.organization_id:
            self.organization_id = self.ticket.organization_id
        super().save(*args, **kwargs)


class ServiceOrderPhoto(OrganizationMixin, TimeStampedModel):
    """Uploaded photo attachment belonging to a ServiceOrder."""

    service_order = models.ForeignKey(
        ServiceOrder,
        on_delete=models.CASCADE,
        related_name='photo_files',
        verbose_name='Ordem de Serviço',
    )
    image = models.ImageField(upload_to='service_orders/photos/', verbose_name='Foto')
    caption = models.CharField(max_length=255, blank=True, default='', verbose_name='Legenda')
    uploaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='uploaded_service_order_photos',
        verbose_name='Enviado por',
    )

    class Meta(TimeStampedModel.Meta):
        verbose_name = 'Foto da Ordem de Serviço'
        verbose_name_plural = 'Fotos das Ordens de Serviço'
        ordering = ['created_at']

    def __str__(self) -> str:
        return f'Foto {self.id} - {self.service_order.order_number}'

    def save(self, *args, **kwargs):
        if self.service_order_id and not self.organization_id:
            self.organization_id = self.service_order.organization_id
        super().save(*args, **kwargs)
