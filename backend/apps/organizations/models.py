"""
Organization model representing tenant companies in FWG Service Desk.
"""
import re

from django.core.exceptions import ValidationError
from django.db import models
from django.utils.text import slugify

from apps.core.models import TimeStampedModel


def validate_cnpj(value: str) -> None:
    """Validate that CNPJ contains exactly 14 numeric digits."""
    digits = re.sub(r'\D', '', value or '')
    if len(digits) != 14:
        raise ValidationError('CNPJ inválido. Deve conter exatamente 14 dígitos numéricos.')


class Organization(TimeStampedModel):
    """Tenant organization (company using FWG Service Desk)."""

    name = models.CharField(max_length=255, verbose_name='Nome / Razão Social')
    slug = models.SlugField(max_length=255, unique=True, blank=True, verbose_name='Slug')
    cnpj = models.CharField(
        max_length=18,
        unique=True,
        validators=[validate_cnpj],
        verbose_name='CNPJ',
    )
    address = models.TextField(blank=True, default='', verbose_name='Endereço')
    phone = models.CharField(max_length=20, blank=True, default='', verbose_name='Telefone')
    email = models.EmailField(blank=True, default='', verbose_name='E-mail')
    logo = models.ImageField(
        upload_to='organizations/logos/',
        null=True,
        blank=True,
        verbose_name='Logo',
    )
    settings = models.JSONField(default=dict, blank=True, verbose_name='Configurações')
    is_active = models.BooleanField(default=True, db_index=True, verbose_name='Ativa')

    class Meta(TimeStampedModel.Meta):
        verbose_name = 'Organização'
        verbose_name_plural = 'Organizações'
        ordering = ['name']

    def __str__(self) -> str:
        return f'{self.name} ({self.cnpj})'

    def save(self, *args, **kwargs):
        if not self.slug:
            base_slug = slugify(self.name) or 'organization'
            slug_candidate = base_slug[:240]
            counter = 1
            while Organization.all_objects.filter(slug=slug_candidate).exclude(pk=self.pk).exists():
                slug_candidate = f'{base_slug[:235]}-{counter}'
                counter += 1
            self.slug = slug_candidate
        super().save(*args, **kwargs)
