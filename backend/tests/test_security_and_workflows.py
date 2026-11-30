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
        res = self.client.post(
            '/api/v1/auth/register/',
            {
                'name': 'Atacante Teste',
                'email': 'attacker@evil.com',
                'password': 'StrongPassword123!',
                'role': 'admin',
                'organization': str(self.org_b.id),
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
