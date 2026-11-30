"""
Automatic AuditLog middleware for FWG Service Desk API mutations and auth events.
"""
import json
import logging
import re

from django.contrib.auth import get_user_model

from apps.audit.models import AuditLog

logger = logging.getLogger(__name__)
User = get_user_model()

UUID_RE = re.compile(
    r'[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}'
)

SENSITIVE_KEYS = {
    'password',
    'password_confirm',
    'old_password',
    'new_password',
    'new_password_confirm',
    'refresh',
    'refresh_token',
    'access',
    'access_token',
}

PII_KEYS = {
    'cnpj',
    'cpf',
    'document',
    'phone',
    'contact_phone',
    'requester_phone',
    'address',
    'zip_code',
    'description',
    'notes',
    'requester_name',
    'contact_name',
    'contact_email',
    'subject_email',
    'requester_email',
    'requester_document',
}

RESOURCE_LABELS = {
    'customers': 'Cliente',
    'tickets': 'Chamado',
    'vehicles': 'Veículo',
    'teams': 'Equipe',
    'users': 'Usuário',
    'schedules': 'Agenda',
    'scheduling': 'Agenda',
    'service-orders': 'Ordem de Serviço',
    'organizations': 'Organização',
    'notifications': 'Notificação',
    'privacy': 'LGPD',
    'auth': 'Autenticação',
}


def get_client_ip(request) -> str | None:
    forwarded = request.META.get('HTTP_X_FORWARDED_FOR', '')
    if forwarded:
        ip = forwarded.split(',')[0].strip()
        if ip:
            return ip
    return request.META.get('REMOTE_ADDR') or None


def _sanitize_payload(data):
    if isinstance(data, dict):
        sanitized = {}
        for k, v in data.items():
            kl = k.lower()
            if kl in SENSITIVE_KEYS:
                sanitized[k] = '***'
            elif kl in PII_KEYS:
                sanitized[k] = '[REDACTED_PII]'
            else:
                sanitized[k] = _sanitize_payload(v)
        return sanitized
    if isinstance(data, list):
        return [_sanitize_payload(item) for item in data[:20]]
    return data


class AuditMiddleware:
    """Record AuditLog entries for successful mutating API calls and auth events."""

    TRACKED_METHODS = {'POST', 'PUT', 'PATCH', 'DELETE'}

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        raw_body = None
        if request.method in self.TRACKED_METHODS and request.path.startswith('/api/v1/'):
            try:
                if request.body:
                    raw_body = json.loads(request.body.decode('utf-8'))
            except Exception:
                raw_body = None

        response = self.get_response(request)

        try:
            self._maybe_log(request, response, raw_body)
        except Exception:
            logger.exception('Failed to record AuditLog entry')

        return response

    def _maybe_log(self, request, response, raw_body):
        if request.method not in self.TRACKED_METHODS:
            return
        if not request.path.startswith('/api/v1/'):
            return
        if not (200 <= getattr(response, 'status_code', 500) < 300):
            return
        # Skip token refresh noise
        if '/auth/refresh' in request.path:
            return

        path_parts = [p for p in request.path.strip('/').split('/') if p]
        # path_parts: ['api', 'v1', '<resource>', ...]
        resource_slug = path_parts[2] if len(path_parts) > 2 else 'api'
        sub_slug = path_parts[3] if len(path_parts) > 3 else ''

        if resource_slug == 'auth' and sub_slug == 'login':
            action = AuditLog.Action.LOGIN
            model_name = 'Autenticação'
        elif resource_slug == 'auth' and sub_slug == 'logout':
            action = AuditLog.Action.LOGOUT
            model_name = 'Autenticação'
        elif resource_slug == 'auth' and sub_slug == 'register':
            action = AuditLog.Action.CREATE
            model_name = 'Usuário'
        else:
            method_map = {
                'POST': AuditLog.Action.CREATE,
                'PUT': AuditLog.Action.UPDATE,
                'PATCH': AuditLog.Action.UPDATE,
                'DELETE': AuditLog.Action.DELETE,
            }
            action = method_map.get(request.method, AuditLog.Action.OTHER)
            model_name = RESOURCE_LABELS.get(resource_slug, resource_slug.title())

        user = getattr(request, 'user', None)
        if user is not None and not getattr(user, 'is_authenticated', False):
            user = None

        organization = getattr(request, 'organization', None)
        if organization is None and user is not None:
            organization = getattr(user, 'organization', None)

        response_data = getattr(response, 'data', None)

        # Resolve user & organization on login/register responses
        if user is None and isinstance(response_data, dict):
            user_info = response_data.get('user')
            if isinstance(user_info, dict) and user_info.get('id'):
                user = User.all_objects.select_related('organization').filter(id=user_info['id']).first()
                if user is not None and organization is None:
                    organization = user.organization

        # Resolve object_id from URL or response payload
        object_id = ''
        uuid_match = UUID_RE.search(request.path)
        if uuid_match:
            object_id = uuid_match.group(0)
        elif isinstance(response_data, dict) and response_data.get('id'):
            object_id = str(response_data['id'])
        elif user is not None and action in (AuditLog.Action.LOGIN, AuditLog.Action.LOGOUT):
            object_id = str(user.id)

        changes = {
            'method': request.method,
            'path': request.path,
            'status_code': getattr(response, 'status_code', None),
        }
        if raw_body is not None:
            if isinstance(raw_body, dict):
                changes['fields'] = sorted(raw_body.keys())
            changes['payload'] = _sanitize_payload(raw_body)

        AuditLog.objects.create(
            organization=organization,
            user=user,
            action=action,
            model_name=model_name,
            object_id=object_id[:64],
            changes=changes,
            ip_address=get_client_ip(request),
            user_agent=(request.META.get('HTTP_USER_AGENT') or '')[:500],
        )
