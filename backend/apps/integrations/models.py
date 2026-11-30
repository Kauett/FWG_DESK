"""
Models for external integrations: Google Calendar API and WhatsApp Business Cloud API.
"""
from django.conf import settings
from django.db import models
from django.db.models import Q

from apps.core.models import OrganizationMixin, TimeStampedModel


class Integration(OrganizationMixin, TimeStampedModel):
    """Per-organization external integration configuration and health state."""

    class Provider(models.TextChoices):
        GOOGLE_CALENDAR = 'GOOGLE_CALENDAR', 'Google Calendar'
        WHATSAPP_CLOUD = 'WHATSAPP_CLOUD', 'WhatsApp Business (Meta Cloud API)'

    class Status(models.TextChoices):
        DISCONNECTED = 'DISCONNECTED', 'Desconectado'
        CONNECTED = 'CONNECTED', 'Conectado'
        ERROR = 'ERROR', 'Erro'

    provider = models.CharField(
        max_length=40,
        choices=Provider.choices,
        db_index=True,
        verbose_name='Provedor',
    )
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.DISCONNECTED,
        db_index=True,
        verbose_name='Status',
    )
    is_enabled = models.BooleanField(default=False, verbose_name='Ativa')
    config = models.JSONField(
        default=dict,
        blank=True,
        verbose_name='Configurações (não sensíveis)',
    )
    credentials_encrypted = models.TextField(
        blank=True,
        default='',
        verbose_name='Credenciais Cifradas',
    )
    last_sync_at = models.DateTimeField(null=True, blank=True, verbose_name='Última Sincronização')
    last_error = models.TextField(blank=True, default='', verbose_name='Último Erro')

    class Meta(TimeStampedModel.Meta):
        verbose_name = 'Integração'
        verbose_name_plural = 'Integrações'
        ordering = ['provider']
        constraints = [
            models.UniqueConstraint(
                fields=['organization', 'provider'],
                condition=Q(is_deleted=False),
                name='unique_active_integration_per_org_provider',
            ),
        ]

    def __str__(self) -> str:
        return f'{self.get_provider_display()} ({self.status})'



class WhatsAppConnection(OrganizationMixin, TimeStampedModel):
    """Individual Meta WhatsApp Cloud API connection owned by an organization user."""

    class Status(models.TextChoices):
        PENDING = 'PENDING', 'Aguardando autorização'
        CONNECTED = 'CONNECTED', 'Conectado'
        DISCONNECTED = 'DISCONNECTED', 'Desconectado'
        ERROR = 'ERROR', 'Erro'
        REAUTH_REQUIRED = 'REAUTH_REQUIRED', 'Reautorização necessária'

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='whatsapp_connections',
        verbose_name='Técnico responsável',
    )
    waba_id = models.CharField(max_length=64, blank=True, default='', verbose_name='WhatsApp Business Account ID')
    phone_number_id = models.CharField(max_length=64, blank=True, default='', verbose_name='Phone Number ID')
    display_phone_number = models.CharField(max_length=32, blank=True, default='', verbose_name='Número exibido')
    verified_name = models.CharField(max_length=255, blank=True, default='', verbose_name='Nome verificado')
    meta_business_id = models.CharField(max_length=64, blank=True, default='', verbose_name='Meta Business ID')
    meta_user_id = models.CharField(max_length=128, blank=True, default='', verbose_name='Meta User ID')
    access_token_encrypted = models.TextField(blank=True, default='', verbose_name='Token de acesso cifrado')
    token_expires_at = models.DateTimeField(null=True, blank=True, verbose_name='Expiração do token')
    status = models.CharField(
        max_length=24,
        choices=Status.choices,
        default=Status.PENDING,
        db_index=True,
        verbose_name='Status',
    )
    connected_at = models.DateTimeField(null=True, blank=True, verbose_name='Conectado em')
    last_error = models.TextField(blank=True, default='', verbose_name='Último erro')
    metadata = models.JSONField(default=dict, blank=True, verbose_name='Metadados não sensíveis')

    class Meta(TimeStampedModel.Meta):
        verbose_name = 'Conexão WhatsApp'
        verbose_name_plural = 'Conexões WhatsApp'
        ordering = ['-created_at']
        constraints = [
            models.UniqueConstraint(
                fields=['phone_number_id'],
                condition=Q(is_deleted=False) & ~Q(phone_number_id=''),
                name='unique_active_whatsapp_phone_number_id',
            ),
        ]
        indexes = [
            models.Index(fields=['organization', 'user', 'status'], name='wa_conn_org_user_status_idx'),
        ]

    def __str__(self) -> str:
        return f'{self.display_phone_number or self.phone_number_id or self.user} ({self.status})'

class GoogleAccount(OrganizationMixin, TimeStampedModel):
    """OAuth 2.0 Google Calendar connection (central org calendar or per-technician)."""

    integration = models.ForeignKey(
        Integration,
        on_delete=models.CASCADE,
        related_name='google_accounts',
        verbose_name='Integração',
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='google_calendar_accounts',
        verbose_name='Técnico (vazio = agenda central)',
    )
    google_email = models.EmailField(verbose_name='E-mail Google')
    calendar_id = models.CharField(
        max_length=255,
        default='primary',
        verbose_name='ID do Calendário',
    )
    access_token_encrypted = models.TextField(blank=True, default='')
    refresh_token_encrypted = models.TextField(blank=True, default='')
    token_expires_at = models.DateTimeField(null=True, blank=True)
    is_active = models.BooleanField(default=True, db_index=True)

    class Meta(TimeStampedModel.Meta):
        verbose_name = 'Conta Google Calendar'
        verbose_name_plural = 'Contas Google Calendar'
        ordering = ['-created_at']

    def __str__(self) -> str:
        return f'{self.google_email} ({self.calendar_id})'


