"""Security regression tests for LGPD data-subject request workflow."""
import pytest
from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APIClient

from apps.organizations.models import Organization
from apps.privacy.models import DataSubjectRequest

User = get_user_model()


@pytest.mark.django_db
class TestDataSubjectRequestWorkflow:
    def setup_method(self):
        self.organization = Organization.objects.create(
            name='LGPD Test Organization',
            cnpj='12345678000199',
        )
        self.admin = User.objects.create_user(
            email='lgpd.admin@example.com',
            password='StrongPassword123!',
            first_name='LGPD',
            last_name='Admin',
            role=User.Role.ADMIN,
            organization=self.organization,
        )
        self.client = APIClient()
        self.client.force_authenticate(user=self.admin)

    def make_request(self, request_type, email='titular@example.com'):
        return DataSubjectRequest.objects.create(
            organization=self.organization,
            requester_name='Titular de Teste',
            requester_email=email,
            request_type=request_type,
        )

    def detail_url(self, request_id):
        return f'/api/v1/privacy/requests/{request_id}/'

    def test_generic_patch_cannot_mark_request_completed(self):
        dsr = self.make_request(DataSubjectRequest.RequestType.ACCESS)

        response = self.client.patch(
            self.detail_url(dsr.id),
            {'status': DataSubjectRequest.Status.COMPLETED},
            format='json',
        )

        assert response.status_code == status.HTTP_400_BAD_REQUEST
        dsr.refresh_from_db()
        assert dsr.status == DataSubjectRequest.Status.PENDING
        assert dsr.completed_at is None
        assert dsr.handled_by is None

    def test_generic_patch_cannot_forge_completion_metadata(self):
        dsr = self.make_request(DataSubjectRequest.RequestType.ACCESS)

        response = self.client.patch(
            self.detail_url(dsr.id),
            {
                'completed_at': '2026-11-30T12:00:00Z',
                'handled_by': str(self.admin.id),
                'response_notes': 'Atendimento concluído.',
            },
            format='json',
        )

        assert response.status_code == status.HTTP_400_BAD_REQUEST
        dsr.refresh_from_db()
        assert dsr.status == DataSubjectRequest.Status.PENDING
        assert dsr.completed_at is None
        assert dsr.handled_by is None
        assert dsr.response_notes == ''

    def test_correction_execute_does_not_mark_request_completed(self):
        dsr = self.make_request(DataSubjectRequest.RequestType.CORRECTION)

        response = self.client.post(
            f'{self.detail_url(dsr.id)}execute/',
            {},
            format='json',
        )

        assert response.status_code == status.HTTP_409_CONFLICT
        dsr.refresh_from_db()
        assert dsr.status == DataSubjectRequest.Status.PENDING
        assert dsr.completed_at is None
        assert dsr.handled_by is None

    def test_correction_requires_evidence_before_completion(self):
        dsr = self.make_request(DataSubjectRequest.RequestType.CORRECTION)
        url = f'{self.detail_url(dsr.id)}confirm-correction/'

        invalid_response = self.client.post(url, {'evidence': 'ok'}, format='json')
        assert invalid_response.status_code == status.HTTP_400_BAD_REQUEST
        dsr.refresh_from_db()
        assert dsr.status == DataSubjectRequest.Status.PENDING

        valid_response = self.client.post(
            url,
            {'evidence': 'Cadastro atualizado; registro interno CLIENT-2048.'},
            format='json',
        )
        assert valid_response.status_code == status.HTTP_200_OK
        dsr.refresh_from_db()
        assert dsr.status == DataSubjectRequest.Status.COMPLETED
        assert dsr.completed_at is not None
        assert dsr.handled_by == self.admin
        assert 'CLIENT-2048' in dsr.response_notes

    def test_execute_access_completes_only_after_export_succeeds(self, monkeypatch):
        dsr = self.make_request(DataSubjectRequest.RequestType.ACCESS)

        def failed_export(*args, **kwargs):
            raise RuntimeError('Falha simulada na exportação')

        monkeypatch.setattr('apps.privacy.views.export_subject_data', failed_export)
        with pytest.raises(RuntimeError, match='Falha simulada'):
            self.client.post(f'{self.detail_url(dsr.id)}execute/')

        dsr.refresh_from_db()
        assert dsr.status == DataSubjectRequest.Status.PENDING
        assert dsr.completed_at is None
        assert dsr.handled_by is None

    def test_execute_access_records_handler_and_completion(self, monkeypatch):
        dsr = self.make_request(DataSubjectRequest.RequestType.ACCESS)

        monkeypatch.setattr(
            'apps.privacy.views.export_subject_data',
            lambda organization, email: {
                'generated_at': '2026-11-30T12:00:00+00:00',
                'subject_email': email,
                'records': {},
            },
        )

        response = self.client.post(f'{self.detail_url(dsr.id)}execute/')

        assert response.status_code == status.HTTP_200_OK
        dsr.refresh_from_db()
        assert dsr.status == DataSubjectRequest.Status.COMPLETED
        assert dsr.completed_at is not None
        assert dsr.handled_by == self.admin
        assert 'Exportação estruturada' in dsr.response_notes
        assert response.data['execution_result']['subject_email'] == dsr.requester_email

    def test_completed_request_cannot_be_executed_twice(self, monkeypatch):
        dsr = self.make_request(DataSubjectRequest.RequestType.ACCESS)
        dsr.status = DataSubjectRequest.Status.COMPLETED
        dsr.save(update_fields=['status'])

        response = self.client.post(f'{self.detail_url(dsr.id)}execute/')

        assert response.status_code == status.HTTP_409_CONFLICT
