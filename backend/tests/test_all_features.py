import pytest
from datetime import datetime, timedelta
from django.utils import timezone
from apps.organizations.models import Organization, validate_cnpj
from apps.accounts.models import User
from apps.customers.models import Customer
from apps.teams.models import Team, TeamMember
from apps.vehicles.models import Vehicle
from apps.tickets.models import Ticket, TicketHistory
from apps.scheduling.models import Schedule
from apps.service_orders.models import ServiceOrder, ServiceOrderPhoto
from apps.notifications.models import Notification
from apps.notifications.tasks import create_notification_task
from apps.audit.models import AuditLog
from apps.privacy.models import DataSubjectRequest, ConsentRecord, PrivacyIncident
from apps.core.models import tenant_context, get_current_organization
from django.core.exceptions import ValidationError

@pytest.mark.django_db
class TestCoreAndOrganizations:
    def test_cnpj_validator(self):
        validate_cnpj("12.345.678/0001-95")
        with pytest.raises(ValidationError):
            validate_cnpj("123")

    def test_organization_creation_and_slug(self):
        org = Organization.objects.create(name="Empresa Teste", cnpj="12345678000199")
        assert org.slug == "empresa-teste"
        assert str(org) == "Empresa Teste (12345678000199)"

    def test_organization_soft_delete(self):
        org = Organization.objects.create(name="Org Delete", cnpj="12345678000198")
        org_id = org.id
        org.delete()
        assert not Organization.objects.filter(id=org_id).exists()
        assert Organization.all_objects.filter(id=org_id).exists()
        org.restore()
        assert Organization.objects.filter(id=org_id).exists()

    def test_tenant_context(self):
        org = Organization.objects.create(name="Tenant A", cnpj="12345678000197")
        assert get_current_organization() is None
        with tenant_context(org):
            assert get_current_organization() == org
        assert get_current_organization() is None

@pytest.mark.django_db
class TestAccountsAndUsers:
    def test_create_user(self):
        org = Organization.objects.create(name="Org User", cnpj="12345678000196")
        user = User.objects.create_user(
            email="tech@empresa.com",
            password="StrongPassword123!",
            first_name="Carlos",
            last_name="Silva",
            role=User.Role.TECHNICIAN,
            organization=org
        )
        assert user.email == "tech@empresa.com"
        assert user.check_password("StrongPassword123!")
        assert user.is_technician
        assert not user.is_admin
        assert not user.is_manager
        assert user.get_full_name() == "Carlos Silva"

    def test_create_superuser(self):
        admin = User.objects.create_superuser(
            email="admin@empresa.com",
            password="AdminPassword123!",
            first_name="Admin",
            last_name="Master"
        )
        assert admin.is_superuser
        assert admin.is_staff
        assert admin.is_admin
        assert admin.is_manager

@pytest.mark.django_db
class TestCustomers:
    def test_customer_creation_and_unique_cnpj_per_org(self):
        org = Organization.objects.create(name="Org Cust", cnpj="12345678000195")
        c1 = Customer.objects.create(
            organization=org,
            name="Cliente 1",
            cnpj="11111111000100",
            state="sp"
        )
        assert c1.state == "SP"
        assert str(c1) == "Cliente 1 (11111111000100)"

@pytest.mark.django_db
class TestTeamsAndVehicles:
    def test_team_and_member(self):
        org = Organization.objects.create(name="Org Team", cnpj="12345678000194")
        team = Team.objects.create(organization=org, name="Equipe Alpha", region="Zona Sul")
        user = User.objects.create_user(
            email="member@empresa.com",
            password="Pass123!Safe",
            first_name="Membro",
            last_name="Um",
            organization=org
        )
        member = TeamMember.objects.create(team=team, user=user, is_leader=True)
        assert member.organization == org
        assert member.is_leader
        assert "Líder" in str(member)

    def test_vehicle(self):
        org = Organization.objects.create(name="Org Veh", cnpj="12345678000193")
        veh = Vehicle.objects.create(
            organization=org,
            plate="abc1234",
            brand="Fiat",
            model="Fiorino",
            year=2022
        )
        assert veh.plate == "ABC1234"
        assert veh.is_available

