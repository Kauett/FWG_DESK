"""URL patterns for service_orders app."""
from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import ServiceOrderViewSet

app_name = 'service_orders'

router = DefaultRouter()
router.register(r'', ServiceOrderViewSet, basename='service-order')

urlpatterns = [
    path('', include(router.urls)),
]
