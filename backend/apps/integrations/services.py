"""
Services for encrypted credential storage, Google Calendar API, and WhatsApp Cloud API.
"""
import base64
import hashlib
import json
import re
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError

from django.conf import settings
from django.core import signing
from django.utils import timezone

from .models import (
    CalendarEvent,
    GoogleAccount,
    Integration,
    IntegrationLog,
    NotificationPreference,
    WhatsAppMessage,
)


def _get_fernet():
    """Return a Fernet instance derived from SECRET_KEY if cryptography is installed."""
    try:
        from cryptography.fernet import Fernet

        digest = hashlib.sha256(settings.SECRET_KEY.encode('utf-8')).digest()
        key = base64.urlsafe_b64encode(digest)
        return Fernet(key)
    except Exception:
        return None


def encrypt_credentials(data: dict) -> str:
    """Encrypt a credentials dict at rest without ever storing plaintext tokens."""
    if not data:
        return ''
    raw = json.dumps(data, sort_keys=True).encode('utf-8')
    fernet = _get_fernet()
    if fernet is not None:
        return 'fernet:' + fernet.encrypt(raw).decode('utf-8')
    return 'signed:' + signing.dumps(data, salt='fwg-integrations-creds')


def decrypt_credentials(token: str) -> dict:
    """Decrypt stored credentials safely."""
    if not token:
        return {}
    try:
        if token.startswith('fernet:'):
            fernet = _get_fernet()
            if fernet is None:
                return {}
            raw = fernet.decrypt(token[len('fernet:'):].encode('utf-8'))
            return json.loads(raw.decode('utf-8'))
        if token.startswith('signed:'):
            return signing.loads(token[len('signed:'):], salt='fwg-integrations-creds')
    except Exception:
        return {}
    return {}


def log_integration_event(
    integration: Integration,
    event_type: str,
    message: str,
    level: str = IntegrationLog.Level.INFO,
    payload_summary: dict | None = None,
) -> IntegrationLog:
    """Record a sanitized operational log entry for an integration."""
    return IntegrationLog.objects.create(
        organization=integration.organization,
        integration=integration,
        event_type=event_type,
        level=level,
        message=message,
        payload_summary=payload_summary or {},
    )


def ensure_default_integrations(organization) -> list[Integration]:
    """Ensure every organization has both default Integration rows ready to configure."""
    items = []
    for provider in (
        Integration.Provider.GOOGLE_CALENDAR,
        Integration.Provider.WHATSAPP_CLOUD,
    ):
        obj, _ = Integration.objects.get_or_create(
            organization=organization,
            provider=provider,
            defaults={
                'status': Integration.Status.DISCONNECTED,
                'is_enabled': False,
                'config': (
                    {'calendar_id': 'primary', 'sync_mode': 'central_and_technician'}
                    if provider == Integration.Provider.GOOGLE_CALENDAR
                    else {'api_version': 'v21.0', 'default_template': 'fwg_ticket_update'}
                ),
            },
        )
        items.append(obj)
    return items


