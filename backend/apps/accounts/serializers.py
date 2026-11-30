"""
Serializers for authentication, registration, profile, and user management.
"""
from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.db import transaction
from rest_framework import serializers
from rest_framework.exceptions import AuthenticationFailed
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

from apps.core.media_utils import validate_and_strip_image_metadata
from apps.core.serializers import TenantModelSerializer, TimeStampedModelSerializer
from apps.organizations.models import Organization

User = get_user_model()


class UserSerializer(TimeStampedModelSerializer):
    """Read serializer for user profiles and listings."""

    full_name = serializers.CharField(read_only=True)
    name = serializers.CharField(source='full_name', read_only=True)
    organization_name = serializers.CharField(
        source='organization.name',
        read_only=True,
        default=None,
    )

    class Meta:
        model = User
        fields = [
            'id',
            'email',
            'first_name',
            'last_name',
            'full_name',
            'name',
            'phone',
            'role',
            'organization',
            'organization_name',
            'is_active',
            'avatar',
            'last_login',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'last_login', 'created_at', 'updated_at']


class UserCreateUpdateSerializer(TenantModelSerializer):
    """Serializer for admins/managers to create and update users within their tenant."""

    password = serializers.CharField(
        write_only=True,
        required=False,
        allow_blank=False,
        style={'input_type': 'password'},
    )
    full_name = serializers.CharField(read_only=True)

    class Meta:
        model = User
        fields = [
            'id',
            'email',
            'password',
            'first_name',
            'last_name',
            'full_name',
            'phone',
            'role',
            'organization',
            'is_active',
            'avatar',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']

    def validate_email(self, value):
        normalized = value.strip().lower()
        qs = User.all_objects.filter(email__iexact=normalized)
        if self.instance is not None:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError('Já existe um usuário cadastrado com este e-mail.')
        return normalized

    def validate_avatar(self, value):
        if value:
            return validate_and_strip_image_metadata(value)
        return value

    def validate_password(self, value):
        validate_password(value, self.instance)
        return value

    def validate(self, attrs):
        if self.instance is None and not attrs.get('password'):
            raise serializers.ValidationError({'password': 'A senha é obrigatória ao criar um usuário.'})

        request = self.context.get('request')
        actor = getattr(request, 'user', None)
        target_role = attrs.get('role')
        if (
            actor
            and actor.is_authenticated
            and not actor.is_superuser
            and actor.role != User.Role.ADMIN
        ):
            if self.instance is not None and self.instance.role == User.Role.ADMIN:
                raise serializers.ValidationError(
                    'Apenas administradores podem alterar contas de administrador.'
                )
            if target_role == User.Role.ADMIN:
                raise serializers.ValidationError(
                    {'role': 'Apenas administradores podem atribuir o perfil de administrador.'}
                )
        return attrs

    def create(self, validated_data):
        password = validated_data.pop('password')
        return User.objects.create_user(password=password, **validated_data)

    def update(self, instance, validated_data):
        password = validated_data.pop('password', None)
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        if password:
            instance.set_password(password)
        instance.save()
        return instance


class CustomTokenObtainPairSerializer(TokenObtainPairSerializer):
    """JWT serializer enriching token claims and returning serialized user info."""

    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)
        token['email'] = user.email
        token['role'] = user.role
        token['full_name'] = user.get_full_name()
        token['organization_id'] = str(user.organization_id) if user.organization_id else None
        return token

    def validate(self, attrs):
        if 'email' in attrs and isinstance(attrs['email'], str):
            attrs['email'] = attrs['email'].strip().lower()
        data = super().validate(attrs)

        if self.user.is_deleted or not self.user.is_active:
            raise AuthenticationFailed('Conta de usuário inativa ou removida.')

        org = self.user.organization
        if org is not None and (org.is_deleted or not org.is_active):
            raise AuthenticationFailed('A organização vinculada está inativa.')

        data['user'] = UserSerializer(self.user, context=self.context).data
        data['access_token'] = data['access']
        data['refresh_token'] = data['refresh']
        data['token_type'] = 'Bearer'
        data['tokens'] = {
            'access_token': data['access'],
            'refresh_token': data['refresh'],
            'token_type': 'Bearer',
        }
        return data


