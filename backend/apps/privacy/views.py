"""
Views for LGPD DataSubjectRequest, ConsentRecord, and PrivacyIncident.
"""
from django.utils import timezone
from drf_spectacular.utils import extend_schema, extend_schema_view
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.core.exceptions import TenantAccessDeniedException
from apps.core.permissions import IsActiveOrganizationMember, IsManager, IsSameOrganization
from apps.core.views import TenantViewSetMixin

from .models import ConsentRecord, DataSubjectRequest, PrivacyIncident
from .serializers import (
    ConsentRecordSerializer,
    DataSubjectRequestSerializer,
    PrivacyIncidentSerializer,
)


@extend_schema_view(
    list=extend_schema(tags=['Privacy'], summary='Listar solicitações de titulares (LGPD)'),
    retrieve=extend_schema(tags=['Privacy'], summary='Detalhar solicitação de titular'),
    create=extend_schema(tags=['Privacy'], summary='Registrar solicitação de titular'),
    update=extend_schema(tags=['Privacy'], summary='Atualizar solicitação de titular'),
    partial_update=extend_schema(tags=['Privacy'], summary='Atualizar parcialmente solicitação de titular'),
    destroy=extend_schema(tags=['Privacy'], summary='Remover solicitação de titular (soft delete)'),
)
class DataSubjectRequestViewSet(TenantViewSetMixin, viewsets.ModelViewSet):
    """ViewSet for LGPD data subject requests (DSR)."""

    queryset = DataSubjectRequest.objects.select_related('organization', 'handled_by').all()
    serializer_class = DataSubjectRequestSerializer
    permission_classes = [IsActiveOrganizationMember, IsSameOrganization, IsManager]
    filterset_fields = ['request_type', 'status', 'handled_by']
    search_fields = ['requester_name', 'requester_email', 'requester_document', 'description']
    ordering_fields = ['due_date', 'created_at', 'status']

    def perform_update(self, serializer):
        status_val = serializer.validated_data.get('status')
        extra = {}
        if status_val == DataSubjectRequest.Status.COMPLETED:
            extra['completed_at'] = timezone.now()
            if not serializer.validated_data.get('handled_by'):
                extra['handled_by'] = self.request.user
        serializer.save(**extra)


@extend_schema_view(
    list=extend_schema(tags=['Privacy'], summary='Listar registros de consentimento'),
    retrieve=extend_schema(tags=['Privacy'], summary='Detalhar registro de consentimento'),
    create=extend_schema(tags=['Privacy'], summary='Criar registro de consentimento'),
    update=extend_schema(tags=['Privacy'], summary='Atualizar registro de consentimento'),
    partial_update=extend_schema(tags=['Privacy'], summary='Atualizar parcialmente registro de consentimento'),
    destroy=extend_schema(tags=['Privacy'], summary='Remover registro de consentimento (soft delete)'),
)
class ConsentRecordViewSet(TenantViewSetMixin, viewsets.ModelViewSet):
    """ViewSet for LGPD consent tracking and revocation."""

    queryset = ConsentRecord.objects.select_related('organization', 'user', 'customer').all()
    serializer_class = ConsentRecordSerializer
    permission_classes = [IsActiveOrganizationMember, IsSameOrganization, IsManager]
    filterset_fields = ['is_granted', 'purpose', 'policy_version', 'user', 'customer']
    search_fields = ['subject_email', 'purpose', 'policy_version']
    ordering_fields = ['granted_at', 'revoked_at', 'created_at']

    @extend_schema(
        tags=['Privacy'],
        summary='Revogar consentimento',
        request=None,
        responses={200: ConsentRecordSerializer},
    )
    @action(detail=True, methods=['post'], url_path='revoke')
    def revoke(self, request, pk=None):
        consent = self.get_object()
        consent.revoke()
        return Response(self.get_serializer(consent).data)


@extend_schema_view(
    list=extend_schema(tags=['Privacy'], summary='Listar incidentes de privacidade'),
    retrieve=extend_schema(tags=['Privacy'], summary='Detalhar incidente de privacidade'),
    create=extend_schema(tags=['Privacy'], summary='Registrar incidente de privacidade'),
    update=extend_schema(tags=['Privacy'], summary='Atualizar incidente de privacidade'),
    partial_update=extend_schema(tags=['Privacy'], summary='Atualizar parcialmente incidente de privacidade'),
    destroy=extend_schema(tags=['Privacy'], summary='Remover incidente de privacidade (soft delete)'),
)
class PrivacyIncidentViewSet(TenantViewSetMixin, viewsets.ModelViewSet):
    """ViewSet for LGPD security/privacy incident management."""

    queryset = PrivacyIncident.objects.select_related('organization', 'reported_by').all()
    serializer_class = PrivacyIncidentSerializer
    permission_classes = [IsActiveOrganizationMember, IsSameOrganization, IsManager]
    filterset_fields = ['severity', 'status', 'notified_authority', 'notified_subjects']
    search_fields = ['title', 'description', 'mitigation_steps']
    ordering_fields = ['detected_at', 'severity', 'status', 'created_at']

    def perform_create(self, serializer):
        user = self.request.user
        extra = {}
        if not serializer.validated_data.get('reported_by'):
            extra['reported_by'] = user

        explicit_org = serializer.validated_data.get('organization')
        if explicit_org is not None and user.is_superuser:
            serializer.save(**extra)
            return

        org = self.get_organization()
        if org is None:
            raise TenantAccessDeniedException(
                'Organização não identificada para registro do incidente.'
            )
        serializer.save(organization=org, **extra)