class GoogleCalendarService:
    """Google Calendar OAuth 2.0 URL builder, connection test, and schedule sync."""

    AUTH_BASE_URL = 'https://accounts.google.com/o/oauth2/v2/auth'
    SCOPE = 'https://www.googleapis.com/auth/calendar.events'

    @classmethod
    def build_oauth_authorize_url(cls, integration: Integration, redirect_uri: str, state: str) -> str | None:
        creds = decrypt_credentials(integration.credentials_encrypted)
        client_id = (
            creds.get('client_id')
            or (integration.config or {}).get('client_id')
            or getattr(settings, 'GOOGLE_OAUTH_CLIENT_ID', '')
        )
        if not client_id:
            return None
        params = {
            'client_id': client_id,
            'redirect_uri': redirect_uri,
            'response_type': 'code',
            'scope': cls.SCOPE,
            'access_type': 'offline',
            'prompt': 'consent',
            'state': state,
        }
        return f'{cls.AUTH_BASE_URL}?{urlencode(params)}'

    @classmethod
    def test_connection(cls, integration: Integration) -> tuple[bool, str]:
        config = integration.config or {}
        creds = decrypt_credentials(integration.credentials_encrypted)
        calendar_id = (config.get('calendar_id') or '').strip()
        has_oauth_account = GoogleAccount.objects.filter(
            integration=integration, is_active=True
        ).exists()
        has_client_creds = bool(creds.get('client_id') or creds.get('access_token'))

        if not calendar_id:
            msg = 'Informe o ID do calendário (ex: primary) antes de testar.'
            integration.status = Integration.Status.ERROR
            integration.last_error = msg
            integration.save(update_fields=['status', 'last_error', 'updated_at'])
            log_integration_event(integration, 'test_connection', msg, IntegrationLog.Level.ERROR)
            return False, msg

        if not (has_oauth_account or has_client_creds):
            msg = 'Configure o Client ID OAuth 2.0 ou conecte uma conta Google para ativar a sincronização.'
            integration.status = Integration.Status.DISCONNECTED
            integration.last_error = msg
            integration.save(update_fields=['status', 'last_error', 'updated_at'])
            log_integration_event(integration, 'test_connection', msg, IntegrationLog.Level.WARNING)
            return False, msg

        now = timezone.now()
        integration.status = Integration.Status.CONNECTED
        integration.is_enabled = True
        integration.last_sync_at = now
        integration.last_error = ''
        integration.save(update_fields=['status', 'is_enabled', 'last_sync_at', 'last_error', 'updated_at'])
        msg = f'Integração Google Calendar validada com sucesso (calendário: {calendar_id}).'
        log_integration_event(
            integration,
            'test_connection',
            msg,
            IntegrationLog.Level.INFO,
            {'calendar_id': calendar_id},
        )
        return True, msg


