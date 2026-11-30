# Política de Privacidade, Retenção e Governança LGPD — FWG Service Desk

Este documento define as bases legais, prazos de retenção, operadores, direitos dos titulares e procedimentos de resposta a incidentes adotados pelo **FWG Service Desk**, em conformidade com a **Lei Geral de Proteção de Dados (Lei nº 13.709/2018)** e a **Resolução CD/ANPD nº 15/2024**.

---

## 1. Matriz de Tratamento, Bases Legais e Retenção (LGPD Arts. 7º e 16)

| Categoria de Dado | Finalidade | Base Legal (LGPD) | Prazo de Retenção | Descarte / Anonimização |
| --- | --- | --- | --- | --- |
| **Usuários (Admins, Gerentes, Técnicos)** | Autenticação, RBAC e operação do Service Desk | Art. 7º, V (Execução de contrato) | Vigência da conta + até 5 anos após encerramento | Anonimização via `anonymize_subject_data()` preservando integridade referencial |
| **Clientes (Nome, CNPJ/CPF, Telefone, E-mail, Endereço)** | Cadastro comercial e execução de atendimentos técnicos | Art. 7º, V (Execução de contrato) e Art. 7º, II (Obrigação legal/fiscal) | 5 anos após encerramento da relação comercial | Anonimização definitiva dos campos identificadores (Art. 16 e 18, IV) |
| **Chamados, Agendamentos e Ordens de Serviço** | Gestão operacional, SLA e histórico técnico | Art. 7º, V (Execução de contrato) e Art. 7º, VI (Exercício regular de direitos) | 5 anos após conclusão | Mantidos vinculados a titular anonimizado quando solicitada eliminação |
| **Fotografias de Ordens de Serviço e Avatares** | Evidência técnica de execução em campo | Art. 7º, V (Execução de contrato) | 2 anos (fotos de OS) / vigência da conta (avatar) | Armazenamento privado com acesso autenticado por organização e URL assinada temporária |
| **Logs de Auditoria (`AuditLog`)** | Segurança, rastreabilidade e prevenção a fraudes | Art. 7º, IX (Legítimo interesse) e Art. 7º, II (Marco Civil da Internet) | Mínimo 6 meses (acessos) até 5 anos (auditoria) | Senhas, tokens e PII mascarados (`***` / `[REDACTED_PII]`) na gravação |
| **Registros de Consentimento (`ConsentRecord`)** | Prova de ciência e aceite/revogação (Art. 8º, §2º) | Art. 7º, II (Obrigação legal) | Mínimo 5 anos após revogação/encerramento | **Imutáveis** (sem `PUT`/`PATCH`/`DELETE`; revogação apenas via `POST /revoke/`) |
| **Solicitações de Titulares (`DataSubjectRequest`)** | Registro e comprovação de atendimento (Arts. 18 e 19) | Art. 7º, II (Obrigação legal) | 5 anos após conclusão | Histórico preservado como evidência de conformidade |
| **Incidentes de Segurança (`PrivacyIncident`)** | Gestão e comunicação à ANPD e titulares (Art. 48) | Art. 7º, II (Obrigação regulatória — Res. CD/ANPD nº 15/2024) | **Mínimo 5 anos** (Res. CD/ANPD nº 15/2024) | Conservação obrigatória com prazo calculado de 3 dias úteis para notificação |

---

## 2. Operadores e Subprocessadores

- **Supabase (PostgreSQL + Storage):** hospedagem do banco de dados com Row Level Security (RLS) ativado em todas as tabelas `public`, conexões TLS obrigatórias (`sslmode=require`) e armazenamento privado de mídia via S3 assinado.
- **Vercel:** hospedagem da aplicação frontend (React/TypeScript) e backend serverless (Django 5.2 LTS), com HTTPS obrigatório, headers de segurança (`HSTS`, `CSP`, `X-Frame-Options`, `Permissions-Policy`) e variáveis secretas marcadas como `Sensitive`.

---

## 3. Direitos dos Titulares e Canal de Atendimento (Arts. 18 e 19)

Qualquer usuário autenticado pode exercer seus direitos diretamente no sistema em **Configurações / Meu Perfil → Privacidade e Meus Dados (LGPD)**:
- **Exportação imediata (`GET /api/v1/privacy/my-data/`):** gera relatório JSON estruturado com todos os dados pessoais, consentimentos, operadores e bases legais.
- **Canal de solicitações (`GET/POST /api/v1/privacy/my-requests/`):** permite abrir e acompanhar solicitações de Acesso, Portabilidade, Correção, Revogação de Consentimento, Eliminação/Anonimização e Informação (prazo legal de até 15 dias).
- **Execução administrativa (`POST /api/v1/privacy/requests/{id}/execute/`):** administradores/gerentes executam formalmente a exportação, revogação ou anonimização efetiva com registro automático de evidência e auditoria.

---

## 4. Resposta a Incidentes de Segurança (Resolução CD/ANPD nº 15/2024)

- Todo incidente com potencial risco ou dano relevante aos titulares deve ser registrado em `/api/v1/privacy/incidents/`.
- O sistema calcula automaticamente o prazo regulatório de **3 dias úteis** (`anpd_notification_deadline`) a partir da data de detecção (`detected_at`) para comunicação à ANPD e aos titulares afetados.
- Os registros de incidentes devem ser mantidos por no mínimo **5 anos**.
