"""
Ticket and TicketHistory models with auto-generated protocol, SLA defaults, and status workflow.
"""
import secrets
from datetime import timedelta

from django.conf import settings
from django.db import models
from django.utils import timezone

from apps.core.models import OrganizationMixin, TimeStampedModel


class Ticket(OrganizationMixin, TimeStampedModel):
    """Service Desk ticket representing a maintenance request."""

    class Category(models.TextChoices):
        CFTV = 'CFTV', 'CFTV'
        ALARM = 'ALARM', 'Alarme'
        ACCESS_CONTROL = 'ACCESS_CONTROL', 'Controle de Acesso'
        NETWORK = 'NETWORK', 'Redes'
        GENERAL = 'GENERAL', 'Geral'

    class TicketType(models.TextChoices):
        PREVENTIVE = 'PREVENTIVE', 'Preventiva'
        CORRECTIVE = 'CORRECTIVE', 'Corretiva'

    class Priority(models.TextChoices):
        LOW = 'LOW', 'Baixa'
        MEDIUM = 'MEDIUM', 'Média'
        HIGH = 'HIGH', 'Alta'
        CRITICAL = 'CRITICAL', 'Crítica'

    class Status(models.TextChoices):
        OPEN = 'OPEN', 'Aberto'
        TRIAGE = 'TRIAGE', 'Em Triagem'
        SCHEDULED = 'SCHEDULED', 'Agendado'
        IN_PROGRESS = 'IN_PROGRESS', 'Em Andamento'
        WAITING_VALIDATION = 'WAITING_VALIDATION', 'Aguardando Validação'
        COMPLETED = 'COMPLETED', 'Concluído'
        CANCELLED = 'CANCELLED', 'Cancelado'

    VALID_TRANSITIONS = {
        Status.OPEN: [Status.TRIAGE, Status.SCHEDULED, Status.IN_PROGRESS, Status.CANCELLED],
        Status.TRIAGE: [Status.OPEN, Status.SCHEDULED, Status.IN_PROGRESS, Status.CANCELLED],
        Status.SCHEDULED: [Status.TRIAGE, Status.IN_PROGRESS, Status.CANCELLED],
        Status.IN_PROGRESS: [
            Status.WAITING_VALIDATION,
            Status.SCHEDULED,
            Status.COMPLETED,
            Status.CANCELLED,
        ],
        Status.WAITING_VALIDATION: [Status.IN_PROGRESS, Status.COMPLETED, Status.CANCELLED],
        Status.COMPLETED: [],
        Status.CANCELLED: [Status.OPEN],
    }

    DEFAULT_SLA_HOURS = {
        Priority.CRITICAL: 4,
        Priority.HIGH: 8,
        Priority.MEDIUM: 24,
        Priority.LOW: 72,
    }

    protocol = models.CharField(
        max_length=30,
        unique=True,
        editable=False,
        db_index=True,
        verbose_name='Protocolo',
    )
    customer = models.ForeignKey(
        'customers.Customer',
        on_delete=models.PROTECT,
        related_name='tickets',
        verbose_name='Cliente',
    )
    category = models.CharField(
        max_length=30,
        choices=Category.choices,
        default=Category.GENERAL,
        db_index=True,
        verbose_name='Categoria',
    )
    type = models.CharField(
        max_length=20,
        choices=TicketType.choices,
        default=TicketType.CORRECTIVE,
        db_index=True,
        verbose_name='Tipo',
    )
    priority = models.CharField(
        max_length=20,
        choices=Priority.choices,
        default=Priority.MEDIUM,
        db_index=True,
        verbose_name='Prioridade',
    )
    status = models.CharField(
        max_length=30,
        choices=Status.choices,
        default=Status.OPEN,
        db_index=True,
        verbose_name='Status',
    )
    assigned_team = models.ForeignKey(
        'teams.Team',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='assigned_tickets',
        verbose_name='Equipe Responsável',
    )
    assigned_technician = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='assigned_tickets',
        verbose_name='Técnico Responsável',
    )
    sla_deadline = models.DateTimeField(null=True, blank=True, verbose_name='Prazo SLA')
    title = models.CharField(max_length=255, blank=True, default='', verbose_name='Título')
    description = models.TextField(verbose_name='Descrição')
    requester_name = models.CharField(
        max_length=255,
        blank=True,
        default='',
        verbose_name='Nome do Solicitante',
    )
    requester_phone = models.CharField(
        max_length=20,
        blank=True,
        default='',
        verbose_name='Telefone do Solicitante',
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='created_tickets',
        verbose_name='Criado por',
    )

    class Meta(TimeStampedModel.Meta):
        verbose_name = 'Chamado'
        verbose_name_plural = 'Chamados'
        ordering = ['-created_at']

    def __str__(self) -> str:
        return f'{self.protocol} - {self.customer.name}'

    @property
    def is_sla_overdue(self) -> bool:
        if not self.sla_deadline:
            return False
        if self.status in (self.Status.COMPLETED, self.Status.CANCELLED):
            return False
        return timezone.now() > self.sla_deadline

    def can_transition_to(self, new_status: str) -> bool:
        if new_status == self.status:
            return True
        return new_status in self.VALID_TRANSITIONS.get(self.status, [])

    @classmethod
    def generate_protocol(cls) -> str:
        date_part = timezone.localtime(timezone.now()).strftime('%Y%m%d')
        while True:
            suffix = secrets.token_hex(3).upper()
            candidate = f'FWG-{date_part}-{suffix}'
            if not cls.all_objects.filter(protocol=candidate).exists():
                return candidate

    def save(self, *args, **kwargs):
        if not self.protocol:
            self.protocol = self.generate_protocol()
        if self._state.adding and self.sla_deadline is None:
            hours = self.DEFAULT_SLA_HOURS.get(self.priority, 24)
            self.sla_deadline = timezone.now() + timedelta(hours=hours)
        super().save(*args, **kwargs)


class TicketHistory(OrganizationMixin, TimeStampedModel):
    """Immutable change log for Ticket field updates and workflow transitions."""

    ticket = models.ForeignKey(
        Ticket,
        on_delete=models.CASCADE,
        related_name='history',
        verbose_name='Chamado',
    )
    changed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='ticket_changes',
        verbose_name='Alterado por',
    )
    field_changed = models.CharField(max_length=100, verbose_name='Campo Alterado')
    old_value = models.TextField(blank=True, default='', verbose_name='Valor Anterior')
    new_value = models.TextField(blank=True, default='', verbose_name='Novo Valor')
    notes = models.TextField(blank=True, default='', verbose_name='Observações')

    class Meta(TimeStampedModel.Meta):
        verbose_name = 'Histórico do Chamado'
        verbose_name_plural = 'Históricos dos Chamados'
        ordering = ['-created_at']

    def __str__(self) -> str:
        return f'{self.ticket.protocol}: {self.field_changed} ({self.old_value} -> {self.new_value})'

    def save(self, *args, **kwargs):
        if self.ticket_id and not self.organization_id:
            self.organization_id = self.ticket.organization_id
        super().save(*args, **kwargs)