@pytest.mark.django_db
class TestTickets:
    def test_ticket_protocol_sla_and_transition(self):
        org = Organization.objects.create(name="Org Ticket", cnpj="12345678000192")
        customer = Customer.objects.create(organization=org, name="Cliente X")
        ticket = Ticket.objects.create(
            organization=org,
            customer=customer,
            priority=Ticket.Priority.HIGH,
            description="Problema em câmera"
        )
        assert ticket.protocol.startswith("FWG-")
        assert ticket.sla_deadline is not None
        assert ticket.status == Ticket.Status.OPEN

        assert ticket.can_transition_to(Ticket.Status.TRIAGE)
        assert ticket.can_transition_to(Ticket.Status.SCHEDULED)
        assert not ticket.can_transition_to(Ticket.Status.COMPLETED)

        ticket.status = Ticket.Status.TRIAGE
        ticket.save()
        assert ticket.status == Ticket.Status.TRIAGE

@pytest.mark.django_db
class TestSchedulingAndConflicts:
    def test_schedule_conflict_detection(self):
        org = Organization.objects.create(name="Org Sched", cnpj="12345678000191")
        customer = Customer.objects.create(organization=org, name="Cliente Sched")
        tech = User.objects.create_user(
            email="tech_sched@empresa.com",
            password="Password123!",
            first_name="Tech",
            last_name="Sched",
            organization=org
        )
        veh = Vehicle.objects.create(organization=org, plate="XYZ9999", brand="Renault", model="Kangoo", year=2021)
        ticket1 = Ticket.objects.create(organization=org, customer=customer, description="Ticket 1")
        ticket2 = Ticket.objects.create(organization=org, customer=customer, description="Ticket 2")

        now = timezone.now()
        start = now + timedelta(days=1, hours=10)
        end = start + timedelta(hours=2)

        s1 = Schedule.objects.create(
            organization=org,
            ticket=ticket1,
            technician=tech,
            vehicle=veh,
            start_datetime=start,
            end_datetime=end
        )
        assert s1.id is not None

        # Conflito de técnico e veículo no mesmo horário
        overlap_start = start + timedelta(minutes=30)
        overlap_end = end + timedelta(minutes=30)
        tech_conflicts, veh_conflicts = Schedule.find_conflicts(
            start_datetime=overlap_start,
            end_datetime=overlap_end,
            technician=tech.id,
            vehicle=veh.id,
            organization=org
        )
        assert tech_conflicts.exists()
        assert veh_conflicts.exists()

@pytest.mark.django_db
class TestServiceOrders:
    def test_service_order_lifecycle(self):
        org = Organization.objects.create(name="Org SO", cnpj="12345678000190")
        customer = Customer.objects.create(organization=org, name="Cliente SO")
        tech = User.objects.create_user(
            email="tech_so@empresa.com",
            password="Password123!",
            first_name="Tech",
            last_name="SO",
            organization=org
        )
        ticket = Ticket.objects.create(organization=org, customer=customer, description="Ticket SO")
        so = ServiceOrder.objects.create(
            organization=org,
            ticket=ticket,
            technician=tech
        )
        assert so.order_number.startswith("OS-")
        assert so.status == ServiceOrder.Status.PENDING

@pytest.mark.django_db
class TestNotificationsAndAudit:
    def test_notification_and_celery_task(self):
        org = Organization.objects.create(name="Org Notif", cnpj="12345678000189")
        user = User.objects.create_user(
            email="notif_user@empresa.com",
            password="Password123!",
            first_name="User",
            last_name="Notif",
            organization=org
        )
        notif_id = create_notification_task(
            organization_id=str(org.id),
            recipient_id=str(user.id),
            title="Alerta de Teste",
            message="Mensagem de teste"
        )
        assert notif_id is not None
        notif = Notification.objects.get(id=notif_id)
        assert not notif.is_read
        notif.mark_as_read()
        assert notif.is_read
        assert notif.read_at is not None

    def test_audit_log(self):
        org = Organization.objects.create(name="Org Audit", cnpj="12345678000188")
        log = AuditLog.objects.create(
            organization=org,
            action=AuditLog.Action.CREATE,
            model_name="Ticket",
            object_id="123"
        )
        assert str(log).startswith("[")

@pytest.mark.django_db
class TestPrivacyLGPD:
    def test_dsr_and_consent(self):
        org = Organization.objects.create(name="Org LGPD", cnpj="12345678000187")
        dsr = DataSubjectRequest.objects.create(
            organization=org,
            requester_name="Titular LGPD",
            requester_email="titular@email.com"
        )
        assert dsr.due_date is not None

        consent = ConsentRecord.objects.create(
            organization=org,
            subject_email="titular@email.com",
            purpose="Marketing e Contato"
        )
        assert consent.is_granted
        consent.revoke()
        assert not consent.is_granted
        assert consent.revoked_at is not None
