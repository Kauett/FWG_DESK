"""
Vehicle model for tracking field service fleet vehicles.
"""
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.db.models import Q

from apps.core.models import OrganizationMixin, TimeStampedModel


class Vehicle(OrganizationMixin, TimeStampedModel):
    """Fleet vehicle assigned to field teams and scheduling slots."""

    plate = models.CharField(max_length=10, db_index=True, verbose_name='Placa')
    model = models.CharField(max_length=100, verbose_name='Modelo')
    brand = models.CharField(max_length=100, verbose_name='Marca')
    year = models.PositiveIntegerField(
        validators=[MinValueValidator(1950), MaxValueValidator(2100)],
        verbose_name='Ano',
    )
    color = models.CharField(max_length=50, blank=True, default='', verbose_name='Cor')
    team = models.ForeignKey(
        'teams.Team',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='vehicles',
        verbose_name='Equipe',
    )
    is_available = models.BooleanField(default=True, db_index=True, verbose_name='Disponível')
    notes = models.TextField(blank=True, default='', verbose_name='Observações')

    class Meta(TimeStampedModel.Meta):
        verbose_name = 'Veículo'
        verbose_name_plural = 'Veículos'
        ordering = ['plate']
        constraints = [
            models.UniqueConstraint(
                fields=['organization', 'plate'],
                condition=Q(is_deleted=False),
                name='unique_active_vehicle_plate_per_org',
            ),
        ]

    def __str__(self) -> str:
        return f'{self.plate} - {self.brand} {self.model} ({self.year})'

    def save(self, *args, **kwargs):
        if self.plate:
            self.plate = self.plate.strip().upper()
        super().save(*args, **kwargs)
