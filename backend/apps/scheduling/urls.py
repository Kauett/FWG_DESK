"""URL patterns for scheduling app."""
from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import ScheduleViewSet

app_name = 'scheduling'

router = DefaultRouter()
router.register(r'', ScheduleViewSet, basename='schedule')

urlpatterns = [
    path('', include(router.urls)),
]
