"""
URL routing for Integrations module.
"""
from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    IntegrationLogViewSet,
    IntegrationViewSet,
    NotificationPreferenceViewSet,
    WhatsAppMessageViewSet,
    WhatsAppConnectionViewSet,
)

router = DefaultRouter()
router.register(r'logs', IntegrationLogViewSet, basename='integration-log')
router.register(r'whatsapp-connections', WhatsAppConnectionViewSet, basename='whatsapp-connection')
router.register(r'whatsapp-messages', WhatsAppMessageViewSet, basename='whatsapp-message')
router.register(r'preferences', NotificationPreferenceViewSet, basename='notification-preference')
router.register(r'', IntegrationViewSet, basename='integration')

urlpatterns = [
    path('', include(router.urls)),
]
