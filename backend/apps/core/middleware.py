"""
Multi-tenancy middleware resolving current organization from user session or JWT token.
"""
import uuid

from .models import reset_current_organization, set_current_organization


class TenantMiddleware:
    """Resolve and bind the current tenant organization for each HTTP request."""

    def __init__(self, get_response):
        self.get_response = get_response
        self._jwt_auth = None

    def _get_jwt_auth(self):
        if self._jwt_auth is None:
            from rest_framework_simplejwt.authentication import JWTAuthentication

            self._jwt_auth = JWTAuthentication()
        return self._jwt_auth

    def _resolve_user(self, request):
        user = getattr(request, 'user', None)
        if user is not None and user.is_authenticated:
            return user

        auth_header = request.META.get('HTTP_AUTHORIZATION', '')
        if auth_header.startswith('Bearer '):
            try:
                auth_result = self._get_jwt_auth().authenticate(request)
                if auth_result is not None:
                    jwt_user, _ = auth_result
                    if jwt_user.is_active and not getattr(jwt_user, 'is_deleted', False):
                        return jwt_user
            except Exception:
                return None
        return None

    def _resolve_organization(self, request, user):
        if user is None:
            return None

        if user.is_superuser:
            org_header = request.headers.get('X-Organization-ID')
            if org_header:
                try:
                    org_uuid = uuid.UUID(str(org_header))
                    from apps.organizations.models import Organization

                    return Organization.objects.filter(id=org_uuid, is_active=True).first()
                except (ValueError, TypeError):
                    return None
            org = getattr(user, 'organization', None)
            if org is not None and not org.is_deleted and org.is_active:
                return org
            return None

        org = getattr(user, 'organization', None)
        if org is not None and not org.is_deleted and org.is_active:
            return org
        return None

    def __call__(self, request):
        user = self._resolve_user(request)
        organization = self._resolve_organization(request, user)
        request.organization = organization

        token = set_current_organization(organization)
        try:
            response = self.get_response(request)
        finally:
            reset_current_organization(token)
        return response
