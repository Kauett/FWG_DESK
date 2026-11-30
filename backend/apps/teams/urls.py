"""URL patterns for teams app."""
from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import TeamMemberViewSet, TeamViewSet

app_name = 'teams'

router = DefaultRouter()
router.register(r'members', TeamMemberViewSet, basename='team-member')
router.register(r'', TeamViewSet, basename='team')

urlpatterns = [
    path('', include(router.urls)),
]
