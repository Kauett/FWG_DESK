"""
Security, RBAC, multi-tenancy, LGPD, AuditMiddleware, and ticket workflow tests.
"""
import pytest
from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APIClient

from apps.audit.models import AuditLog
from apps.customers.models import Customer
from apps.organizations.models import Organization
from apps.privacy.models import ConsentRecord
from apps.tickets.models import Ticket

User = get_user_model()


@pytest.mark.django_db
class TestSecurityAndWorkflows:
    def setup_method(self):
        self.client = APIClient()

        self.org_a = Organization.objects.create(name='Org Alpha', cnpj='11111111000111')
        self.org_b = Organization.objects.create(name='Org Beta', cnpj='22222222000122')

        self.admin_a = User.objects.create_user(
            email='admin@alpha.com',
            password='StrongPassword123!',
            first_name='Admin',
            last_name='Alpha',
            role=User.Role.ADMIN,
            organization=self.org_a,
        )
        self.manager_a = User.objects.create_user(
            email='manager@alpha.com',
            password='StrongPassword123!',
            first_name='Manager',
            last_name='Alpha',
            role=User.Role.MANAGER,
            organization=self.org_a,
        )
        self.tech_a = User.objects.create_user(
            email='tech@alpha.com',
            password='StrongPassword123!',
            first_name='Tech',
            last_name='Alpha',
            role=User.Role.TECHNICIAN,
            organization=self.org_a,
        )
        self.admin_b = User.objects.create_user(
            email='admin@beta.com',
            password='StrongPassword123!',
            first_name='Admin',
            last_name='Beta',
            role=User.Role.ADMIN,
            organization=self.org_b,
        )
        self.customer_a = Customer.objects.create(
            organization=self.org_a,
            name='Cliente Alpha',
            cnpj='33333333000133',
            phone='11999990001',
        )
        self.customer_b = Customer.objects.create(
            organization=self.org_b,
            name='Cliente Beta',
            cnpj='44444444000144',
            phone='11999990002',
        )

    def test_register_cannot_escalate_role_or_hijack_organization(self):
        # String "false" or missing lgpd_accepted must be rejected strictly
        bad_res = self.client.post(
            '/api/v1/auth/register/',
            {
                'name': 'Atacante Teste',
                'email': 'attacker-no-lgpd@evil.com',
                'password': 'StrongPassword123!',
                'lgpd_accepted': 'false',
            },
            format='json',
        )
        assert bad_res.status_code == status.HTTP_400_BAD_REQUEST

        res = self.client.post(
            '/api/v1/auth/register/',
            {
                'name': 'Atacante Teste',
                'email': 'attacker@evil.com',
                'password': 'StrongPassword123!',
                'role': 'admin',
                'organization': str(self.org_b.id),
                'lgpd_accepted': True,
            },
            format='json',
        )
        assert res.status_code == status.HTTP_201_CREATED
        created = User.all_objects.get(email='attacker@evil.com')
        assert created.organization_id != self.org_b.id
        assert created.role != User.Role.ADMIN

    def test_register_with_organization_and_lgpd_creates_consent_record(self):
        res = self.client.post(
            '/api/v1/auth/register/',
            {
                'name': 'Maria Silva',
                'email': 'maria@novaempresa.com',
                'password': 'StrongPassword123!',
                'organization_name': 'Nova Empresa Ltda',
                'lgpd_accepted': True,
            },
            format='json',
        )
        assert res.status_code == status.HTTP_201_CREATED
        user = User.all_objects.get(email='maria@novaempresa.com')
        assert user.role == User.Role.ADMIN
        assert user.organization is not None
        assert ConsentRecord.all_objects.filter(
            user=user,
            organization=user.organization,
            is_granted=True,
        ).exists()

    def test_multi_tenant_isolation_blocks_cross_org_access(self):
        self.client.force_authenticate(user=self.admin_a)

        list_res = self.client.get('/api/v1/customers/')
        assert list_res.status_code == status.HTTP_200_OK
        returned_ids = {item['id'] for item in list_res.data['results']}
        assert str(self.customer_a.id) in returned_ids
        assert str(self.customer_b.id) not in returned_ids

        detail_res = self.client.get(f'/api/v1/customers/{self.customer_b.id}/')
        assert detail_res.status_code == status.HTTP_404_NOT_FOUND

        delete_res = self.client.delete(f'/api/v1/customers/{self.customer_b.id}/')
        assert delete_res.status_code == status.HTTP_404_NOT_FOUND

    def test_rbac_manager_restrictions_and_technician_crud(self):
        self.client.force_authenticate(user=self.manager_a)

        # Manager cannot access audit logs or global ticket history
        assert self.client.get('/api/v1/audit/').status_code == status.HTTP_403_FORBIDDEN
        assert self.client.get('/api/v1/tickets/history/').status_code == status.HTTP_403_FORBIDDEN

        # Manager CAN create a technician
        create_tech = self.client.post(
            '/api/v1/users/',
            {
                'first_name': 'Novo',
                'last_name': 'Tecnico',
                'email': 'novotec@alpha.com',
                'password': 'StrongPassword123!',
                'role': 'technician',
            },
            format='json',
        )
        assert create_tech.status_code == status.HTTP_201_CREATED
        tech_id = create_tech.data['id']

        # Manager CAN update and delete the technician
        patch_tech = self.client.patch(
            f'/api/v1/users/{tech_id}/',
            {'first_name': 'Tecnico Editado'},
            format='json',
        )
        assert patch_tech.status_code == status.HTTP_200_OK

        del_tech = self.client.delete(f'/api/v1/users/{tech_id}/')
        assert del_tech.status_code == status.HTTP_204_NO_CONTENT

        # Manager CANNOT create, edit, or delete an admin
        create_admin = self.client.post(
            '/api/v1/users/',
            {
                'first_name': 'Fake',
                'email': 'fakeadmin@alpha.com',
                'password': 'StrongPassword123!',
                'role': 'admin',
            },
            format='json',
        )
        assert create_admin.status_code == status.HTTP_400_BAD_REQUEST

        edit_admin = self.client.patch(
            f'/api/v1/users/{self.admin_a.id}/',
            {'is_active': False},
            format='json',
        )
        assert edit_admin.status_code == status.HTTP_400_BAD_REQUEST

        del_admin = self.client.delete(f'/api/v1/users/{self.admin_a.id}/')
        assert del_admin.status_code == status.HTTP_400_BAD_REQUEST

    def test_admin_can_access_audit_and_history_and_middleware_masks_passwords(self):
        # Login creates an AuditLog with masked password
        login_res = self.client.post(
            '/api/v1/auth/login/',
            {'email': 'admin@alpha.com', 'password': 'StrongPassword123!'},
            format='json',
        )
        assert login_res.status_code == status.HTTP_200_OK
        refresh_token = login_res.data['refresh']

        # Refresh endpoint returns new access token
        refresh_res = self.client.post(
            '/api/v1/auth/refresh/',
            {'refresh': refresh_token},
            format='json',
        )
        assert refresh_res.status_code == status.HTTP_200_OK
        assert 'access' in refresh_res.data

        log = AuditLog.all_objects.filter(
            organization=self.org_a,
            action=AuditLog.Action.LOGIN,
        ).first()
        assert log is not None
        assert log.changes['payload']['password'] == '***'

        self.client.force_authenticate(user=self.admin_a)
        assert self.client.get('/api/v1/audit/').status_code == status.HTTP_200_OK
        assert self.client.get('/api/v1/tickets/history/').status_code == status.HTTP_200_OK

    def test_technician_can_create_ticket_and_lowercase_filters_work(self):
        self.client.force_authenticate(user=self.tech_a)

        # Technician cannot access audit logs or create users
        assert self.client.get('/api/v1/audit/').status_code == status.HTTP_403_FORBIDDEN
        assert self.client.post('/api/v1/users/', {'email': 'x@alpha.com'}, format='json').status_code == status.HTTP_403_FORBIDDEN

        # Technician CAN create a ticket using frontend aliases
        create_res = self.client.post(
            '/api/v1/tickets/',
            {
                'customer_id': str(self.customer_a.id),
                'assigned_to_id': str(self.tech_a.id),
                'title': 'Câmera sem sinal',
                'description': 'Câmera da garagem sem imagem desde ontem.',
                'priority': 'urgent',
                'category': 'maintenance',
                'scheduled_at': '2026-12-01T14:00:00Z',
            },
            format='json',
        )
        assert create_res.status_code == status.HTTP_201_CREATED
        ticket_id = create_res.data['id']
        assert create_res.data['customer']['name'] == 'Cliente Alpha'
        assert create_res.data['priority'] == 'urgent'
        assert create_res.data['status'] == 'open'
        assert create_res.data['scheduled_at'] is not None

        # Lowercase filters and assigned_to_id filter match the ticket
        filtered = self.client.get(
            f'/api/v1/tickets/?status=open&priority=urgent&assigned_to_id={self.tech_a.id}'
        )
        assert filtered.status_code == status.HTTP_200_OK
        assert len(filtered.data['data']) == 1
        assert filtered.data['data'][0]['id'] == ticket_id

        # Updating status to completed sets completed_at
        status_res = self.client.patch(
            f'/api/v1/tickets/{ticket_id}/status/',
            {'status': 'completed', 'notes': 'Fonte substituída.'},
            format='json',
        )
        assert status_res.status_code == status.HTTP_200_OK
        assert status_res.data['status'] == 'completed'
        assert status_res.data['completed_at'] is not None

    def test_protected_media_requires_authentication_and_blocks_traversal(self):
        # Unauthenticated request is rejected
        anon_res = self.client.get('/api/v1/media/users/avatars/test.png')
        assert anon_res.status_code == status.HTTP_401_UNAUTHORIZED

        # Authenticated path traversal attempt returns 404
        self.client.force_authenticate(user=self.admin_a)
        traversal_res = self.client.get('/api/v1/media/../../manage.py')
        assert traversal_res.status_code == status.HTTP_404_NOT_FOUND

    def test_requirements_txt_in_sync_with_prod_requirements(self):
        from pathlib import Path

        backend_dir = Path(__file__).resolve().parent.parent
        base_lines = {
            line.strip()
            for line in (backend_dir / 'requirements' / 'base.txt').read_text().splitlines()
            if line.strip() and not line.strip().startswith(('#', '-r'))
        }
        prod_lines = {
            line.strip()
            for line in (backend_dir / 'requirements' / 'prod.txt').read_text().splitlines()
            if line.strip() and not line.strip().startswith(('#', '-r'))
        }
        flat_lines = {
            line.strip()
            for line in (backend_dir / 'requirements.txt').read_text().splitlines()
            if line.strip() and not line.strip().startswith(('#', '-r'))
        }
        assert flat_lines == (base_lines | prod_lines)

    def test_patch_cannot_transfer_organization_between_tenants(self):
        self.client.force_authenticate(user=self.admin_a)
        res = self.client.patch(
            f'/api/v1/customers/{self.customer_a.id}/',
            {'name': 'Cliente Alpha Editado', 'organization': str(self.org_b.id)},
            format='json',
        )
        assert res.status_code == status.HTTP_200_OK
        self.customer_a.refresh_from_db()
        assert self.customer_a.organization_id == self.org_a.id

    def test_protected_media_blocks_cross_tenant_idor(self):
        # Assign an avatar path to admin_a in Org A
        User.all_objects.filter(id=self.admin_a.id).update(avatar='users/avatars/org_a_secret.png')

        # User from Org B must get 404 (IDOR blocked)
        self.client.force_authenticate(user=self.admin_b)
        res = self.client.get('/api/v1/media/users/avatars/org_a_secret.png')
        assert res.status_code == status.HTTP_404_NOT_FOUND

    def test_audit_masks_new_password_confirm_and_revokes_tokens_on_password_change(self):
        login_res = self.client.post(
            '/api/v1/auth/login/',
            {'email': 'tech@alpha.com', 'password': 'StrongPassword123!'},
            format='json',
        )
        assert login_res.status_code == status.HTTP_200_OK
        old_refresh = login_res.data['refresh']
        access = login_res.data['access']

        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {access}')
        change_res = self.client.post(
            '/api/v1/auth/change-password/',
            {
                'old_password': 'StrongPassword123!',
                'new_password': 'NewStrongPassword456!',
                'new_password_confirm': 'NewStrongPassword456!',
            },
            format='json',
        )
        assert change_res.status_code == status.HTTP_200_OK

        # Old refresh token must be blacklisted after password change
        self.client.credentials()
        refresh_res = self.client.post(
            '/api/v1/auth/refresh/',
            {'refresh': old_refresh},
            format='json',
        )
        assert refresh_res.status_code == status.HTTP_401_UNAUTHORIZED

        # AuditLog must mask new_password_confirm
        log = AuditLog.all_objects.filter(
            organization=self.org_a,
            changes__path='/api/v1/auth/change-password/',
        ).first()
        assert log is not None
        assert log.changes['payload']['new_password_confirm'] == '***'
        assert log.changes['payload']['new_password'] == '***'

    def test_technician_cannot_list_other_users_or_modify_unassigned_ticket(self):
        other_tech = User.objects.create_user(
            email='other.tech@alpha.com',
            password='StrongPassword123!',
            first_name='Outro',
            last_name='Tecnico',
            role=User.Role.TECHNICIAN,
            organization=self.org_a,
        )
        other_ticket = Ticket.objects.create(
            organization=self.org_a,
            customer=self.customer_a,
            assigned_technician=other_tech,
            created_by=self.admin_a,
            title='Chamado de outro técnico',
            description='Descrição do chamado.',
        )

        self.client.force_authenticate(user=self.tech_a)
        users_res = self.client.get('/api/v1/users/')
        assert users_res.status_code == status.HTTP_200_OK
        returned_user_ids = {u['id'] for u in users_res.data['results']}
        assert returned_user_ids == {str(self.tech_a.id)}

        # Technician cannot alter status of another technician's ticket
        status_res = self.client.patch(
            f'/api/v1/tickets/{other_ticket.id}/status/',
            {'status': 'completed'},
            format='json',
        )
        assert status_res.status_code == status.HTTP_403_FORBIDDEN

    def test_lgpd_consent_immutability_dsr_execution_and_titular_channel(self):
        from apps.privacy.models import DataSubjectRequest, PrivacyIncident

        # Self-service channel works for technicians
        self.client.force_authenticate(user=self.tech_a)
        my_data = self.client.get('/api/v1/privacy/my-data/')
        assert my_data.status_code == status.HTTP_200_OK
        assert my_data.data['subject_email'] == self.tech_a.email

        my_req = self.client.post(
            '/api/v1/privacy/my-requests/',
            {'request_type': 'ACCESS', 'description': 'Quero ver meus dados.'},
            format='json',
        )
        assert my_req.status_code == status.HTTP_201_CREATED
        req_id = my_req.data['id']

        # Admin creates immutable consent and cannot PATCH it directly
        self.client.force_authenticate(user=self.admin_a)
        consent_res = self.client.post(
            '/api/v1/privacy/consents/',
            {
                'subject_email': self.customer_a.email or 'cliente@alpha.com',
                'purpose': 'Comunicações operacionais',
                'policy_version': '1.0',
            },
            format='json',
        )
        assert consent_res.status_code == status.HTTP_201_CREATED
        consent_id = consent_res.data['id']
        assert self.client.patch(
            f'/api/v1/privacy/consents/{consent_id}/',
            {'is_granted': False},
            format='json',
        ).status_code == status.HTTP_405_METHOD_NOT_ALLOWED

        # Revocation via dedicated endpoint works
        revoke_res = self.client.post(f'/api/v1/privacy/consents/{consent_id}/revoke/')
        assert revoke_res.status_code == status.HTTP_200_OK
        assert revoke_res.data['is_granted'] is False
        assert revoke_res.data['revoked_at'] is not None

        # Execute ACCESS DSR
        exec_access = self.client.post(f'/api/v1/privacy/requests/{req_id}/execute/')
        assert exec_access.status_code == status.HTTP_200_OK
        assert exec_access.data['request']['status'] == 'COMPLETED'
        assert exec_access.data['execution_result']['subject_email'] == self.tech_a.email

        # Execute DELETION DSR -> effectively anonymizes customer
        self.customer_a.email = 'titular.delete@alpha.com'
        self.customer_a.save(update_fields=['email'])
        del_dsr = DataSubjectRequest.objects.create(
            organization=self.org_a,
            requester_name='Titular Delete',
            requester_email='titular.delete@alpha.com',
            request_type=DataSubjectRequest.RequestType.DELETION,
        )
        exec_del = self.client.post(f'/api/v1/privacy/requests/{del_dsr.id}/execute/')
        assert exec_del.status_code == status.HTTP_200_OK
        assert exec_del.data['execution_result']['anonymized_customers'] == 1
        self.customer_a.refresh_from_db()
        assert self.customer_a.cnpj == ''
        assert self.customer_a.email.endswith('@anonymized.local')

        # Incident calculates 3-business-day ANPD deadline
        inc_res = self.client.post(
            '/api/v1/privacy/incidents/',
            {
                'title': 'Teste Incidente',
                'description': 'Acesso suspeito detectado',
                'severity': PrivacyIncident.Severity.HIGH,
                'affected_data_categories': ['email'],
                'estimated_affected_subjects': 1,
            },
            format='json',
        )
        assert inc_res.status_code == status.HTTP_201_CREATED
        assert inc_res.data['anpd_notification_deadline'] is not None

    def test_service_order_photo_strips_exif_and_protects_media(self):
        import io
        from PIL import Image
        from django.core.files.uploadedfile import SimpleUploadedFile

        # Create a JPEG containing fake EXIF metadata (Camera Make / GPS Info tag)
        img = Image.new('RGB', (40, 40), color=(220, 38, 38))
        exif = img.getexif()
        exif[271] = 'FakePhoneMaker'  # Make
        exif[272] = 'SecretCameraModel'  # Model
        buf = io.BytesIO()
        img.save(buf, format='JPEG', exif=exif)
        raw_bytes = buf.getvalue()

        # Verify source bytes actually contain EXIF before upload
        with Image.open(io.BytesIO(raw_bytes)) as before_img:
            assert len(before_img.getexif()) >= 2

        ticket = Ticket.objects.create(
            organization=self.org_a,
            customer=self.customer_a,
            title='Manutenção de Câmera',
            description='Troca de fonte 12V',
            assigned_technician=self.tech_a,
            created_by=self.admin_a,
        )

        # Technician creates ServiceOrder without passing technician explicitly
        self.client.force_authenticate(user=self.tech_a)
        so_res = self.client.post(
            '/api/v1/service-orders/',
            {'ticket': str(ticket.id)},
            format='json',
        )
        assert so_res.status_code == status.HTTP_201_CREATED
        so_id = so_res.data['id']

        # Upload photo with EXIF
        upload_file = SimpleUploadedFile('evidence.jpg', raw_bytes, content_type='image/jpeg')
        photo_res = self.client.post(
            f'/api/v1/service-orders/{so_id}/upload-photo/',
            {'image': upload_file, 'caption': 'Painel finalizado'},
            format='multipart',
        )
        assert photo_res.status_code == status.HTTP_201_CREATED
        photo_id = photo_res.data['id']
        assert '/api/v1/media/' in photo_res.data['image']
        assert '/api/v1/media/' in photo_res.data['image_url']

        # Download via ProtectedMediaView and verify EXIF was stripped
        media_path = photo_res.data['image_url'].split('/api/v1/media/', 1)[1]
        dl_res = self.client.get(f'/api/v1/media/{media_path}')
        assert dl_res.status_code == status.HTTP_200_OK
        content = b''.join(dl_res.streaming_content) if hasattr(dl_res, 'streaming_content') else dl_res.content
        with Image.open(io.BytesIO(content)) as after_img:
            assert len(after_img.getexif()) == 0

        # Other organization cannot access the photo
        self.client.force_authenticate(user=self.admin_b)
        assert self.client.get(f'/api/v1/media/{media_path}').status_code == status.HTTP_404_NOT_FOUND

        # Invalid file upload is rejected with 400
        self.client.force_authenticate(user=self.tech_a)
        bad_file = SimpleUploadedFile('malware.txt', b'not an image', content_type='text/plain')
        bad_res = self.client.post(
            f'/api/v1/service-orders/{so_id}/upload-photo/',
            {'image': bad_file},
            format='multipart',
        )
        assert bad_res.status_code == status.HTTP_400_BAD_REQUEST

        # Technician can delete their own uploaded photo
        del_res = self.client.delete(f'/api/v1/service-orders/{so_id}/photos/{photo_id}/')
        assert del_res.status_code == status.HTTP_204_NO_CONTENT

    def test_team_member_and_vehicle_management(self):
        from apps.teams.models import Team
        from apps.vehicles.models import Vehicle

        self.client.force_authenticate(user=self.admin_a)
        team = Team.objects.create(
            organization=self.org_a,
            name='Equipe Zona Sul',
            region='Zona Sul',
        )
        vehicle = Vehicle.objects.create(
            organization=self.org_a,
            plate='ABC1D23',
            brand='Fiat',
            model='Fiorino',
            year=2024,
        )

        # Add technician as leader
        add_res = self.client.post(
            f'/api/v1/teams/{team.id}/add-member/',
            {'user': str(self.tech_a.id), 'is_leader': True},
            format='json',
        )
        assert add_res.status_code == status.HTTP_201_CREATED
        assert add_res.data['is_leader'] is True

        # Assign vehicle to team
        veh_res = self.client.patch(
            f'/api/v1/vehicles/{vehicle.id}/',
            {'team': str(team.id)},
            format='json',
        )
        assert veh_res.status_code == status.HTTP_200_OK

        # Retrieve team -> shows member and vehicle
        team_res = self.client.get(f'/api/v1/teams/{team.id}/')
        assert team_res.status_code == status.HTTP_200_OK
        assert team_res.data['members_count'] == 1
        assert len(team_res.data['vehicles']) == 1
        assert team_res.data['vehicles'][0]['plate'] == 'ABC1D23'

        # Remove member
        rem_res = self.client.post(
            f'/api/v1/teams/{team.id}/remove-member/',
            {'user': str(self.tech_a.id)},
            format='json',
        )
        assert rem_res.status_code == status.HTTP_204_NO_CONTENT
        team_after = self.client.get(f'/api/v1/teams/{team.id}/')
        assert team_after.data['members_count'] == 0

    def test_integrations_configure_encrypt_test_and_disconnect(self):
        # Technician cannot access integrations
        self.client.force_authenticate(user=self.tech_a)
        assert self.client.get('/api/v1/integrations/').status_code == status.HTTP_403_FORBIDDEN

        # Admin lists integrations -> auto-provisions GOOGLE_CALENDAR and WHATSAPP_CLOUD
        self.client.force_authenticate(user=self.admin_a)
        list_res = self.client.get('/api/v1/integrations/')
        assert list_res.status_code == status.HTTP_200_OK
        items = list_res.data['results']
        providers = {item['provider']: item for item in items}
        assert 'GOOGLE_CALENDAR' in providers
        assert 'WHATSAPP_CLOUD' in providers

        gc_id = providers['GOOGLE_CALENDAR']['id']
        cfg_res = self.client.post(
            f'/api/v1/integrations/{gc_id}/configure/',
            {
                'config': {'calendar_id': 'primary', 'sync_mode': 'central_only'},
                'credentials': {'client_id': 'test-client-id.apps.googleusercontent.com'},
                'is_enabled': True,
            },
            format='json',
        )
        assert cfg_res.status_code == status.HTTP_200_OK
        assert cfg_res.data['has_credentials'] is True
        assert 'credentials_encrypted' not in cfg_res.data
        assert 'test-client-id' not in str(cfg_res.data)

        oauth_res = self.client.get(f'/api/v1/integrations/{gc_id}/google-oauth-url/')
        assert oauth_res.status_code == status.HTTP_200_OK
        assert 'accounts.google.com/o/oauth2/v2/auth' in oauth_res.data['authorize_url']

        test_res = self.client.post(f'/api/v1/integrations/{gc_id}/test/')
        assert test_res.status_code == status.HTTP_200_OK
        assert test_res.data['ok'] is True
        assert test_res.data['integration']['status'] == 'CONNECTED'

        # Tenant isolation: org B cannot access org A integration
        self.client.force_authenticate(user=self.admin_b)
        assert self.client.get(f'/api/v1/integrations/{gc_id}/').status_code == status.HTTP_404_NOT_FOUND

        # Disconnect clears credentials
        self.client.force_authenticate(user=self.admin_a)
        disc_res = self.client.post(f'/api/v1/integrations/{gc_id}/disconnect/')
        assert disc_res.status_code == status.HTTP_200_OK
        assert disc_res.data['status'] == 'DISCONNECTED'
        assert disc_res.data['has_credentials'] is False

    def test_whatsapp_integration_respects_lgpd_opt_out(self):
        from apps.integrations.models import Integration, NotificationPreference, WhatsAppMessage
        from apps.integrations.services import WhatsAppCloudService

        self.client.force_authenticate(user=self.admin_a)
        list_res = self.client.get('/api/v1/integrations/')
        wa = next(i for i in list_res.data['results'] if i['provider'] == 'WHATSAPP_CLOUD')

        # Dry-run test send works
        send_res = self.client.post(
            f'/api/v1/integrations/{wa["id"]}/send-test-whatsapp/',
            {'recipient_phone': '11999998888', 'template_name': 'fwg_ticket_update', 'dry_run': True},
            format='json',
        )
        assert send_res.status_code == status.HTTP_200_OK
        assert send_res.data['status'] == WhatsAppMessage.Status.SENT
        assert send_res.data['recipient_phone'] == '5511999998888'

        # Opt-out blocks WhatsApp delivery
        NotificationPreference.objects.create(
            organization=self.org_a,
            customer=self.customer_a,
            whatsapp_enabled=False,
        )
        integration_obj = Integration.objects.get(id=wa['id'])
        blocked = WhatsAppCloudService.send_template_message(
            integration=integration_obj,
            recipient_phone='11999998888',
            template_name='fwg_ticket_update',
            customer=self.customer_a,
            dry_run=True,
        )
        assert blocked.status == WhatsAppMessage.Status.FAILED
        assert 'opt-out' in blocked.error_message.lower()
