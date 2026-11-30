import pytest
from rest_framework.test import APIClient
from rest_framework import status
from apps.organizations.models import Organization
from apps.accounts.models import User
from apps.customers.models import Customer
from apps.tickets.models import Ticket

@pytest.mark.django_db
class TestApiEndpoints:
    def setup_method(self):
        self.client = APIClient()
        self.org = Organization.objects.create(name="Empresa API", cnpj="99999999000199")
        self.admin = User.objects.create_user(
            email="admin@api.com",
            password="Password123!",
            first_name="Admin",
            last_name="User",
            role=User.Role.ADMIN,
            organization=self.org
        )

    def test_health_check(self):
        response = self.client.get('/api/v1/health/')
        assert response.status_code == status.HTTP_200_OK
        assert response.data['status'] == 'ok'

    def test_auth_login_and_me(self):
        login_res = self.client.post('/api/v1/auth/login/', {
            'email': 'admin@api.com',
            'password': 'Password123!'
        })
        assert login_res.status_code == status.HTTP_200_OK
        access_token = login_res.data['access']
        assert access_token is not None

        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {access_token}')
        me_res = self.client.get('/api/v1/auth/me/')
        assert me_res.status_code == status.HTTP_200_OK
        assert me_res.data['email'] == 'admin@api.com'

    def test_customer_crud_api(self):
        self.client.force_authenticate(user=self.admin)
        res = self.client.post('/api/v1/customers/', {
            'name': 'Novo Cliente Via API',
            'cnpj': '33333333000133',
            'city': 'São Paulo',
            'state': 'SP'
        })
        assert res.status_code == status.HTTP_201_CREATED
        cust_id = res.data['id']

        list_res = self.client.get('/api/v1/customers/')
        assert list_res.status_code == status.HTTP_200_OK
        assert len(list_res.data['results']) >= 1

    def test_vehicle_create_without_organization(self):
        self.client.force_authenticate(user=self.admin)
        res = self.client.post('/api/v1/vehicles/', {
            'plate': 'BRA2E19',
            'brand': 'Fiat',
            'model': 'Strada',
            'year': 2023,
            'status': 'AVAILABLE'
        })
        assert res.status_code == status.HTTP_201_CREATED
        assert res.data['plate'] == 'BRA2E19'
        assert res.data['is_available'] is True

    def test_ticket_workflow_api(self):
        self.client.force_authenticate(user=self.admin)
        cust = Customer.objects.create(organization=self.org, name="Cliente Chamado")
        ticket_res = self.client.post('/api/v1/tickets/', {
            'customer': str(cust.id),
            'title': 'Câmera Offline',
            'description': 'Sem sinal no canal 4',
            'priority': Ticket.Priority.MEDIUM
        })
        assert ticket_res.status_code == status.HTTP_201_CREATED
        ticket_id = ticket_res.data['id']
        protocol = ticket_res.data['protocol']
        assert protocol.startswith('FWG-')

        # Transição válida para TRIAGE
        trans_res = self.client.post(f'/api/v1/tickets/{ticket_id}/transition/', {
            'status': Ticket.Status.TRIAGE,
            'notes': 'Movido para triagem'
        })
        assert trans_res.status_code == status.HTTP_200_OK
        assert trans_res.data['status'] == 'assigned'
        assert Ticket.objects.get(id=ticket_id).status == Ticket.Status.TRIAGE

        # Histórico gerado
        hist_res = self.client.get(f'/api/v1/tickets/{ticket_id}/history/')
        assert hist_res.status_code == status.HTTP_200_OK
        assert len(hist_res.data['results']) >= 2
