"""
Celery tasks for asynchronous notification creation and delivery.
"""
from celery import shared_task
from django.contrib.auth import get_user_model

from apps.organizations.models import Organization

from .models import Notification

User = get_user_model()


@shared_task(name='notifications.create_notification')
def create_notification_task(
    *,
    organization_id: str,
    recipient_id: str,
    title: str,
    message: str,
    notification_type: str = Notification.NotificationType.INFO,
    channel: str = Notification.Channel.IN_APP,
    related_model: str = '',
    related_object_id: str | None = None,
    metadata: dict | None = None,
) -> str | None:
    """Create a notification asynchronously in Celery worker."""
    organization = Organization.objects.filter(id=organization_id, is_active=True).first()
    recipient = User.objects.filter(id=recipient_id, is_active=True).first()
    if organization is None or recipient is None:
        return None

    if not related_object_id:
        related_object_id = None

    notification = Notification.objects.create(
        organization=organization,
        recipient=recipient,
        title=title,
        message=message,
        notification_type=notification_type,
        channel=channel,
        related_model=related_model,
        related_object_id=related_object_id,
        metadata=metadata or {},
    )
    return str(notification.id)
