# FWG Service Desk

Sistema de Service Desk e Field Service Management composto por **backend em Django 5 / Django REST Framework**, **frontend em React 18 + TypeScript + Vite + Tailwind CSS**, banco de dados **PostgreSQL**, **Redis + Celery** para tarefas assíncronas e **Nginx** como reverse proxy para desenvolvimento local containerizado.

---

## Arquitetura Oficial de Produção vs. Desenvolvimento Local

| Ambiente | Arquitetura | Documentação |
| --- | --- | --- |
| **Produção (oficial)** | **Vercel** (Frontend React/TypeScript + Backend Django serverless) + **Supabase** (PostgreSQL com Transaction Pooler + RLS + Storage privado S3 com URLs assinadas) | [DEPLOY.md](DEPLOY.md) |
| **Desenvolvimento Local** | **Docker Compose** (Django com hot reload, Celery Worker & Beat, React/TypeScript/Vite HMR, PostgreSQL 16, Redis 7 e Nginx com mídia protegida) | Este `README.md` |

---

## Serviços no Ambiente Local (`docker-compose.yml`)

| Serviço | Imagem / Build | Exposição | Descrição |
| --- | --- | --- | --- |
| `nginx` | `./nginx/Dockerfile` (`nginx:alpine`) | Porta host `80` | Único ponto de entrada HTTP (`/`, `/api/`, `/admin/`, `/static/`, `/nginx-health`) |
| `frontend` | `./frontend/Dockerfile` | Rede interna (`5173`) | Aplicação **React 18 + TypeScript** via Vite dev server com HMR |
| `backend` | `./backend/Dockerfile` | Rede interna (`8000`) | API **Django 5 / DRF** iniciada com `gunicorn --reload` (hot reload) |
| `celery-worker` | `./backend/Dockerfile` | Rede interna | Worker Celery processando tarefas assíncronas via Redis |
| `celery-beat` | `./backend/Dockerfile` | Rede interna | Agendador Celery Beat para tarefas periódicas |
| `db` | `postgres:16` | Rede interna (`5432`) | PostgreSQL com volume persistente (`fwg_postgres_data`), **sem porta exposta no host** |
| `redis` | `redis:7-alpine` | Rede interna (`6379`) | Cache e broker Celery em memória (`--save "" --appendonly no`), **sem porta exposta no host** |

### Roteamento e Segurança no Nginx

- `http://localhost/` → Frontend React + TypeScript (Vite HMR)
- `http://localhost/api/` → Backend Django API
- `http://localhost/admin/` → Django Admin
- `http://localhost/ws/` → WebSockets do Backend
- `http://localhost/static/` → Arquivos estáticos coletados (`/var/www/static/`)
- `http://localhost/media/` → **Bloqueado (`403`)** — arquivos enviados por usuários nunca são servidos publicamente. Downloads autenticados passam por `GET /api/v1/media/<caminho>`, que valida o usuário/organização e entrega o arquivo via `X-Accel-Redirect` (`/protected-media/` `internal`) no Docker ou URL temporária assinada do Supabase Storage (`USE_S3=True`) em produção.
- `http://localhost/nginx-health` → Endpoint de healthcheck do Nginx

---

## Dependências Python

- `backend/requirements/base.txt`, `dev.txt` e `prod.txt` organizam as dependências por ambiente (usados pelo Docker e pelo CI).
- `backend/requirements.txt` é a versão achatada (sem `-r` aninhado) exigida pelo builder Python da Vercel.
- A sincronia entre `backend/requirements.txt` e `backend/requirements/{base,prod}.txt` é **validada automaticamente nos testes do CI** (`.github/workflows/ci.yml`).

---

## Pré-requisitos (Desenvolvimento Local)

- [Docker](https://docs.docker.com/get-docker/) (24.0+) e Docker Compose (v2+)
- Git

## Configuração Inicial

1. **Clone o repositório** e acesse a pasta raiz:

   ```bash
   git clone https://github.com/Kauett/FWG_DESK.git
   cd FWG_DESK
   ```

2. **Crie o arquivo `.env`** a partir do `.env.example`:

   ```bash
   # Linux / macOS / Git Bash
   cp .env.example .env
   ```

   ```powershell
   # Windows PowerShell
   Copy-Item .env.example .env
   ```

3. **Revise as variáveis de ambiente no `.env`**, especialmente `DJANGO_SECRET_KEY`, `JWT_SIGNING_KEY`, `POSTGRES_*` e `DATABASE_URL`.

## Executando com Docker

```bash
# Construir e iniciar todos os serviços (inclui backend --reload, celery-worker e celery-beat)
docker compose up --build -d

# Aplicar migrações, coletar estáticos e criar superusuário
docker compose exec backend python manage.py migrate
docker compose exec backend python manage.py collectstatic --noinput
docker compose exec backend python manage.py createsuperuser
```

Acesse a aplicação em `http://localhost/` (via Nginx).

## Comandos Úteis

```bash
# Status e logs dos containers
docker compose ps
docker compose logs -f

# Rodar testes automatizados do backend
docker compose exec backend pytest

# Parar os containers mantendo os volumes
docker compose down

# Acessar shell do backend / PostgreSQL / Redis (via rede interna)
docker compose exec backend bash
docker compose exec db psql -U fwg_user -d fwg_desk
docker compose exec redis redis-cli
```

Para publicar em produção (Supabase + Vercel), siga o guia oficial em **[DEPLOY.md](DEPLOY.md)**.