class RegisterSerializer(serializers.ModelSerializer):
    """Serializer for public user registration (optionally provisioning a new organization)."""

    name = serializers.CharField(write_only=True, required=False, allow_blank=True, max_length=300)
    first_name = serializers.CharField(required=False, allow_blank=True, max_length=150)
    last_name = serializers.CharField(required=False, allow_blank=True, max_length=150)
    password = serializers.CharField(
        write_only=True,
        style={'input_type': 'password'},
    )
    password_confirm = serializers.CharField(
        write_only=True,
        required=False,
        style={'input_type': 'password'},
    )
    organization = serializers.PrimaryKeyRelatedField(read_only=True)
    role = serializers.CharField(read_only=True)
    organization_name = serializers.CharField(write_only=True, required=False, allow_blank=True, max_length=255)
    organization_cnpj = serializers.CharField(write_only=True, required=False, allow_blank=True, max_length=18)
    lgpd_accepted = serializers.BooleanField(write_only=True, required=True)

    class Meta:
        model = User
        fields = [
            'id',
            'email',
            'password',
            'password_confirm',
            'name',
            'first_name',
            'last_name',
            'phone',
            'role',
            'organization',
            'organization_name',
            'organization_cnpj',
            'lgpd_accepted',
        ]
        read_only_fields = ['id', 'role', 'organization']

    def validate_lgpd_accepted(self, value):
        raw = self.initial_data.get('lgpd_accepted')
        if raw is not True:
            raise serializers.ValidationError(
                'É obrigatório confirmar ciência do aviso de privacidade (LGPD) com valor booleano verdadeiro.'
            )
        return True

    def validate_email(self, value):
        normalized = value.strip().lower()
        if User.all_objects.filter(email__iexact=normalized).exists():
            raise serializers.ValidationError('Já existe um usuário cadastrado com este e-mail.')
        return normalized

    def validate(self, attrs):
        full_name = (attrs.pop('name', '') or '').strip()
        first_name = (attrs.get('first_name') or '').strip()
        last_name = (attrs.get('last_name') or '').strip()

        if full_name and not first_name:
            parts = full_name.split(None, 1)
            first_name = parts[0]
            if not last_name and len(parts) > 1:
                last_name = parts[1]

        if not first_name:
            raise serializers.ValidationError({'first_name': 'Este campo é obrigatório.'})

        attrs['first_name'] = first_name
        attrs['last_name'] = last_name

        password = attrs.get('password')
        password_confirm = attrs.pop('password_confirm', None)
        if password_confirm is not None and password != password_confirm:
            raise serializers.ValidationError({'password_confirm': 'As senhas não coincidem.'})
        validate_password(password)

        org_name = (attrs.get('organization_name') or '').strip()
        org_cnpj = (attrs.get('organization_cnpj') or '').strip()
        if org_cnpj and not org_name:
            raise serializers.ValidationError(
                {'organization_name': 'Informe o nome da organização ao informar o CNPJ.'}
            )
        if org_cnpj and Organization.all_objects.filter(cnpj=org_cnpj).exists():
            raise serializers.ValidationError(
                {'organization_cnpj': 'Já existe uma organização com este CNPJ.'}
            )
        attrs['organization_name'] = org_name
        attrs['organization_cnpj'] = org_cnpj
        return attrs

    @staticmethod
    def _generate_placeholder_cnpj() -> str:
        import secrets

        for _ in range(20):
            candidate = ''.join(str(secrets.randbelow(10)) for _ in range(14))
            if not Organization.all_objects.filter(cnpj=candidate).exists():
                return candidate
        raise serializers.ValidationError({'organization_cnpj': 'Não foi possível gerar um identificador para a organização.'})

    @transaction.atomic
    def create(self, validated_data):
        org_name = validated_data.pop('organization_name', None)
        org_cnpj = validated_data.pop('organization_cnpj', None)
        validated_data.pop('lgpd_accepted', None)
        password = validated_data.pop('password')

        organization = None
        if org_name:
            organization = Organization.objects.create(
                name=org_name,
                cnpj=org_cnpj or self._generate_placeholder_cnpj(),
            )
            validated_data['organization'] = organization
            validated_data['role'] = User.Role.ADMIN

        user = User.objects.create_user(password=password, **validated_data)

        if organization is not None:
            from apps.audit.middleware import get_client_ip
            from apps.privacy.models import ConsentRecord

            request = self.context.get('request')
            ConsentRecord.objects.create(
                organization=organization,
                user=user,
                subject_email=user.email,
                purpose='Ciência do Aviso de Privacidade para criação de conta e gestão operacional do Service Desk',
                policy_version='1.0',
                is_granted=True,
                ip_address=get_client_ip(request) if request else None,
                metadata={
                    'source': 'api_register',
                    'notice_id': 'lgpd-privacy-notice-v1',
                    'legal_basis': 'LGPD Art. 7º, V (Execução de contrato) e ciência do titular',
                    'user_agent': (request.META.get('HTTP_USER_AGENT', '')[:300] if request else ''),
                },
            )

        return user


class MeUpdateSerializer(TimeStampedModelSerializer):
    """Serializer for the authenticated user to view and edit their own profile safely."""

    full_name = serializers.CharField(read_only=True)
    name = serializers.CharField(source='full_name', read_only=True)
    organization_name = serializers.CharField(
        source='organization.name',
        read_only=True,
        default=None,
    )

    class Meta:
        model = User
        fields = [
            'id',
            'email',
            'first_name',
            'last_name',
            'full_name',
            'name',
            'phone',
            'role',
            'organization',
            'organization_name',
            'is_active',
            'avatar',
            'last_login',
            'created_at',
            'updated_at',
        ]
        read_only_fields = [
            'id',
            'email',
            'role',
            'organization',
            'is_active',
            'last_login',
            'created_at',
            'updated_at',
        ]

    def validate_avatar(self, value):
        if value:
            return validate_and_strip_image_metadata(value)
        return value


class ChangePasswordSerializer(serializers.Serializer):
    """Serializer for changing the current user's password."""

    old_password = serializers.CharField(write_only=True, style={'input_type': 'password'})
    new_password = serializers.CharField(write_only=True, style={'input_type': 'password'})
    new_password_confirm = serializers.CharField(
        write_only=True,
        required=False,
        style={'input_type': 'password'},
    )

    def validate_old_password(self, value):
        user = self.context['request'].user
        if not user.check_password(value):
            raise serializers.ValidationError('Senha atual incorreta.')
        return value

    def validate(self, attrs):
        new_password = attrs.get('new_password')
        confirm = attrs.get('new_password_confirm')
        if confirm is not None and new_password != confirm:
            raise serializers.ValidationError({'new_password_confirm': 'As novas senhas não coincidem.'})
        validate_password(new_password, self.context['request'].user)
        return attrs


class LogoutSerializer(serializers.Serializer):
    """Serializer for refresh token blacklisting on logout."""

    refresh = serializers.CharField(required=False)
    refresh_token = serializers.CharField(required=False)

    def validate(self, attrs):
        token = attrs.get('refresh') or attrs.get('refresh_token')
        if not token:
            raise serializers.ValidationError('O campo refresh ou refresh_token é obrigatório.')
        attrs['refresh'] = token
        return attrs
