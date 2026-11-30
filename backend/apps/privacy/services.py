"""
LGPD compliance execution services: data export (Access/Portability/Information),
effective anonymization (Deletion), consent revocation, and ANPD incident deadlines.
"""
import hashlib
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.db import transaction
from django.utils import timezone

from apps.audit.models import AuditLog
from apps.customers.models import Customer
from apps.scheduling.models import Schedule
from apps.tickets.models import Ticket

from .models import ConsentRecord

User = get_user_model()

LEGAL_BASES_SUMMARY = [
    {
        'category': 'Cadastro de Usuários e Autenticação',
        'purpose': 'Acesso seguro ao sistema e controle de permissões (RBAC)',
        'legal_basis': 'LGPD Art. 7º, V — Execução de contrato ou procedimentos preliminares',
        'retention': 'Durante vigência da conta + até 5 anos para defesa de direitos (Art. 16)',
    },
    {
        'category': 'Clientes, Chamados e Ordens de Serviço',
        'purpose': 'Prestação de serviços de manutenção técnica (CFTV, alarmes, redes)',
        'legal_basis': 'LGPD Art. 7º, V — Execução de contrato e Art. 7º, II — Obrigação legal',
        'retention': '5 anos após encerramento da relação comercial (Código Civil / obrigações fiscais)',
    },
    {
        'category': 'Logs de Auditoria e Segurança',
        'purpose': 'Rastreabilidade operacional, prevenção a fraudes e segurança da informação',
        'legal_basis': 'LGPD Art. 7º, IX — Legítimo interesse e Art. 7º, II — Obrigação legal (Marco Civil)',
        'retention': 'Mínimo de 6 meses (registros de acesso) até 5 anos para auditoria',
    },
    {
        'category': 'Registros de Consentimento e Incidentes LGPD',
        'purpose': 'Comprovação de ciência/consentimento e histórico regulatório (ANPD)',
        'legal_basis': 'LGPD Art. 7º, II — Cumprimento de obrigação legal ou regulatória (Res. CD/ANPD nº 15/2024)',
        'retention': 'Mínimo de 5 anos (Resolução CD/ANPD nº 15/2024)',
    },
]


def calculate_anpd_deadline(detected_at):
    """Calculate the 3-business-day ANPD notification deadline (Resolução CD/ANPD nº 15/2024)."""
    if not detected_at:
        return None
    current = detected_at
    business_days_added = 0
    while business_days_added < 3:
        current += timedelta(days=1)
        if current.weekday() < 5:  # Mon-Fri
            business_days_added += 1
    return current


def export_subject_data(organization, email: str) -> dict:
    """Export all personal data held for a data subject within the organization (LGPD Art. 18 & 19)."""
    normalized_email = (email or '').strip().lower()

    users = list(
        User.all_objects.filter(
            organization=organization,
            email__iexact=normalized_email,
        ).values(
            'id',
            'email',
            'first_name',
            'last_name',
            'phone',
            'role',
            'is_active',
            'is_deleted',
            'created_at',
            'last_login',
        )
    )

    customers = list(
        Customer.all_objects.filter(
            organization=organization,
            email__iexact=normalized_email,
        ).values(
            'id',
            'name',
            'trade_name',
            'cnpj',
            'email',
            'phone',
            'address',
            'city',
            'state',
            'zip_code',
            'is_active',
            'is_deleted',
            'created_at',
        )
    )

    customer_ids = [c['id'] for c in customers]
    user_ids = [u['id'] for u in users]

    tickets = list(
        Ticket.all_objects.filter(
            organization=organization,
            customer_id__in=customer_ids,
        ).values('id', 'protocol', 'title', 'status', 'priority', 'created_at')
        if customer_ids
        else []
    )

    schedules = list(
        Schedule.all_objects.filter(
            organization=organization,
            technician_id__in=user_ids,
        ).values('id', 'start_datetime', 'end_datetime', 'status')
        if user_ids
        else []
    )

    consents = list(
        ConsentRecord.all_objects.filter(
            organization=organization,
            subject_email__iexact=normalized_email,
        ).values(
            'id',
            'purpose',
            'policy_version',
            'is_granted',
            'granted_at',
            'revoked_at',
            'metadata',
        )
    )

    return {
        'generated_at': timezone.now().isoformat(),
        'organization': {
            'id': str(organization.id),
            'name': organization.name,
        },
        'subject_email': normalized_email,
        'legal_bases_and_sharing': {
            'controller': organization.name,
            'processors': ['Supabase (PostgreSQL / Storage)', 'Vercel (Hospedagem da aplicação)'],
            'purposes': LEGAL_BASES_SUMMARY,
        },
        'records': {
            'users': [{k: str(v) if k == 'id' else v for k, v in u.items()} for u in users],
            'customers': [{k: str(v) if k == 'id' else v for k, v in c.items()} for c in customers],
            'tickets': [{k: str(v) if k == 'id' else v for k, v in t.items()} for t in tickets],
            'schedules': [{k: str(v) if k == 'id' else v for k, v in s.items()} for s in schedules],
            'consents': [{k: str(v) if k == 'id' else v for k, v in cs.items()} for cs in consents],
        },
    }


