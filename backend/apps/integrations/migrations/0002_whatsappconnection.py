# Generated for per-technician WhatsApp Cloud API connections.
import django.db.models.deletion
import django.db.models.manager
import uuid
from django.conf import settings
from django.db import migrations, models
from django.db.models import Q


class Migration(migrations.Migration):

    dependencies = [
        ('integrations', '0001_initial'),
        ('organizations', '0001_initial'),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name='WhatsAppConnection',
            fields=[
                ('id', models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ('created_at', models.DateTimeField(auto_now_add=True, verbose_name='Criado em')),
                ('updated_at', models.DateTimeField(auto_now=True, verbose_name='Atualizado em')),
                ('is_deleted', models.BooleanField(db_index=True, default=False, verbose_name='Excluído')),
                ('waba_id', models.CharField(blank=True, default='', max_length=64, verbose_name='WhatsApp Business Account ID')),
                ('phone_number_id', models.CharField(blank=True, default='', max_length=64, verbose_name='Phone Number ID')),
                ('display_phone_number', models.CharField(blank=True, default='', max_length=32, verbose_name='Número exibido')),
                ('verified_name', models.CharField(blank=True, default='', max_length=255, verbose_name='Nome verificado')),
                ('meta_business_id', models.CharField(blank=True, default='', max_length=64, verbose_name='Meta Business ID')),
                ('meta_user_id', models.CharField(blank=True, default='', max_length=128, verbose_name='Meta User ID')),
                ('access_token_encrypted', models.TextField(blank=True, default='', verbose_name='Token de acesso cifrado')),
                ('token_expires_at', models.DateTimeField(blank=True, null=True, verbose_name='Expiração do token')),
                ('status', models.CharField(choices=[('PENDING', 'Aguardando autorização'), ('CONNECTED', 'Conectado'), ('DISCONNECTED', 'Desconectado'), ('ERROR', 'Erro'), ('REAUTH_REQUIRED', 'Reautorização necessária')], db_index=True, default='PENDING', max_length=24, verbose_name='Status')),
                ('connected_at', models.DateTimeField(blank=True, null=True, verbose_name='Conectado em')),
                ('last_error', models.TextField(blank=True, default='', verbose_name='Último erro')),
                ('metadata', models.JSONField(blank=True, default=dict, verbose_name='Metadados não sensíveis')),
                ('organization', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='%(app_label)s_%(class)s_set', to='organizations.organization', verbose_name='Organização')),
                ('user', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='whatsapp_connections', to=settings.AUTH_USER_MODEL, verbose_name='Técnico responsável')),
            ],
            options={
                'verbose_name': 'Conexão WhatsApp',
                'verbose_name_plural': 'Conexões WhatsApp',
                'ordering': ['-created_at'],
                'abstract': False,
                'base_manager_name': 'all_objects',
            },
            managers=[
                ('objects', django.db.models.manager.Manager()),
                ('all_objects', django.db.models.manager.Manager()),
            ],
        ),
        migrations.AddConstraint(
            model_name='whatsappconnection',
            constraint=models.UniqueConstraint(
                fields=('phone_number_id',),
                condition=Q(is_deleted=False) & ~Q(phone_number_id=''),
                name='unique_active_whatsapp_phone_number_id',
            ),
        ),
        migrations.AddIndex(
            model_name='whatsappconnection',
            index=models.Index(fields=['organization', 'user', 'status'], name='wa_conn_org_user_status_idx'),
        ),
    ]