class CalendarEvent(OrganizationMixin, TimeStampedModel):
    """Mapping between an internal Schedule and a Google Calendar event."""

    class SyncStatus(models.TextChoices):
        SYNCED = 'SYNCED', 'Sincronizado'
        PENDING = 'PENDING', 'Pendente'
        ERROR = 'ERROR', 'Erro'
        CANCELLED = 'CANCELLED', 'Cancelado'

    schedule = models.ForeignKey(
        'scheduling.Schedule',
        on_delete=models.CASCADE,
        related_name='calendar_events',
        verbose_name='Agendamento',
    )
    google_account = models.ForeignKey(
        GoogleAccount,
        on_delete=models.CASCADE,
        related_name='events',
        verbose_name='Conta Google',
    )
    external_event_id = models.CharField(
        max_length=255,
        db_index=True,
        verbose_name='ID do Evento Externo',
    )
    sync_status = models.CharField(
        max_length=20,
        choices=SyncStatus.choices,
        default=SyncStatus.PENDING,
        db_index=True,
        verbose_name='Status de Sincronização',
    )
    last_synced_at = models.DateTimeField(null=True, blank=True)
    error_message = models.TextField(blank=True, default='')

    class Meta(TimeStampedModel.Meta):
        verbose_name = 'Evento de Calendário'
        verbose_name_plural = 'Eventos de Calendário'
        ordering = ['-created_at']

    def __str__(self) -> str:
        return f'{self.external_event_id} ({self.sync_status})'


class WhatsAppMessage(OrganizationMixin, TimeStampedModel):
    """Audit and delivery tracking for outbound WhatsApp Business template messages."""

    class Status(models.TextChoices):
        QUEUED = 'QUEUED', 'Na fila'
        SENT = 'SENT', 'Enviada'
        DELIVERED = 'DELIVERED', 'Entregue'
        READ = 'READ', 'Lida'
        FAILED = 'FAILED', 'Falhou'

    ticket = models.ForeignKey(
        'tickets.Ticket',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='whatsapp_messages',
        verbose_name='Chamado',
    )
    schedule = models.ForeignKey(
        'scheduling.Schedule',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='whatsapp_messages',
        verbose_name='Agendamento',
    )
    recipient_phone = models.CharField(max_length=32, verbose_name='Telefone Destinatário')
    template_name = models.CharField(max_length=120, verbose_name='Template Meta')
    template_variables = models.JSONField(default=dict, blank=True, verbose_name='Variáveis')
    external_message_id = models.CharField(max_length=255, blank=True, default='', db_index=True)
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.QUEUED,
        db_index=True,
        verbose_name='Status',
    )
    error_message = models.TextField(blank=True, default='')
    sent_at = models.DateTimeField(null=True, blank=True)

    class Meta(TimeStampedModel.Meta):
        verbose_name = 'Mensagem WhatsApp'
        verbose_name_plural = 'Mensagens WhatsApp'
        ordering = ['-created_at']

    def __str__(self) -> str:
        return f'{self.template_name} -> {self.recipient_phone} ({self.status})'


class NotificationPreference(OrganizationMixin, TimeStampedModel):
    """Per-user or per-customer LGPD opt-in/opt-out preferences for external channels."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name='notification_preferences',
        verbose_name='Usuário',
    )
    customer = models.ForeignKey(
        'customers.Customer',
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name='notification_preferences',
        verbose_name='Cliente',
    )
    whatsapp_enabled = models.BooleanField(default=True, verbose_name='WhatsApp Habilitado')
    calendar_sync_enabled = models.BooleanField(default=True, verbose_name='Google Calendar Habilitado')
    opted_out_at = models.DateTimeField(null=True, blank=True, verbose_name='Opt-out em')

    class Meta(TimeStampedModel.Meta):
        verbose_name = 'Preferência de Notificação'
        verbose_name_plural = 'Preferências de Notificação'
        ordering = ['-created_at']

    def __str__(self) -> str:
        target = self.user or self.customer or self.id
        return f'Preferências de {target}'


class IntegrationLog(OrganizationMixin, TimeStampedModel):
    """Operational log for integration syncs, tests, and errors (without secrets)."""

    class Level(models.TextChoices):
        INFO = 'INFO', 'Info'
        WARNING = 'WARNING', 'Alerta'
        ERROR = 'ERROR', 'Erro'

    integration = models.ForeignKey(
        Integration,
        on_delete=models.CASCADE,
        related_name='logs',
        verbose_name='Integração',
    )
    event_type = models.CharField(max_length=100, db_index=True, verbose_name='Evento')
    level = models.CharField(
        max_length=15,
        choices=Level.choices,
        default=Level.INFO,
        db_index=True,
        verbose_name='Nível',
    )
    message = models.TextField(verbose_name='Mensagem')
    payload_summary = models.JSONField(default=dict, blank=True, verbose_name='Resumo')

    class Meta(TimeStampedModel.Meta):
        verbose_name = 'Log de Integração'
        verbose_name_plural = 'Logs de Integração'
        ordering = ['-created_at']

    def __str__(self) -> str:
        return f'[{self.level}] {self.event_type}'
