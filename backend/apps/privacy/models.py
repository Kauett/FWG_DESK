"""
LGPD privacy compliance models: DataSubjectRequest, ConsentRecord, and PrivacyIncident.
"""
from datetime import timedelta

from django.conf import settings
from django.db import models
from django.utils import timezone

from apps.core.models import OrganizationMixin, TimeStampedModel


class DataSubjectRequest(OrganizationMixin, TimeStampedModel):
    """Solicitação do titular de dados pessoais (LGPD Art. 18)."""

    class RequestType(models.TextChoices):
        ACCESS = 'ACCESS', 'Acesso aos Dados'
        CORRECTION = 'CORRECTION', 'Correção de Dados'
        DELETION = 'DELETION', 'Eliminação / Anonimização'
        PORTABILITY = 'PORTABILITY', 'Portabilidade'
        REVOCATION = 'REVOCATION', 'Revogação de Consentimento'
        INFORMATION = 'INFORMATION', 'Informação sobre Compartilhamento'

    class Status(models.TextChoices):
        PENDING = 'PENDING', 'Pendente'
        IN_REVIEW = 'IN_REVIEW', 'Em Análise'
        COMPLETED = 'COMPLETED', 'Concluída'
        REJECTED = 'REJECTED', 'Indeferida'

    requester_name = models.CharField(max_length=255, verbose_name='Nome do Titular')
    requester_email = models.EmailField(verbose_name='E-mail do Titular')
    requester_document = models.CharField(
        max_length=20,
        blank=True,
        default='',
        verbose_name='CPF / CNPJ do Titular',
    )
    request_type = models.CharField(
        max_length=30,
        choices=RequestType.choices,
        default=RequestType.ACCESS,
        db_index=True,
        verbose_name='Tipo de Solicitação',
    )
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.PENDING,
        db_index=True,
        verbose_name='Status',
    )
    description = models.TextField(blank=True, default='', verbose_name='Descrição')
    due_date = models.DateField(null=True, blank=True, verbose_name='Prazo Legal')
    completed_at = models.DateTimeField(null=True, blank=True, verbose_name='Concluída em')
    handled_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='handled_dsr_requests',
        verbose_name='Responsável',
    )
    response_notes = models.TextField(blank=True, default='', verbose_name='Resposta / Justificativa')

    class Meta(TimeStampedModel.Meta):
        verbose_name = 'Solicitação de Titular (LGPD)'
        verbose_name_plural = 'Solicitações de Titulares (LGPD)'
        ordering = ['-created_at']

    def __str__(self) -> str:
        return f'{self.get_request_type_display()} - {self.requester_name} ({self.status})'

    def save(self, *args, **kwargs):
        if self._state.adding and self.due_date is None:
            self.due_date = (timezone.localdate() + timedelta(days=15))
        super().save(*args, **kwargs)


class ConsentRecord(OrganizationMixin, TimeStampedModel):
    """Registro de consentimento concedido ou revogado pelo titular (LGPD Art. 8)."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='consent_records',
        verbose_name='Usuário',
    )
    customer = models.ForeignKey(
        'customers.Customer',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='consent_records',
        verbose_name='Cliente',
    )
    subject_email = models.EmailField(db_index=True, verbose_name='E-mail do Titular')
    purpose = models.CharField(max_length=255, verbose_name='Finalidade')
    policy_version = models.CharField(max_length=50, default='1.0', verbose_name='Versão da Política')
    is_granted = models.BooleanField(default=True, db_index=True, verbose_name='Consentimento Ativo')
    granted_at = models.DateTimeField(default=timezone.now, verbose_name='Concedido em')
    revoked_at = models.DateTimeField(null=True, blank=True, verbose_name='Revogado em')
    ip_address = models.GenericIPAddressField(null=True, blank=True, verbose_name='Endereço IP')
    metadata = models.JSONField(default=dict, blank=True, verbose_name='Metadados')

    class Meta(TimeStampedModel.Meta):
        verbose_name = 'Registro de Consentimento'
        verbose_name_plural = 'Registros de Consentimento'
        ordering = ['-granted_at']

    def __str__(self) -> str:
        state = 'Concedido' if self.is_granted else 'Revogado'
        return f'{self.subject_email} - {self.purpose} ({state})'

    def revoke(self) -> None:
        if self.is_granted:
            self.is_granted = False
            self.revoked_at = timezone.now()
            self.save(update_fields=['is_granted', 'revoked_at', 'updated_at'])


class PrivacyIncident(OrganizationMixin, TimeStampedModel):
    """Registro de incidente de segurança envolvendo dados pessoais (LGPD Art. 48)."""

    class Severity(models.TextChoices):
        LOW = 'LOW', 'Baixa'
        MEDIUM = 'MEDIUM', 'Média'
        HIGH = 'HIGH', 'Alta'
        CRITICAL = 'CRITICAL', 'Crítica'

    class Status(models.TextChoices):
        OPEN = 'OPEN', 'Aberto'
        INVESTIGATING = 'INVESTIGATING', 'Em Investigação'
        CONTAINED = 'CONTAINED', 'Contido'
        RESOLVED = 'RESOLVED', 'Resolvido'
        CLOSED = 'CLOSED', 'Encerrado'

    title = models.CharField(max_length=255, verbose_name='Título')
    description = models.TextField(verbose_name='Descrição do Incidente')
    severity = models.CharField(
        max_length=20,
        choices=Severity.choices,
        default=Severity.MEDIUM,
        db_index=True,
        verbose_name='Severidade',
    )
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.OPEN,
        db_index=True,
        verbose_name='Status',
    )
    detected_at = models.DateTimeField(default=timezone.now, verbose_name='Detectado em')
    reported_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='reported_privacy_incidents',
        verbose_name='Reportado por',
    )
    affected_data_categories = models.JSONField(
        default=list,
        blank=True,
        verbose_name='Categorias de Dados Afetadas',
    )
    estimated_affected_subjects = models.PositiveIntegerField(
        default=0,
        verbose_name='Titulares Afetados (Estimativa)',
    )
    notified_authority = models.BooleanField(default=False, verbose_name='ANPD Notificada')
    notified_subjects = models.BooleanField(default=False, verbose_name='Titulares Notificados')
    authority_notified_at = models.DateTimeField(
        null=True,
        blank=True,
        verbose_name='Data de Notificação à ANPD',
    )
    mitigation_steps = models.TextField(
        blank=True,
        default='',
        verbose_name='Medidas de Mitigação',
    )

    class Meta(TimeStampedModel.Meta):
        verbose_name = 'Incidente de Privacidade'
        verbose_name_plural = 'Incidentes de Privacidade'
        ordering = ['-detected_at']

    def __str__(self) -> str:
        return f'[{self.severity}] {self.title} ({self.status})'