@transaction.atomic
def revoke_subject_consents(organization, email: str) -> int:
    """Revoke all active ConsentRecords for a subject within the organization."""
    normalized_email = (email or '').strip().lower()
    active_consents = ConsentRecord.all_objects.filter(
        organization=organization,
        subject_email__iexact=normalized_email,
        is_granted=True,
    )
    count = 0
    for consent in active_consents:
        consent.revoke()
        count += 1
    return count


@transaction.atomic
def anonymize_subject_data(organization, email: str, actor=None) -> dict:
    """Effectively anonymize personal data for a subject (LGPD Art. 18, IV & VI).

    Preserves relational integrity and legal retention records (Art. 16) while
    irreversibly scrubbing directly identifying fields (name, email, phone,
    document, address, notes) and revoking active sessions/consents.
    """
    normalized_email = (email or '').strip().lower()
    digest = hashlib.sha256(f'{organization.id}:{normalized_email}'.encode('utf-8')).hexdigest()[:12]
    anon_email = f'anon-{digest}@anonymized.local'

    anonymized_users = 0
    for user in User.all_objects.filter(
        organization=organization,
        email__iexact=normalized_email,
    ):
        # Never anonymize the last active admin automatically
        if user.role == User.Role.ADMIN:
            continue
        user.email = f'anon-u-{str(user.id)[:8]}@anonymized.local'
        user.first_name = 'Titular'
        user.last_name = 'Anonimizado'
        user.phone = ''
        user.is_active = False
        user.is_deleted = True
        user.set_unusable_password()
        user.save()
        anonymized_users += 1

    anonymized_customers = 0
    for customer in Customer.all_objects.filter(
        organization=organization,
        email__iexact=normalized_email,
    ):
        customer.name = f'Cliente Anonimizado ({str(customer.id)[:8]})'
        customer.trade_name = ''
        customer.cnpj = ''
        customer.email = anon_email
        customer.phone = ''
        customer.address = ''
        customer.city = ''
        customer.state = ''
        customer.zip_code = ''
        customer.notes = ''
        customer.contact_name = ''
        customer.contact_phone = ''
        customer.contact_email = ''
        customer.is_active = False
        customer.is_deleted = True
        customer.save()
        anonymized_customers += 1

    revoked_consents = revoke_subject_consents(organization, normalized_email)

    AuditLog.objects.create(
        organization=organization,
        user=actor if (actor and getattr(actor, 'is_authenticated', False)) else None,
        action=AuditLog.Action.DELETE,
        model_name='LGPD Anonimização',
        object_id=digest,
        changes={
            'anonymized_users': anonymized_users,
            'anonymized_customers': anonymized_customers,
            'revoked_consents': revoked_consents,
            'legal_retention_note': 'Histórico operacional/fiscal anonimizado conforme Art. 16 da LGPD.',
        },
    )

    return {
        'anonymized_users': anonymized_users,
        'anonymized_customers': anonymized_customers,
        'revoked_consents': revoked_consents,
    }
