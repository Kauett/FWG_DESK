# FWG Service Desk

Sistema de Service Desk composto por backend em Django, frontend em Vite, banco de dados PostgreSQL, Redis para cache/Celery e Nginx como reverse proxy, totalmente containerizado com Docker Compose.

## Arquitetura e Serviços

| Serviço | Imagem / Build | Porta Host | Descrição |
| --- | --- | --- | --- |
| `nginx` | `./nginx/Dockerfile` (`nginx:alpine`) | `80` | Reverse proxy principal (`/`, `/api/`, `/admin/`, `/static/`, `/media/`) |
| `frontend` | `./frontend/Dockerfile` | `5173` | Servidor de desenvolvimento Vite com hot reload |
| `backend` | `./backend/Dockerfile` | `8000` | API Django com hot reload e arquivos estáticos/mídia |
| `db` | `postgres:16` | `5432` | Banco de dados PostgreSQL com volume nomeado (`fwg_postgres_data`) |
| `redis` | `redis:7-alpine` | `6379` | Cache e broker Celery (configurado **sem persistência**) |

### Roteamento do Reverse Proxy (`nginx`)

- `http://localhost/` → Frontend (Vite dev server com suporte a WebSocket/HMR)
- `http://localhost/api/` → Backend Django API
- `http://localhost/admin/` → Django Admin
- `http://localhost/ws/` → WebSockets do Backend
- `http://localhost/static/` → Arquivos estáticos coletados (`/var/www/static/`)
- `http://localhost/media/` → Arquivos de mídia enviados (`/var/www/media/`)
- `http://localhost/nginx-health` → Endpoint de healthcheck do Nginx

## Pré-requisitos

- [Docker](https://docs.docker.com/get-docker/) (24.0+)
- [Docker Compose](https://docs.docker.com/compose/install/) (v2+)
- Git

> **Nota:** O `docker-compose.yml` espera a existência dos Dockerfiles e códigos-fonte em `backend/Dockerfile` e `frontend/Dockerfile`.

## Estrutura do Projeto

```text
FWG_DESK/
├── .env.example          # Modelo de variáveis de ambiente
├── .gitignore            # Regras de ignore (Python, Node, Docker, IDE, OS)
├── docker-compose.yml    # Orquestração dos serviços, volumes, networks e healthchecks
├── README.md             # Documentação do projeto
├── nginx/
│   ├── Dockerfile        # Imagem baseada em nginx:alpine
│   └── nginx.conf        # Configuração de reverse proxy
├── backend/              # Aplicação Django (Dockerfile + código-fonte)
└── frontend/             # Aplicação Vite (Dockerfile + código-fonte)
```

## Configuração Inicial

1. **Clone o repositório** e acesse a pasta raiz do projeto:

   ```bash
   git clone <url-do-repositorio>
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

3. **Revise as variáveis de ambiente no `.env`**, especialmente:
   - `DJANGO_SECRET_KEY`: defina uma chave secreta forte e única.
   - `JWT_SIGNING_KEY`: defina uma chave segura para assinatura de tokens JWT.
   - `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`: credenciais do banco PostgreSQL.
   - `DATABASE_URL`: mantenha alinhada com as credenciais do PostgreSQL definidas acima.

## Executando com Docker

### 1. Construir e iniciar todos os serviços

```bash
docker compose up --build -d
```

Para acompanhar os logs em tempo real:

```bash
docker compose logs -f
```

### 2. Executar migrações e setup inicial do Django

Com os containers saudáveis (`docker compose ps`), execute as migrações do banco de dados, colete os arquivos estáticos e crie um superusuário:

```bash
docker compose exec backend python manage.py migrate
docker compose exec backend python manage.py collectstatic --noinput
docker compose exec backend python manage.py createsuperuser
```

### 3. Acessar a aplicação

- **Aplicação (via Nginx):** `http://localhost/`
- **API (via Nginx):** `http://localhost/api/`
- **Django Admin (via Nginx):** `http://localhost/admin/`
- **Frontend direto (Vite):** `http://localhost:5173/`
- **Backend direto (Django):** `http://localhost:8000/`

## Volumes, Rede e Persistência

- **Rede compartilhada:** Todos os serviços se comunicam pela rede bridge `fwg_network`.
- **PostgreSQL (`fwg_postgres_data`):** Volume nomeado persistente em `/var/lib/postgresql/data`.
- **Static & Media (`fwg_static_volume`, `fwg_media_volume`):** Volumes compartilhados entre `backend` (leitura/escrita) e `nginx` (somente leitura).
- **Hot Reload:** `./backend` é montado em `/app` no serviço `backend` e `./frontend` em `/app` no serviço `frontend` (preservando `/app/node_modules` em volume anônimo).
- **Redis sem persistência:** Iniciado com `redis-server --save "" --appendonly no`, atuando exclusivamente em memória para cache e filas do Celery.

## Comandos Úteis

```bash
# Verificar status e healthchecks dos containers
docker compose ps

# Parar os containers mantendo os volumes
docker compose down

# Parar os containers e REMOVER volumes (apaga dados do banco)
docker compose down -v

# Reconstruir um serviço específico (ex.: nginx ou backend)
docker compose up -d --build nginx

# Acessar shell do backend / frontend / PostgreSQL / Redis
docker compose exec backend bash
docker compose exec frontend sh
docker compose exec db psql -U fwg_user -d fwg_desk
docker compose exec redis redis-cli
```
