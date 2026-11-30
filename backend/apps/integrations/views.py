"""
API Views for managing Google Calendar & WhatsApp Business integrations.
"""
import secrets

from drf_spectacular.utils import extend_schema, extend_schema_view
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.core.permissions import (
    IsActiveOrganizationMember,
    IsManager,
    IsSameOrganization,
)
from apps.core.views import TenantViewSetMixin

from .models import (
    Integration,
    IntegrationLog,
    NotificationPreference,
    WhatsAppMessage,
    WhatsAppConnection,
)
from .serializers import (
    IntegrationConfigureSerializer,
    IntegrationLogSerializer,
    IntegrationSerializer,
    NotificationPreferenceSerializer,
    WhatsAppMessageSerializer,
    WhatsAppConnectionSerializer,
    WhatsAppTestSendSerializer,
)
from .services import (
    GoogleCalendarService,
    WhatsAppCloudService,
    decrypt_credentials,
    encrypt_credentials,
    ensure_default_integrations,
    log_integration_event,
)


@extend_schema_view(
    list=extend_schema(tags=['Integrations'], summary='Listar integrações da organização'),
    retrieve=extend_schema(tags=['Integrations'], summary='Detalhar integração'),
)
class IntegrationViewSet(
    TenantViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """Manage organization integrations (Google Calendar & WhatsApp Business)."""

    queryset = Integration.objects.select_related('organization').prefetch_related('google_accounts').all()
    serializer_class = IntegrationSerializer
    permission_classes = [IsActiveOrganizationMember, IsSameOrganization, IsManager]

    def list(self, request, *args, **kwargs):
        org = self.get_organization()
        if org is not None:
            ensure_default_integrations(org)
        return super().list(request, *args, **kwargs)

    @extend_schema(
        tags=['Integrations'],
        summary='Configurar parâmetros e credenciais cifradas da integração',
        request=IntegrationConfigureSerializer,
        responses={200: IntegrationSerializer},
    )
    @action(detail=True, methods=['post'], url_path='configure')
    def configure(self, request, pk=None):
        integration = self.get_object()
        serializer = IntegrationConfigureSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        if 'config' in data:
            merged_config = dict(integration.config or {})
            merged_config.update(data['config'])
            integration.config = merged_config

        if 'credentials' in data and data['credentials']:
            existing_creds = decrypt_credentials(integration.credentials_encrypted)
            for k, v in data['credentials'].items():
                if v is not None and str(v).strip() != '':
                    existing_creds[k] = str(v).strip()
            integration.credentials_encrypted = encrypt_credentials(existing_creds)

        if 'is_enabled' in data:
            integration.is_enabled = data['is_enabled']

        integration.save()
        log_integration_event(
            integration,
            'configured',
            'Configurações da integração atualizadas.',
            IntegrationLog.Level.INFO,
            {'is_enabled': integration.is_enabled, 'config_keys': sorted((integration.config or {}).keys())},
        )
        return Response(IntegrationSerializer(integration, context={'request': request}).data)

    @extend_schema(
        tags=['Integrations'],
        summary='Testar conexão da integração',
        request=None,
    )
    @action(detail=True, methods=['post'], url_path='test')
    def test_connection(self, request, pk=None):
        integration = self.get_object()
        if integration.provider == Integration.Provider.GOOGLE_CALENDAR:
            ok, message = GoogleCalendarService.test_connection(integration)
        else:
            ok, message = WhatsAppCloudService.test_connection(integration)

        return Response(
            {
                'ok': ok,
                'message': message,
                'integration': IntegrationSerializer(integration, context={'request': request}).data,
            },
            status=status.HTTP_200_OK if ok else status.HTTP_400_BAD_REQUEST,
        )

    @extend_schema(
        tags=['Integrations'],
        summary='Desconectar integração e limpar credenciais',
        request=None,
        responses={200: IntegrationSerializer},
    )
    @action(detail=True, methods=['post'], url_path='disconnect')
    def disconnect(self, request, pk=None):
        integration = self.get_object()
        integration.status = Integration.Status.DISCONNECTED
        integration.is_enabled = False
        integration.credentials_encrypted = ''
        integration.last_error = ''
        integration.save(
            update_fields=['status', 'is_enabled', 'credentials_encrypted', 'last_error', 'updated_at']
        )
        integration.google_accounts.filter(is_active=True).update(is_active=False)
        log_integration_event(
            integration,
            'disconnected',
            'Integração desconectada e credenciais removidas.',
            IntegrationLog.Level.WARNING,
        )
        return Response(IntegrationSerializer(integration, context={'request': request}).data)

    @extend_schema(
        tags=['Integrations'],
        summary='Gerar URL OAuth 2.0 do Google Calendar',
    )
    @action(detail=True, methods=['get'], url_path='google-oauth-url')
    def google_oauth_url(self, request, pk=None):
        integration = self.get_object()
        if integration.provider != Integration.Provider.GOOGLE_CALENDAR:
            return Response(
                {'detail': 'Endpoint disponível apenas para Google Calendar.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        redirect_uri = request.query_params.get('redirect_uri') or request.build_absolute_uri(
            '/settings'
        )
        state = secrets.token_urlsafe(24)
        url = GoogleCalendarService.build_oauth_authorize_url(integration, redirect_uri, state)
        if not url:
            return Response(
                {'detail': 'Configure o Client ID OAuth 2.0 do Google antes de iniciar a autorização.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response({'authorize_url': url, 'state': state, 'redirect_uri': redirect_uri})

    @extend_schema(
        tags=['Integrations'],
        summary='Concluir callback OAuth 2.0 do Google Calendar trocando code por tokens',
    )
    @action(detail=True, methods=['post'], url_path='google-oauth-callback')
    def google_oauth_callback(self, request, pk=None):
        integration = self.get_object()
        if integration.provider != Integration.Provider.GOOGLE_CALENDAR:
            return Response(
                {'detail': 'Endpoint disponível apenas para Google Calendar.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        code = (request.data.get('code') or '').strip()
        redirect_uri = (request.data.get('redirect_uri') or '').strip()
        if not code or not redirect_uri:
            return Response(
                {'detail': 'Os campos code e redirect_uri são obrigatórios.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        ok, message = GoogleCalendarService.exchange_oauth_code(
            integration=integration,
            code=code,
            redirect_uri=redirect_uri,
            user=request.user,
        )
        return Response(
            {
                'ok': ok,
                'message': message,
                'integration': IntegrationSerializer(integration, context={'request': request}).data,
            },
            status=status.HTTP_200_OK if ok else status.HTTP_400_BAD_REQUEST,
        )

    @extend_schema(
        tags=['Integrations'],
        summary='Enviar mensagem de teste via WhatsApp Business Cloud API',
        request=WhatsAppTestSendSerializer,
        responses={200: WhatsAppMessageSerializer},
    )
    @action(detail=True, methods=['post'], url_path='send-test-whatsapp')
    def send_test_whatsapp(self, request, pk=None):
        integration = self.get_object()
        if integration.provider != Integration.Provider.WHATSAPP_CLOUD:
            return Response(
                {'detail': 'Endpoint disponível apenas para WhatsApp Business.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        serializer = WhatsAppTestSendSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        msg = WhatsAppCloudService.send_template_message(
            integration=integration,
            recipient_phone=serializer.validated_data['recipient_phone'],
            template_name=serializer.validated_data['template_name'],
            dry_run=serializer.validated_data.get('dry_run', True),
        )
        return Response(WhatsAppMessageSerializer(msg, context={'request': request}).data)



class WhatsAppConnectionViewSet(TenantViewSetMixin, viewsets.ReadOnlyModelViewSet):
    """Expose only the authenticated technician's WhatsApp connections; managers can audit the tenant."""

    queryset = WhatsAppConnection.objects.select_related('organization', 'user').all()
    serializer_class = WhatsAppConnectionSerializer
    permission_classes = [IsActiveOrganizationMember, IsSameOrganization]
    filterset_fields = ['status']
    search_fields = ['display_phone_number', 'verified_name', 'user__email']
    ordering_fields = ['created_at', 'connected_at']

    def get_queryset(self):
        queryset = super().get_queryset()
        user = self.request.user
        if user.is_superuser or getattr(user, 'role', None) in ('admin', 'manager'):
            return queryset
        return queryset.filter(user=user)

    @extend_schema(tags=['Integrations'], summary='Desconectar o WhatsApp do técnico')
    @action(detail=True, methods=['post'], url_path='disconnect')
    def disconnect(self, request, pk=None):
        connection = self.get_object()
        connection.access_token_encrypted = ''
        connection.status = WhatsAppConnection.Status.DISCONNECTED
        connection.last_error = ''
        connection.save(update_fields=[
            'access_token_encrypted', 'status', 'last_error', 'updated_at'
        ])
        return Response(WhatsAppConnectionSerializer(connection, context={'request': request}).data)


class IntegrationLogViewSet(TenantViewSetMixin, viewsets.ReadOnlyModelViewSet):
    """Read-only viewset for integration operational logs and error history."""

    queryset = IntegrationLog.objects.select_related('integration', 'organization').all()
    serializer_class = IntegrationLogSerializer
    permission_classes = [IsActiveOrganizationMember, IsSameOrganization, IsManager]
    filterset_fields = ['integration', 'level', 'event_type']
    search_fields = ['event_type', 'message']
    ordering_fields = ['created_at', 'level']


class WhatsAppMessageViewSet(TenantViewSetMixin, viewsets.ReadOnlyModelViewSet):
    """Read-only viewset for outbound WhatsApp messages audit."""

    queryset = WhatsAppMessage.objects.select_related('organization', 'ticket', 'schedule').all()
    serializer_class = WhatsAppMessageSerializer
    permission_classes = [IsActiveOrganizationMember, IsSameOrganization, IsManager]
    filterset_fields = ['status', 'template_name', 'ticket']
    search_fields = ['recipient_phone', 'template_name']
    ordering_fields = ['created_at', 'sent_at']


class NotificationPreferenceViewSet(TenantViewSetMixin, viewsets.ModelViewSet):
    """Manage LGPD opt-in/opt-out preferences for WhatsApp and Calendar sync."""

    queryset = NotificationPreference.objects.select_related('organization', 'user', 'customer').all()
    serializer_class = NotificationPreferenceSerializer
    permission_classes = [IsActiveOrganizationMember, IsSameOrganization, IsManager]
    filterset_fields = ['user', 'customer', 'whatsapp_enabled', 'calendar_sync_enabled']
