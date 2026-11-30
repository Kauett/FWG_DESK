"""
Development settings for FWG Service Desk project.
"""
from .base import *  # noqa: F401, F403

DEBUG = True

ALLOWED_HOSTS = env.list('ALLOWED_HOSTS', default=['*'])

# Fallback to local SQLite for frictionless local development without Docker
if not env('DATABASE_URL', default=None) and env('POSTGRES_HOST', default='localhost') in ('localhost', '127.0.0.1'):
    DATABASES = {
        'default': {
            'ENGINE': 'django.db.backends.sqlite3',
            'NAME': BASE_DIR / 'db.sqlite3',
        }
    }

CORS_ALLOW_ALL_ORIGINS = True
CORS_ALLOW_CREDENTIALS = True

INSTALLED_APPS += ['debug_toolbar']  # noqa: F405

MIDDLEWARE = [
    'debug_toolbar.middleware.DebugToolbarMiddleware',
    *MIDDLEWARE,  # noqa: F405
]

INTERNAL_IPS = [
    '127.0.0.1',
    'localhost',
]

DEBUG_TOOLBAR_CONFIG = {
    'SHOW_TOOLBAR_CALLBACK': lambda request: DEBUG,
}

EMAIL_BACKEND = 'django.core.mail.backends.console.EmailBackend'
