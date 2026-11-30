"""
WSGI config for FWG Service Desk project.
"""
import os

from django.core.wsgi import get_wsgi_application

# On Vercel default to production settings; locally keep dev settings.
_default_settings = 'config.settings.prod' if os.environ.get('VERCEL') else 'config.settings.dev'
os.environ.setdefault('DJANGO_SETTINGS_MODULE', _default_settings)

application = get_wsgi_application()
app = application
