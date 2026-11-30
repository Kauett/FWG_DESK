"""
Serializers for Team and TeamMember management.
"""
from django.contrib.auth import get_user_model
from rest_framework import serializers

from apps.core.serializers import TenantModelSerializer

from .models import Team, TeamMember

User = get_user_model()


class TeamMemberSerializer(TenantModelSerializer):
    """Serializer for managing team memberships."""

    user_name = serializers.CharField(source='user.full_name', read_only=True)
    user_email = serializers.EmailField(source='user.email', read_only=True)
    user_role = serializers.CharField(source='user.role', read_only=True)
    team_name = serializers.CharField(source='team.name', read_only=True)

    class Meta:
        model = TeamMember
        fields = [
            'id',
            'organization',
            'team',
            'team_name',
            'user',
            'user_name',
            'user_email',
            'user_role',
            'is_leader',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']

    def validate(self, attrs):
        attrs = super().validate(attrs)
        org = self.get_target_organization(attrs)
        team = attrs.get('team', getattr(self.instance, 'team', None))
        user = attrs.get('user', getattr(self.instance, 'user', None))

        if team is not None and org is not None and team.organization_id != org.id:
            raise serializers.ValidationError({'team': 'Equipe pertence a outra organização.'})

        if user is not None and org is not None and user.organization_id != org.id:
            raise serializers.ValidationError({'user': 'Usuário pertence a outra organização.'})

        if team is not None and user is not None:
            qs = TeamMember.all_objects.filter(team=team, user=user, is_deleted=False)
            if self.instance is not None:
                qs = qs.exclude(pk=self.instance.pk)
            if qs.exists():
                raise serializers.ValidationError(
                    {'user': 'Este usuário já faz parte desta equipe.'}
                )
        return attrs


class TeamMemberActionSerializer(serializers.Serializer):
    """Serializer for quick add/remove member actions on TeamViewSet."""

    user = serializers.PrimaryKeyRelatedField(queryset=User.objects.all())
    is_leader = serializers.BooleanField(default=False, required=False)


class TeamSerializer(TenantModelSerializer):
    """Serializer for Team with nested members and vehicles summary."""

    members = TeamMemberSerializer(many=True, read_only=True)
    members_count = serializers.SerializerMethodField()
    vehicles = serializers.SerializerMethodField()

    class Meta:
        model = Team
        fields = [
            'id',
            'organization',
            'name',
            'region',
            'description',
            'is_active',
            'members_count',
            'members',
            'vehicles',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']

    def get_members_count(self, obj) -> int:
        return obj.members.filter(is_deleted=False).count()

    def get_vehicles(self, obj) -> list[dict]:
        return [
            {
                'id': str(v.id),
                'plate': v.plate,
                'brand': v.brand,
                'model': v.model,
                'year': v.year,
                'is_available': v.is_available,
            }
            for v in obj.vehicles.filter(is_deleted=False)
        ]

    def validate(self, attrs):
        attrs = super().validate(attrs)
        name = attrs.get('name', getattr(self.instance, 'name', None))
        org = self.get_target_organization(attrs)
        if name and org is not None:
            qs = Team.all_objects.filter(organization=org, name__iexact=name, is_deleted=False)
            if self.instance is not None:
                qs = qs.exclude(pk=self.instance.pk)
            if qs.exists():
                raise serializers.ValidationError(
                    {'name': 'Já existe uma equipe ativa com este nome nesta organização.'}
                )
        return attrs
