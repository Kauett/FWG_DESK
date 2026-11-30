"""
Customer model scoped per tenant organization.
"""
from django.db import models
from django.db.models import Q

from apps.core.models import OrganizationMixin, TimeStampedModel


class Customer(OrganizationMixin, TimeStampedModel):
    """Client company or individual serviced by the tenant organization."""

    name = models.CharField(max_length=255, verbose_name='Nome / Razão Social')
    trade_name = models.CharField(
        max_length=255,
        blank=True,
        default='',
        verbose_name='Nome Fantasia',
    )
    cnpj = models.CharField(
        max_length=18,
        blank=True,
        default='',
        db_index=True,
        verbose_name='CNPJ / CPF',
    )
    email = models.EmailField(blank=True, default='', verbose_name='E-mail')
    phone = models.CharField(max_length=20, blank=True, default='', verbose_name='Telefone')
    address = models.CharField(max_length=500, blank=True, default='', verbose_name='Endereço')
    city = models.CharField(max_length=100, blank=True, default='', verbose_name='Cidade')
    state = models.CharField(max_length=2, blank=True, default='', verbose_name='UF')
    zip_code = models.CharField(max_length=10, blank=True, default='', verbose_name='CEP')
    notes = models.TextField(blank=True, default='', verbose_name='Observações')
    contact_name = models.CharField(
        max_length=255,
        blank=True,
        default='',
        verbose_name='Nome do Contato',
    )
    contact_phone = models.CharField(
        max_length=20,
        blank=True,
        default='',
        verbose_name='Telefone do Contato',
    )
    contact_email = models.EmailField(
        blank=True,
        default='',
        verbose_name='E-mail do Contato',
    )
    is_active = models.BooleanField(default=True, db_index=True, verbose_name='Ativo')

    class Meta(TimeStampedModel.Meta):
        verbose_name = 'Cliente'
        verbose_name_plural = 'Clientes'
        ordering = ['name']
        constraints = [
            models.UniqueConstraint(
                fields=['organization', 'cnpj'],
                condition=Q(is_deleted=False) & ~Q(cnpj=''),
                name='unique_active_customer_cnpj_per_org',
            ),
        ]

    def __str__(self) -> str:
        display = self.trade_name or self.name
        return f'{display} ({self.cnpj})' if self.cnpj else display

    def save(self, *args, **kwargs):
        if self.state:
            self.state = self.state.strip().upper()[:2]
        super().save(*args, **kwargs)
