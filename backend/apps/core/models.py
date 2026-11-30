"""
Core models, soft-delete managers, and multi-tenant context helpers.
"""
import uuid
from contextlib import contextmanager
from contextvars import ContextVar
from typing import TYPE_CHECKING, Optional

from django.db import models
from django.utils import timezone

if TYPE_CHECKING:
    from apps.organizations.models import Organization

_current_organization: ContextVar[Optional['Organization']] = ContextVar(
    'current_organization',
    default=None,
)


def get_current_organization() -> Optional['Organization']:
    """Return the active tenant organization for the current execution context."""
    return _current_organization.get()


def set_current_organization(organization: Optional['Organization']):
    """Set the active tenant organization and return the ContextVar reset token."""
    return _current_organization.set(organization)


def reset_current_organization(token) -> None:
    """Reset the active tenant organization using a previous ContextVar token."""
    _current_organization.reset(token)


def clear_current_organization() -> None:
    """Clear the active tenant organization for the current context."""
    _current_organization.set(None)


@contextmanager
def tenant_context(organization: Optional['Organization']):
    """Temporarily bind a tenant organization within a with-block (useful in Celery tasks and tests)."""
    token = set_current_organization(organization)
    try:
        yield organization
    finally:
        reset_current_organization(token)


class SoftDeleteQuerySet(models.QuerySet):
    """QuerySet supporting soft deletion and restoration."""

    def delete(self):
        return super().update(is_deleted=True, updated_at=timezone.now())

    def hard_delete(self):
        return super().delete()

    def restore(self):
        return super().update(is_deleted=False, updated_at=timezone.now())

    def alive(self):
        return self.filter(is_deleted=False)

    def dead(self):
        return self.filter(is_deleted=True)


class SoftDeleteManager(models.Manager):
    """Default manager that excludes soft-deleted records."""

    def get_queryset(self):
        return SoftDeleteQuerySet(self.model, using=self._db).filter(is_deleted=False)

    def all_with_deleted(self):
        return SoftDeleteQuerySet(self.model, using=self._db)

    def deleted_only(self):
        return SoftDeleteQuerySet(self.model, using=self._db).filter(is_deleted=True)


class TenantQuerySet(SoftDeleteQuerySet):
    """QuerySet scoped to an organization."""

    def for_organization(self, organization):
        return self.filter(organization=organization)


class TenantManager(SoftDeleteManager):
    """Manager that filters soft-deleted rows and scopes queries to current tenant when set."""

    def get_queryset(self):
        qs = TenantQuerySet(self.model, using=self._db).filter(is_deleted=False)
        org = get_current_organization()
        if org is not None:
            qs = qs.filter(organization=org)
        return qs

    def for_organization(self, organization):
        return TenantQuerySet(self.model, using=self._db).filter(
            is_deleted=False,
            organization=organization,
        )

    def all_tenants(self):
        return TenantQuerySet(self.model, using=self._db).filter(is_deleted=False)


class TimeStampedModel(models.Model):
    """Abstract base model with UUID PK, timestamps, and soft delete."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    created_at = models.DateTimeField(auto_now_add=True, verbose_name='Criado em')
    updated_at = models.DateTimeField(auto_now=True, verbose_name='Atualizado em')
    is_deleted = models.BooleanField(default=False, db_index=True, verbose_name='Excluído')

    objects = SoftDeleteManager()
    all_objects = models.Manager()

    class Meta:
        abstract = True
        ordering = ['-created_at']
        base_manager_name = 'all_objects'

    def delete(self, using=None, keep_parents=False):
        self.is_deleted = True
        self.save(update_fields=['is_deleted', 'updated_at'])

    def hard_delete(self, using=None, keep_parents=False):
        return super().delete(using=using, keep_parents=keep_parents)

    def restore(self):
        self.is_deleted = False
        self.save(update_fields=['is_deleted', 'updated_at'])


class OrganizationMixin(models.Model):
    """Abstract mixin adding tenant organization FK and TenantManager.

    Always place OrganizationMixin before TimeStampedModel in MRO when inheriting both,
    so TenantManager takes precedence as the default `objects` manager.
    """

    organization = models.ForeignKey(
        'organizations.Organization',
        on_delete=models.CASCADE,
        related_name='%(app_label)s_%(class)s_set',
        verbose_name='Organização',
    )

    objects = TenantManager()
    all_objects = models.Manager()

    class Meta:
        abstract = True


class TenantModel(OrganizationMixin, TimeStampedModel):
    """Convenience abstract base combining OrganizationMixin and TimeStampedModel."""

    class Meta(TimeStampedModel.Meta):
        abstract = True
