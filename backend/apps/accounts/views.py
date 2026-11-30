"""
Authentication and user management views.
"""
from django.contrib.auth import get_user_model
from drf_spectacular.utils import extend_schema, extend_schema_view, inline_serializer
from rest_framework import generics, serializers, status, viewsets
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from apps.core.permissions import IsAdmin, IsManager, IsSameOrganization
from apps.core.views import TenantViewSetMixin

from .serializers import (
    ChangePasswordSerializer,
    CustomTokenObtainPairSerializer,
    LogoutSerializer,
    MeUpdateSerializer,
    RegisterSerializer,
    UserCreateUpdateSerializer,
    UserSerializer,
)

User = get_user_model()


@extend_schema(tags=['Auth'], summary='Autenticar usuário e obter tokens JWT')
class LoginView(TokenObtainPairView):
    """Authenticate with email and password to obtain access and refresh JWT tokens."""

    permission_classes = [AllowAny]
    throttle_scope = 'auth'
    serializer_class = CustomTokenObtainPairSerializer


@extend_schema(tags=['Auth'], summary='Renovar access token JWT')
class RefreshTokenView(TokenRefreshView):
    """Refresh an expired access token using a valid refresh token."""

    permission_classes = [AllowAny]


@extend_schema(
    tags=['Auth'],
    summary='Realizar logout e invalidar refresh token',
    request=LogoutSerializer,
    responses={204: None},
)
class LogoutView(APIView):
    """Blacklist the provided refresh token on logout."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = LogoutSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            token = RefreshToken(serializer.validated_data['refresh'])
            token.blacklist()
        except TokenError:
            return Response(
                {'detail': 'Refresh token inválido ou expirado.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response(status=status.HTTP_204_NO_CONTENT)


@extend_schema(
    tags=['Auth'],
    summary='Registrar novo usuário',
    request=RegisterSerializer,
    responses={
        201: inline_serializer(
            name='RegisterResponse',
            fields={
                'user': UserSerializer(),
                'refresh': serializers.CharField(),
                'access': serializers.CharField(),
            },
        )
    },
)
class RegisterView(generics.CreateAPIView):
    """Register a new user account and immediately issue JWT tokens."""

    permission_classes = [AllowAny]
    throttle_scope = 'auth'
    serializer_class = RegisterSerializer

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()

        if request.data.get('lgpd_accepted') and user.organization_id:
            try:
                from apps.audit.middleware import get_client_ip
                from apps.privacy.models import ConsentRecord

                ConsentRecord.objects.create(
                    organization=user.organization,
                    user=user,
                    subject_email=user.email,
                    purpose='Ciência e aceite da Política de Privacidade (LGPD - Lei nº 13.709/2018)',
                    policy_version='1.0',
                    is_granted=True,
                    ip_address=get_client_ip(request),
                    metadata={'source': 'register_page'},
                )
            except Exception:
                pass

        refresh = CustomTokenObtainPairSerializer.get_token(user)
        return Response(
            {
                'user': UserSerializer(user, context={'request': request}).data,
                'refresh': str(refresh),
                'access': str(refresh.access_token),
            },
            status=status.HTTP_201_CREATED,
        )


@extend_schema_view(
    get=extend_schema(tags=['Auth'], summary='Obter perfil do usuário autenticado'),
    put=extend_schema(tags=['Auth'], summary='Atualizar perfil do usuário autenticado'),
    patch=extend_schema(tags=['Auth'], summary='Atualizar parcialmente perfil do usuário autenticado'),
)
class MeView(generics.RetrieveUpdateAPIView):
    """Retrieve or update the authenticated user's profile."""

    permission_classes = [IsAuthenticated]
    serializer_class = MeUpdateSerializer

    def get_object(self):
        return self.request.user


@extend_schema(
    tags=['Auth'],
    summary='Alterar senha do usuário autenticado',
    request=ChangePasswordSerializer,
    responses={
        200: inline_serializer(
            name='ChangePasswordResponse',
            fields={'detail': serializers.CharField()},
        )
    },
)
class ChangePasswordView(generics.GenericAPIView):
    """Change password for the currently authenticated user."""

    permission_classes = [IsAuthenticated]
    serializer_class = ChangePasswordSerializer

    def post(self, request):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        request.user.set_password(serializer.validated_data['new_password'])
        request.user.save(update_fields=['password', 'updated_at'])
        return Response({'detail': 'Senha alterada com sucesso.'}, status=status.HTTP_200_OK)


@extend_schema_view(
    list=extend_schema(tags=['Users'], summary='Listar usuários da organização'),
    retrieve=extend_schema(tags=['Users'], summary='Detalhar usuário'),
    create=extend_schema(tags=['Users'], summary='Criar usuário na organização'),
    update=extend_schema(tags=['Users'], summary='Atualizar usuário'),
    partial_update=extend_schema(tags=['Users'], summary='Atualizar parcialmente usuário'),
    destroy=extend_schema(tags=['Users'], summary='Remover usuário (soft delete)'),
)
class UserViewSet(TenantViewSetMixin, viewsets.ModelViewSet):
    """CRUD ViewSet for managing users within the tenant organization."""

    queryset = User.objects.select_related('organization').all()
    filterset_fields = ['role', 'is_active']
    search_fields = ['email', 'first_name', 'last_name', 'phone']
    ordering_fields = ['first_name', 'last_name', 'email', 'role', 'created_at']

    def get_permissions(self):
        if self.action in ('create', 'update', 'partial_update', 'destroy'):
            return [IsManager(), IsSameOrganization()]
        return [IsAuthenticated(), IsSameOrganization()]

    def perform_destroy(self, instance):
        actor = self.request.user
        if not actor.is_superuser and actor.role != User.Role.ADMIN and instance.role == User.Role.ADMIN:
            from apps.core.exceptions import BusinessRuleException

            raise BusinessRuleException('Apenas administradores podem excluir outro administrador.')
        super().perform_destroy(instance)

    def get_serializer_class(self):
        if self.action in ('create', 'update', 'partial_update'):
            return UserCreateUpdateSerializer
        return UserSerializer
