"""
Core views and multi-tenant viewset mixin.
"""
import mimetypes
import posixpath
import uuid
from pathlib import Path

from django.conf import settings
from django.core.files.storage import default_storage
from django.db import connections
from django.db.utils import OperationalError
from django.http import FileResponse, Http404, HttpResponse, HttpResponseRedirect
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .exceptions import TenantAccessDeniedException
from .models import reset_current_organization, set_current_organization
from .permissions import IsActiveOrganizationMember, IsSameOrganization
from .serializers import HealthCheckSerializer


class HealthCheckView(APIView):
    """Public health check endpoint verifying API and database availability."""

    permission_classes = [AllowAny]
    authentication_classes = []

    @extend_schema(
        tags=['Core'],
        summary='Health Check',
        responses={200: HealthCheckSerializer, 503: HealthCheckSerializer},
    )
    def get(self, request):
        try:
            with connections['default'].cursor() as cursor:
                cursor.execute('SELECT 1;')
            db_status = 'connected'
            http_status = status.HTTP_200_OK
            overall = 'ok'
        except (OperationalError, Exception):
            db_status = 'disconnected'
            http_status = status.HTTP_503_SERVICE_UNAVAILABLE
            overall = 'error'

        return Response(
            {'status': overall, 'database': db_status},
            status=http_status,
        )


class ProtectedMediaView(APIView):
    """Serve private media files only to authenticated members of the owning organization.

    Prevents IDOR by verifying that `file_path` belongs to a record owned by
    the authenticated user's organization (User.avatar, Organization.logo, or
    ServiceOrderPhoto.image) before serving or issuing a signed URL.
    """

    permission_classes = [IsActiveOrganizationMember]

    @staticmethod
    def _user_can_access_file(user, normalized_path: str) -> bool:
        if user.is_superuser:
            return True
        org_id = getattr(user, 'organization_id', None)
        if not org_id:
            return False

        from django.contrib.auth import get_user_model
        from apps.organizations.models import Organization
        from apps.service_orders.models import ServiceOrderPhoto

        UserModel = get_user_model()
        if UserModel.all_objects.filter(
            organization_id=org_id, avatar=normalized_path, is_deleted=False
        ).exists():
            return True
        if Organization.all_objects.filter(
            id=org_id, logo=normalized_path, is_deleted=False
        ).exists():
            return True
        if ServiceOrderPhoto.all_objects.filter(
            organization_id=org_id, image=normalized_path, is_deleted=False
        ).exists():
            return True
        return False

    def get(self, request, file_path: str):
        normalized = posixpath.normpath(file_path).lstrip('/')
        if not normalized or normalized.startswith('..') or '/../' in f'/{normalized}/':
            raise Http404('Arquivo inválido.')

        if not self._user_can_access_file(request.user, normalized):
            raise Http404('Arquivo não encontrado.')

        if getattr(settings, 'USE_S3', False):
            if not default_storage.exists(normalized):
                raise Http404('Arquivo não encontrado.')
            return HttpResponseRedirect(default_storage.url(normalized))

        media_root = Path(settings.MEDIA_ROOT).resolve()
        target_path = (media_root / normalized).resolve()
        if not str(target_path).startswith(str(media_root)) or not target_path.is_file():
            raise Http404('Arquivo não encontrado.')

        content_type, _ = mimetypes.guess_type(str(target_path))
        if request.META.get('HTTP_X_REAL_IP') or request.META.get('HTTP_X_FORWARDED_FOR'):
            response = HttpResponse(content_type=content_type or 'application/octet-stream')
            response['X-Accel-Redirect'] = f'/protected-media/{normalized}'
            response['Cache-Control'] = 'private, max-age=3600'
            return response

        return FileResponse(open(target_path, 'rb'), content_type=content_type or 'application/octet-stream')


class TenantViewSetMixin:
    """Mixin enforcing multi-tenant isolation and soft deletes on DRF ModelViewSets."""

    permission_classes = [IsActiveOrganizationMember, IsSameOrganization]
    _tenant_token = None

    def _resolve_request_organization(self, request):
        user = getattr(request, 'user', None)
        if not user or not user.is_authenticated:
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
            return getattr(user, 'organization', None)

        return getattr(user, 'organization', None)

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        org = self._resolve_request_organization(request)
        request.organization = org
        self._tenant_token = set_current_organization(org)

    def finalize_response(self, request, response, *args, **kwargs):
        try:
            return super().finalize_response(request, response, *args, **kwargs)
        finally:
            if self._tenant_token is not None:
                reset_current_organization(self._tenant_token)
                self._tenant_token = None

    def get_organization(self):
        return self._resolve_request_organization(self.request)

    def get_queryset(self):
        queryset = super().get_queryset()
        user = self.request.user
        if not user or not user.is_authenticated:
            return queryset.none()
        if user.is_superuser:
            org = self.get_organization()
            if org is not None:
                return queryset.filter(organization=org)
            return queryset
        org = getattr(user, 'organization', None)
        if org is None:
            return queryset.none()
        return queryset.filter(organization=org)

    def perform_create(self, serializer):
        user = self.request.user
        explicit_org = serializer.validated_data.get('organization')
        if explicit_org is not None and user.is_superuser:
            serializer.save()
            return

        org = self.get_organization()
        if org is None:
            raise TenantAccessDeniedException(
                'Organização não identificada para criação do registro.'
            )
        serializer.save(organization=org)

    def perform_destroy(self, instance):
        instance.delete()
