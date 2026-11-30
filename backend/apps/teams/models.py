"""
Team and TeamMember models for organizing field service technicians.
"""
from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import Q

from apps.core.models import OrganizationMixin, TimeStampedModel


class Team(OrganizationMixin, TimeStampedModel):
    """Technical field team operating in a specific region."""

    name = models.CharField(max_length=150, verbose_name='Nome da Equipe')
    region = models.CharField(max_length=150, blank=True, default='', verbose_name='Região')
    description = models.TextField(blank=True, default='', verbose_name='Descrição')
    is_active = models.BooleanField(default=True, db_index=True, verbose_name='Ativa')

    class Meta(TimeStampedModel.Meta):
        verbose_name = 'Equipe'
        verbose_name_plural = 'Equipes'
        ordering = ['name']
        constraints = [
            models.UniqueConstraint(
                fields=['organization', 'name'],
                condition=Q(is_deleted=False),
                name='unique_active_team_name_per_org',
            ),
        ]

    def __str__(self) -> str:
        return f'{self.name} ({self.region})' if self.region else self.name


class TeamMember(OrganizationMixin, TimeStampedModel):
    """Association between a User and a Team with optional leader flag."""

    team = models.ForeignKey(
        Team,
        on_delete=models.CASCADE,
        related_name='members',
        verbose_name='Equipe',
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='team_memberships',
        verbose_name='Usuário',
    )
    is_leader = models.BooleanField(default=False, verbose_name='Líder da Equipe')

    class Meta(TimeStampedModel.Meta):
        verbose_name = 'Membro de Equipe'
        verbose_name_plural = 'Membros de Equipe'
        ordering = ['-is_leader', 'created_at']
        constraints = [
            models.UniqueConstraint(
                fields=['team', 'user'],
                condition=Q(is_deleted=False),
                name='unique_active_team_member',
            ),
        ]

    def __str__(self) -> str:
        role_tag = ' [Líder]' if self.is_leader else ''
        return f'{self.user} - {self.team.name}{role_tag}'

    def clean(self):
        super().clean()
        if self.team_id and self.user_id:
            if self.user.organization_id and self.user.organization_id != self.team.organization_id:
                raise ValidationError('O usuário e a equipe devem pertencer à mesma organização.')

    def save(self, *args, **kwargs):
        if self.team_id and not self.organization_id:
            self.organization_id = self.team.organization_id
        super().save(*args, **kwargs)
