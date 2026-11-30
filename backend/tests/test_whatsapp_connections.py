import pytest
from django.db import IntegrityError, transaction

from apps.accounts.models import User
from apps.integrations.models import WhatsAppConnection
from apps.integrations.serializers import WhatsAppConnectionSerializer
from apps.organizations.models import Organization


@pytest.mark.django_db
def test_technicians_can_have_independent_whatsapp_connections():
    organization = Organization.objects.create(
        name="Empresa WhatsApp",
        cnpj="12345678000180",
    )
    technician_a = User.objects.create_user(
        email="tecnico.a@empresa.com",
        password="StrongPassword123!",
        first_name="Tecnico",
        last_name="A",
        role=User.Role.TECHNICIAN,
        organization=organization,
    )
    technician_b = User.objects.create_user(
        email="tecnico.b@empresa.com",
        password="StrongPassword123!",
        first_name="Tecnico",
        last_name="B",
        role=User.Role.TECHNICIAN,
        organization=organization,
    )

    connection_a = WhatsAppConnection.objects.create(
        organization=organization,
        user=technician_a,
        waba_id="waba-a",
        phone_number_id="phone-a",
        display_phone_number="+55 11 90000-0001",
        access_token_encrypted="encrypted-token-a",
        status=WhatsAppConnection.Status.CONNECTED,
    )
    connection_b = WhatsAppConnection.objects.create(
        organization=organization,
        user=technician_b,
        waba_id="waba-b",
        phone_number_id="phone-b",
        display_phone_number="+55 11 90000-0002",
        access_token_encrypted="encrypted-token-b",
        status=WhatsAppConnection.Status.CONNECTED,
    )

    assert connection_a.user_id != connection_b.user_id
    assert connection_a.organization_id == connection_b.organization_id
    assert connection_a.phone_number_id != connection_b.phone_number_id


@pytest.mark.django_db
def test_whatsapp_phone_number_id_is_unique_across_active_connections():
    organization = Organization.objects.create(
        name="Empresa WhatsApp Unique",
        cnpj="12345678000181",
    )
    technician_a = User.objects.create_user(
        email="unique.a@empresa.com",
        password="StrongPassword123!",
        first_name="Tecnico",
        last_name="A",
        organization=organization,
    )
    technician_b = User.objects.create_user(
        email="unique.b@empresa.com",
        password="StrongPassword123!",
        first_name="Tecnico",
        last_name="B",
        organization=organization,
    )
    WhatsAppConnection.objects.create(
        organization=organization,
        user=technician_a,
        phone_number_id="same-meta-phone-id",
    )

    with pytest.raises(IntegrityError), transaction.atomic():
        WhatsAppConnection.objects.create(
            organization=organization,
            user=technician_b,
            phone_number_id="same-meta-phone-id",
        )


@pytest.mark.django_db
def test_whatsapp_connection_serializer_never_exposes_access_token():
    organization = Organization.objects.create(
        name="Empresa WhatsApp Serializer",
        cnpj="12345678000182",
    )
    technician = User.objects.create_user(
        email="serializer@empresa.com",
        password="StrongPassword123!",
        first_name="Tecnico",
        last_name="Serializer",
        organization=organization,
    )
    connection = WhatsAppConnection.objects.create(
        organization=organization,
        user=technician,
        phone_number_id="serializer-phone-id",
        access_token_encrypted="must-never-be-returned",
    )

    data = WhatsAppConnectionSerializer(connection).data

    assert "access_token_encrypted" not in data
    assert "access_token" not in data
    assert data["phone_number_id"] == "serializer-phone-id"
