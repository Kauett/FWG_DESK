"""URL patterns for tickets app."""
from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import TicketHistoryViewSet, TicketViewSet

app_name = 'tickets'

router = DefaultRouter()
router.register(r'history', TicketHistoryViewSet, basename='ticket-history')
router.register(r'', TicketViewSet, basename='ticket')

urlpatterns = [
    path('', include(router.urls)),
]
