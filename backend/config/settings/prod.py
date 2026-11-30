"""
Production settings for FWG Service Desk project.

Target: Django on Vercel (serverless Python) + Supabase (Postgres + Storage).
"""
from .base import *  # noqa: F401, F403

DEBUG = False

from django.core.exceptions import ImproperlyConfigured

SECRET_KEY = env('SECRET_KEY', default=None) or env('DJANGO_SECRET_KEY')  # noqa: F405
if (
    not SECRET_KEY
    or len(SECRET_KEY) < 32
    or 'django-insecure' in SECRET_KEY
    or 'change-me' in SECRET_KEY
):
    raise ImproperlyConfigured(
        'SECRET_KEY insegura ou padrão detectada em produção. Defina uma chave aleatória forte (>= 32 caracteres).'
    )
SIMPLE_JWT['SIGNING_KEY'] = SECRET_KEY  # noqa: F405

ALLOWED_HOSTS = env.list('ALLOWED_HOSTS', default=['.vercel.app', '.vercel.live'])  # noqa: F405

# --- Database (Supabase) -------------------------------------------------------
# On serverless (Vercel) use the Supabase *Transaction pooler* (port 6543).
# Transaction mode does not support server-side cursors nor persistent
# connections, so both are disabled here.
DATABASES['default']['CONN_MAX_AGE'] = env.int('DB_CONN_MAX_AGE', default=0)  # noqa: F405
DATABASES['default'].setdefault('OPTIONS', {})  # noqa: F405
DATABASES['default']['OPTIONS'].setdefault('sslmode', 'require')  # noqa: F405
DATABASES['default']['DISABLE_SERVER_SIDE_CURSORS'] = env.bool(  # noqa: F405
    'DB_DISABLE_SERVER_SIDE_CURSORS', default=True
)

# --- CORS / CSRF ---------------------------------------------------------------
CORS_ALLOW_ALL_ORIGINS = False
CORS_ALLOWED_ORIGINS = env.list('CORS_ALLOWED_ORIGINS', default=[])  # noqa: F405
CORS_ALLOW_CREDENTIALS = True
CSRF_TRUSTED_ORIGINS = env.list('CSRF_TRUSTED_ORIGINS', default=[])  # noqa: F405

# --- Security ------------------------------------------------------------------
SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')
SECURE_SSL_REDIRECT = env.bool('SECURE_SSL_REDIRECT', default=True)  # noqa: F405
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True
SECURE_BROWSER_XSS_FILTER = True
SECURE_CONTENT_TYPE_NOSNIFF = True
X_FRAME_OPTIONS = 'DENY'
SECURE_HSTS_SECONDS = env.int('SECURE_HSTS_SECONDS', default=31536000)  # noqa: F405
SECURE_HSTS_INCLUDE_SUBDOMAINS = True
SECURE_HSTS_PRELOAD = True
SECURE_REFERRER_POLICY = 'strict-origin-when-cross-origin'

# --- Static files (WhiteNoise) -------------------------------------------------
MIDDLEWARE.insert(  # noqa: F405
    MIDDLEWARE.index('django.middleware.security.SecurityMiddleware') + 1,  # noqa: F405
    'whitenoise.middleware.WhiteNoiseMiddleware',
)

STORAGES = {
    'default': {
        'BACKEND': 'django.core.files.storage.FileSystemStorage',
    },
    'staticfiles': {
        'BACKEND': 'whitenoise.storage.CompressedStaticFilesStorage',
    },
}

# --- Media files (Supabase Storage via S3 protocol) ----------------------------
# Vercel's filesystem is read-only/ephemeral, so uploads (avatars, logos,
# service order photos) must go to object storage.
USE_S3 = env.bool('USE_S3', default=False)  # noqa: F405
if USE_S3:
    AWS_ACCESS_KEY_ID = env('AWS_ACCESS_KEY_ID')  # noqa: F405
    AWS_SECRET_ACCESS_KEY = env('AWS_SECRET_ACCESS_KEY')  # noqa: F405
    AWS_STORAGE_BUCKET_NAME = env('AWS_STORAGE_BUCKET_NAME', default='media')  # noqa: F405
    AWS_S3_REGION_NAME = env('AWS_S3_REGION_NAME', default='sa-east-1')  # noqa: F405
    # Supabase: https://<project-ref>.storage.supabase.co/storage/v1/s3
    AWS_S3_ENDPOINT_URL = env('AWS_S3_ENDPOINT_URL', default=None)  # noqa: F405
    AWS_S3_SIGNATURE_VERSION = 's3v4'
    AWS_S3_ADDRESSING_STYLE = 'path'
    AWS_DEFAULT_ACL = None
    AWS_QUERYSTRING_AUTH = True  # private bucket -> signed URLs
    AWS_S3_FILE_OVERWRITE = False
    STORAGES['default'] = {
        'BACKEND': 'storages.backends.s3.S3Storage',
    }

# --- API Docs (restricted in production) ---------------------------------------
SPECTACULAR_SETTINGS = {
    **SPECTACULAR_SETTINGS,  # noqa: F405
    'SERVE_PERMISSIONS': ['rest_framework.permissions.IsAdminUser'],
}

# --- Celery --------------------------------------------------------------------
# There is no Celery worker/Redis on Vercel. Run tasks inline unless a broker
# is explicitly configured.
CELERY_TASK_ALWAYS_EAGER = env.bool('CELERY_TASK_ALWAYS_EAGER', default=True)  # noqa: F405
CELERY_TASK_EAGER_PROPAGATES = True

SENTRY_DSN = env('SENTRY_DSN', default='')  # noqa: F405
if SENTRY_DSN:
    import sentry_sdk
    from sentry_sdk.integrations.celery import CeleryIntegration
    from sentry_sdk.integrations.django import DjangoIntegration

    sentry_sdk.init(
        dsn=SENTRY_DSN,
        integrations=[DjangoIntegration(), CeleryIntegration()],
        traces_sample_rate=env.float('SENTRY_TRACES_SAMPLE_RATE', default=0.1),  # noqa: F405
        send_default_pii=False,
    )