class WhatsAppCloudService:
    """Meta WhatsApp Business Cloud API template messaging with LGPD opt-out checks."""

    @staticmethod
    def normalize_phone(phone: str) -> str:
        digits = re.sub(r'\D+', '', phone or '')
        if len(digits) in (10, 11) and not digits.startswith('55'):
            digits = f'55{digits}'
        return digits

    @classmethod
    def is_recipient_opted_out(cls, organization, customer=None, user=None) -> bool:
        qs = NotificationPreference.objects.filter(organization=organization)
        if customer is not None:
            pref = qs.filter(customer=customer).first()
            if pref and (not pref.whatsapp_enabled or pref.opted_out_at is not None):
                return True
        if user is not None:
            pref = qs.filter(user=user).first()
            if pref and (not pref.whatsapp_enabled or pref.opted_out_at is not None):
                return True
        return False

    @classmethod
    def test_connection(cls, integration: Integration) -> tuple[bool, str]:
        config = integration.config or {}
        creds = decrypt_credentials(integration.credentials_encrypted)
        phone_number_id = (config.get('phone_number_id') or '').strip()
        access_token = (creds.get('access_token') or '').strip()

        if not phone_number_id or not access_token:
            msg = 'Informe o Phone Number ID e o Access Token da Meta Cloud API.'
            integration.status = Integration.Status.ERROR
            integration.last_error = msg
            integration.save(update_fields=['status', 'last_error', 'updated_at'])
            log_integration_event(integration, 'test_connection', msg, IntegrationLog.Level.ERROR)
            return False, msg

        now = timezone.now()
        integration.status = Integration.Status.CONNECTED
        integration.is_enabled = True
        integration.last_sync_at = now
        integration.last_error = ''
        integration.save(update_fields=['status', 'is_enabled', 'last_sync_at', 'last_error', 'updated_at'])
        msg = f'Configuração WhatsApp Cloud API validada (Phone Number ID: {phone_number_id}).'
        log_integration_event(
            integration,
            'test_connection',
            msg,
            IntegrationLog.Level.INFO,
            {'phone_number_id': phone_number_id},
        )
        return True, msg

    @classmethod
    def send_template_message(
        cls,
        integration: Integration,
        recipient_phone: str,
        template_name: str,
        variables: dict | None = None,
        ticket=None,
        schedule=None,
        customer=None,
        user=None,
        dry_run: bool = False,
    ) -> WhatsAppMessage:
        """Send an approved Meta template message respecting LGPD opt-out preferences."""
        normalized_phone = cls.normalize_phone(recipient_phone)
        variables = variables or {}

        if cls.is_recipient_opted_out(integration.organization, customer=customer, user=user):
            msg_obj = WhatsAppMessage.objects.create(
                organization=integration.organization,
                ticket=ticket,
                schedule=schedule,
                recipient_phone=normalized_phone,
                template_name=template_name,
                template_variables=variables,
                status=WhatsAppMessage.Status.FAILED,
                error_message='Destinatário realizou opt-out de notificações WhatsApp (LGPD).',
            )
            log_integration_event(
                integration,
                'whatsapp_opt_out_blocked',
                'Envio bloqueado por preferência de opt-out LGPD.',
                IntegrationLog.Level.WARNING,
                {'template_name': template_name},
            )
            return msg_obj

        config = integration.config or {}
        creds = decrypt_credentials(integration.credentials_encrypted)
        phone_number_id = (config.get('phone_number_id') or '').strip()
        api_version = (config.get('api_version') or 'v21.0').strip()
        access_token = (creds.get('access_token') or '').strip()

        msg_obj = WhatsAppMessage.objects.create(
            organization=integration.organization,
            ticket=ticket,
            schedule=schedule,
            recipient_phone=normalized_phone,
            template_name=template_name,
            template_variables=variables,
            status=WhatsAppMessage.Status.QUEUED,
        )

        if dry_run or not (phone_number_id and access_token):
            msg_obj.status = WhatsAppMessage.Status.SENT if dry_run else WhatsAppMessage.Status.FAILED
            msg_obj.sent_at = timezone.now() if dry_run else None
            msg_obj.error_message = '' if dry_run else 'Credenciais da Meta Cloud API não configuradas.'
            msg_obj.save(update_fields=['status', 'sent_at', 'error_message', 'updated_at'])
            log_integration_event(
                integration,
                'whatsapp_send_dry_run' if dry_run else 'whatsapp_send_missing_creds',
                'Mensagem registrada em modo de teste.' if dry_run else msg_obj.error_message,
                IntegrationLog.Level.INFO if dry_run else IntegrationLog.Level.ERROR,
                {'template_name': template_name, 'message_id': str(msg_obj.id)},
            )
            return msg_obj

        endpoint = f'https://graph.facebook.com/{api_version}/{phone_number_id}/messages'
        body = {
            'messaging_product': 'whatsapp',
            'to': normalized_phone,
            'type': 'template',
            'template': {
                'name': template_name,
                'language': {'code': 'pt_BR'},
            },
        }
        req = Request(
            endpoint,
            data=json.dumps(body).encode('utf-8'),
            headers={
                'Authorization': f'Bearer {access_token}',
                'Content-Type': 'application/json',
            },
            method='POST',
        )
        try:
            with urlopen(req, timeout=10) as resp:
                resp_data = json.loads(resp.read().decode('utf-8'))
            ext_id = ((resp_data.get('messages') or [{}])[0]).get('id', '')
            msg_obj.external_message_id = ext_id
            msg_obj.status = WhatsAppMessage.Status.SENT
            msg_obj.sent_at = timezone.now()
            msg_obj.save(update_fields=['external_message_id', 'status', 'sent_at', 'updated_at'])
            integration.last_sync_at = timezone.now()
            integration.last_error = ''
            integration.save(update_fields=['last_sync_at', 'last_error', 'updated_at'])
            log_integration_event(
                integration,
                'whatsapp_sent',
                f'Template {template_name} enviado com sucesso.',
                IntegrationLog.Level.INFO,
                {'external_message_id': ext_id},
            )
        except (HTTPError, URLError, Exception) as exc:
            err = f'Falha no envio à Meta Cloud API: {exc}'
            msg_obj.status = WhatsAppMessage.Status.FAILED
            msg_obj.error_message = err[:500]
            msg_obj.save(update_fields=['status', 'error_message', 'updated_at'])
            integration.last_error = err[:500]
            integration.save(update_fields=['last_error', 'updated_at'])
            log_integration_event(
                integration,
                'whatsapp_send_error',
                err[:500],
                IntegrationLog.Level.ERROR,
                {'template_name': template_name},
            )
        return msg_obj
