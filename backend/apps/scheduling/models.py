"""
Schedule model with timezone validation and technician/vehicle overlap conflict helpers.
"""
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models

from apps.core.models import OrganizationMixin, TimeStampedModel


class Schedule(OrganizationMixin, TimeStampedModel):
    """Scheduled field visit linking a ticket, technician, team, and optional vehicle."""

    class Status(models.TextChoices):
        SCHEDULED = 'SCHEDULED', 'Agendado'
        CONFIRMED = 'CONFIRMED', 'Confirmado'
        IN_PROGRESS = 'IN_PROGRESS', 'Em Andamento'
        COMPLETED = 'COMPLETED', 'Concluído'
        CANCELLED = 'CANCELLED', 'Cancelado'
        RESCHEDULED = 'RESCHEDULED', 'Reagendado'

    ACTIVE_STATUSES = (
        Status.SCHEDULED,
        Status.CONFIRMED,
        Status.IN_PROGRESS,
    )

    ticket = models.ForeignKey(
        'tickets.Ticket',
        on_delete=models.CASCADE,
        related_name='schedules',
        verbose_name='Chamado',
    )
    team = models.ForeignKey(
        'teams.Team',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='schedules',
        verbose_name='Equipe',
    )
    technician = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='schedules',
        verbose_name='Técnico',
    )
    vehicle = models.ForeignKey(
        'vehicles.Vehicle',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='schedules',
        verbose_name='Veículo',
    )
    start_datetime = models.DateTimeField(db_index=True, verbose_name='Início')
    end_datetime = models.DateTimeField(db_index=True, verbose_name='Término')
    timezone = models.CharField(
        max_length=64,
        default='America/Sao_Paulo',
        verbose_name='Fuso Horário',
    )
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.SCHEDULED,
        db_index=True,
        verbose_name='Status',
    )
    notes = models.TextField(blank=True, default='', verbose_name='Observações')

    class Meta(TimeStampedModel.Meta):
        verbose_name = 'Agendamento'
        verbose_name_plural = 'Agendamentos'
        ordering = ['start_datetime']

    def __str__(self) -> str:
        return f'{self.ticket.protocol} - {self.technician} ({self.start_datetime:%d/%m/%Y %H:%M})'

    @classmethod
    def find_conflicts(
        cls,
        *,
        start_datetime,
        end_datetime,
        technician=None,
        vehicle=None,
        organization=None,
        exclude_id=None,
    ):
        """Return overlapping active schedules for technician and/or vehicle."""
        base_qs = cls.all_objects.filter(
            is_deleted=False,
            status__in=cls.ACTIVE_STATUSES,
            start_datetime__lt=end_datetime,
            end_datetime__gt=start_datetime,
        )
        if organization is not None:
            base_qs = base_qs.filter(organization=organization)
        if exclude_id is not None:
            base_qs = base_qs.exclude(pk=exclude_id)

        tech_conflicts = base_qs.filter(technician=technician) if technician is not None else cls.all_objects.none()
        vehicle_conflicts = base_qs.filter(vehicle=vehicle) if vehicle is not None else cls.all_objects.none()
        return tech_conflicts, vehicle_conflicts

    def clean(self):
        super().clean()
        if self.start_datetime and self.end_datetime and self.end_datetime <= self.start_datetime:
            raise ValidationError({'end_datetime': 'A data/hora de término deve ser posterior ao início.'})

        if self.timezone:
            try:
                ZoneInfo(self.timezone)
            except ZoneInfoNotFoundError:
                raise ValidationError({'timezone': f'Fuso horário inválido: {self.timezone}'})

        tech_id = getattr(self, 'technician_id', None)
        veh_id = getattr(self, 'vehicle_id', None)
        if self.status in self.ACTIVE_STATUSES and self.start_datetime and self.end_datetime:
            tech_conflicts, vehicle_conflicts = self.find_conflicts(
                start_datetime=self.start_datetime,
                end_datetime=self.end_datetime,
                technician=tech_id,
                vehicle=veh_id,
                organization=getattr(self, 'organization', None) if getattr(self, 'organization_id', None) else None,
                exclude_id=self.pk,
            )
            if tech_conflicts.exists():
                raise ValidationError(
                    {'technician': 'O técnico já possui outro agendamento conflitante neste horário.'}
                )
            if vehicle_conflicts.exists():
                raise ValidationError(
                    {'vehicle': 'O veículo já está reservado em outro agendamento neste horário.'}
                )

    def save(self, *args, **kwargs):
        if self.ticket_id and not self.organization_id:
            self.organization_id = self.ticket.organization_id
        super().save(*args, **kwargs)
