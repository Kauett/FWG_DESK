"""URL patterns for privacy app."""
from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    ConsentRecordViewSet,
    DataSubjectRequestViewSet,
    PrivacyIncidentViewSet,
)

app_name = 'privacy'

router = DefaultRouter()
router.register(r'requests', DataSubjectRequestViewSet, basename='data-subject-request')
router.register(r'consents', ConsentRecordViewSet, basename='consent-record')
router.register(r'incidents', PrivacyIncidentViewSet, basename='privacy-incident')

urlpatterns = [
    path('', include(router.urls)),
]
