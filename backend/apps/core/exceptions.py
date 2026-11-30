"""
Custom exceptions and DRF exception handler for standardized error payloads.
"""
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import status
from rest_framework.exceptions import APIException, ValidationError as DRFValidationError
from rest_framework.views import exception_handler


class BusinessRuleException(APIException):
    """Raised when a domain or workflow rule is violated."""

    status_code = status.HTTP_400_BAD_REQUEST
    default_detail = 'Operação não permitida pelas regras de negócio.'
    default_code = 'business_rule_violation'


class ConflictException(APIException):
    """Raised on resource conflicts such as overlapping schedules."""

    status_code = status.HTTP_409_CONFLICT
    default_detail = 'Conflito detectado ao processar a solicitação.'
    default_code = 'conflict'


class TenantAccessDeniedException(APIException):
    """Raised when attempting cross-tenant access or missing tenant context."""

    status_code = status.HTTP_403_FORBIDDEN
    default_detail = 'Acesso negado para a organização informada.'
    default_code = 'tenant_access_denied'


def _extract_message(data) -> str:
    if isinstance(data, dict):
        if 'detail' in data:
            return _extract_message(data['detail'])
        for key, value in data.items():
            msg = _extract_message(value)
            return f'{key}: {msg}' if key != 'non_field_errors' else msg
    if isinstance(data, list) and data:
        return _extract_message(data[0])
    return str(data)


def custom_exception_handler(exc, context):
    """Normalize DRF and Django validation errors into a consistent JSON envelope."""
    if isinstance(exc, DjangoValidationError):
        if hasattr(exc, 'message_dict'):
            exc = DRFValidationError(detail=exc.message_dict)
        else:
            exc = DRFValidationError(detail=exc.messages)

    response = exception_handler(exc, context)
    if response is None:
        return None

    details = response.data
    message = _extract_message(details)

    response.data = {
        'error': True,
        'status_code': response.status_code,
        'message': message,
        'details': details,
    }
    return response
