"""
Views for LGPD DataSubjectRequest, ConsentRecord, PrivacyIncident, and Titular Self-Service.
"""
from django.utils import timezone
from drf_spectacular.utils import extend_schema, extend_schema_view
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.audit.middleware import get_client_ip
from apps.core.exceptions import TenantAccessDeniedException
from apps.core.permissions import IsActiveOrganizationMember, IsManager, IsSameOrganization
from apps.core.views import TenantViewSetMixin

from .models import ConsentRecord, DataSubjectRequest, PrivacyIncident
from .serializers import (
    ConsentRecordSerializer,
    DataSubjectRequestSerializer,
    PrivacyIncidentSerializer,
    SelfServiceDSRSerializer,
)
from .services import (
    anonymize_subject_data,
    export_subject_data,
    revoke_subject_consents,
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
    """ViewSet for LGPD data subject requests (DSR) with executable fulfillment actions."""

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

    @extend_schema(
        tags=['Privacy'],
        summary='Executar atendimento efetivo de uma solicitação LGPD (Art. 18)',
        request=None,
    )
    @action(detail=True, methods=['post'], url_path='execute')
    def execute(self, request, pk=None):
        dsr = self.get_object()
        org = dsr.organization
        result_payload = {}

        if dsr.request_type in (
            DataSubjectRequest.RequestType.ACCESS,
            DataSubjectRequest.RequestType.PORTABILITY,
            DataSubjectRequest.RequestType.INFORMATION,
        ):
            result_payload = export_subject_data(org, dsr.requester_email)
            dsr.response_notes = (
                f'Exportação estruturada gerada em {result_payload["generated_at"]} '
                f'(Art. 18/19 LGPD).'
            )
        elif dsr.request_type == DataSubjectRequest.RequestType.DELETION:
            result_payload = anonymize_subject_data(org, dsr.requester_email, actor=request.user)
            dsr.response_notes = (
                f'Anonimização executada: {result_payload["anonymized_users"]} usuário(s), '
                f'{result_payload["anonymized_customers"]} cliente(s), '
                f'{result_payload["revoked_consents"]} consentimento(s) revogado(s).'
            )
        elif dsr.request_type == DataSubjectRequest.RequestType.REVOCATION:
            revoked = revoke_subject_consents(org, dsr.requester_email)
            result_payload = {'revoked_consents': revoked}
            dsr.response_notes = f'{revoked} consentimento(s) revogado(s) com sucesso.'
        else:
            result_payload = {'detail': 'Solicitação marcada para correção manual validada.'}
            dsr.response_notes = dsr.response_notes or 'Correção revisada e concluída.'

        dsr.status = DataSubjectRequest.Status.COMPLETED
        dsr.completed_at = timezone.now()
        dsr.handled_by = request.user
        dsr.save(update_fields=['status', 'completed_at', 'handled_by', 'response_notes', 'updated_at'])

        return Response(
            {
                'request': self.get_serializer(dsr).data,
                'execution_result': result_payload,
            },
            status=status.HTTP_200_OK,
        )


@extend_schema_view(
    list=extend_schema(tags=['Privacy'], summary='Listar registros de consentimento'),
    retrieve=extend_schema(tags=['Privacy'], summary='Detalhar registro de consentimento'),
    create=extend_schema(tags=['Privacy'], summary='Criar registro de consentimento (imutável)'),
)
class ConsentRecordViewSet(
    TenantViewSetMixin,
    mixins.CreateModelMixin,
    mixins.RetrieveModelMixin,
    mixins.ListModelMixin,
    viewsets.GenericViewSet,
):
    """Immutable-history ViewSet for LGPD consent tracking (only create, read, and revoke)."""

    queryset = ConsentRecord.objects.select_related('organization', 'user', 'customer').all()
    serializer_class = ConsentRecordSerializer
    permission_classes = [IsActiveOrganizationMember, IsSameOrganization, IsManager]
    filterset_fields = ['is_granted', 'purpose', 'policy_version', 'user', 'customer']
    search_fields = ['subject_email', 'purpose', 'policy_version']
    ordering_fields = ['granted_at', 'revoked_at', 'created_at']

    def perform_create(self, serializer):
        org = self.get_organization()
        if org is None:
            raise TenantAccessDeniedException('Organização não identificada.')
        serializer.save(
            organization=org,
            is_granted=True,
            granted_at=timezone.now(),
            ip_address=get_client_ip(self.request),
        )

    @extend_schema(
        tags=['Privacy'],
        summary='Revogar consentimento (preserva histórico)',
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
        org = self.get_organization()
        if org is None and not self.request.user.is_superuser:
            raise TenantAccessDeniedException(
                'Organização não identificada para registro do incidente.'
            )
        extra = {}
        if org is not None:
            extra['organization'] = org
        if not serializer.validated_data.get('reported_by'):
            extra['reported_by'] = self.request.user
        serializer.save(**extra)


class MyPrivacyDataView(APIView):
    """Self-service LGPD Art. 18/19 endpoint: authenticated user exports their own personal data."""

    permission_classes = [IsActiveOrganizationMember]

    @extend_schema(tags=['Privacy'], summary='Exportar meus dados pessoais (LGPD Art. 18/19)')
    def get(self, request):
        org = getattr(request.user, 'organization', None)
        if org is None:
            raise TenantAccessDeniedException('Organização não identificada.')
        data = export_subject_data(org, request.user.email)
        return Response(data, status=status.HTTP_200_OK)


class MyDataSubjectRequestView(APIView):
    """Self-service LGPD titular channel: submit and track personal data requests."""

    permission_classes = [IsActiveOrganizationMember]

    @extend_schema(tags=['Privacy'], summary='Listar minhas solicitações LGPD')
    def get(self, request):
        org = getattr(request.user, 'organization', None)
        qs = DataSubjectRequest.all_objects.filter(
            organization=org,
            requester_email__iexact=request.user.email,
            is_deleted=False,
        ).order_by('-created_at')
        serializer = SelfServiceDSRSerializer(qs, many=True)
        return Response({'data': serializer.data, 'results': serializer.data})

    @extend_schema(
        tags=['Privacy'],
        summary='Abrir solicitação LGPD como titular dos dados',
        request=SelfServiceDSRSerializer,
        responses={201: SelfServiceDSRSerializer},
    )
    def post(self, request):
        org = getattr(request.user, 'organization', None)
        if org is None:
            raise TenantAccessDeniedException('Organização não identificada.')
        serializer = SelfServiceDSRSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        dsr = serializer.save(
            organization=org,
            requester_name=request.user.full_name or request.user.email,
            requester_email=request.user.email,
        )
        return Response(SelfServiceDSRSerializer(dsr).data, status=status.HTTP_201_CREATED)
