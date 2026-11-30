"""
Root URL configuration for FWG Service Desk.
"""
from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import (
    SpectacularAPIView,
    SpectacularRedocView,
    SpectacularSwaggerView,
)
from rest_framework.routers import DefaultRouter

from apps.accounts.views import UserViewSet

users_router = DefaultRouter()
users_router.register(r'users', UserViewSet, basename='api-user')

api_v1_patterns = [
    path('', include('apps.core.urls')),
    path('', include(users_router.urls)),
    path('auth/', include('apps.accounts.urls')),
    path('organizations/', include('apps.organizations.urls')),
    path('customers/', include('apps.customers.urls')),
    path('tickets/', include('apps.tickets.urls')),
    path('teams/', include('apps.teams.urls')),
    path('vehicles/', include('apps.vehicles.urls')),
    path('scheduling/', include('apps.scheduling.urls')),
    path('schedules/', include('apps.scheduling.urls')),
    path('service-orders/', include('apps.service_orders.urls')),
    path('notifications/', include('apps.notifications.urls')),
    path('audit/', include('apps.audit.urls')),
    path('privacy/', include('apps.privacy.urls')),
    path('integrations/', include('apps.integrations.urls')),
]

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/v1/', include(api_v1_patterns)),
    path('api/v1/schema/', SpectacularAPIView.as_view(), name='schema'),
    path('api/v1/docs/', SpectacularSwaggerView.as_view(url_name='schema'), name='swagger-ui'),
    path('api/v1/redoc/', SpectacularRedocView.as_view(url_name='schema'), name='redoc'),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
    if 'debug_toolbar' in settings.INSTALLED_APPS:
        urlpatterns += [
            path('__debug__/', include('debug_toolbar.urls')),
        ]
