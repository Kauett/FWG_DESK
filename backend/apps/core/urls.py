"""URL patterns for core app."""
from django.urls import path

from .views import HealthCheckView, ProtectedMediaView

app_name = 'core'

urlpatterns = [
    path('health/', HealthCheckView.as_view(), name='health-check'),
    path('media/<path:file_path>', ProtectedMediaView.as_view(), name='protected-media'),
]
