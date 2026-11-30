# Guia de Deploy — Supabase + Vercel (FWG Service Desk)

Este projeto já está preparado para hospedar o **PostgreSQL no Supabase** e fazer o deploy do **Backend (Django)** e do **Frontend (Vite/React)** na **Vercel** como dois projetos independentes a partir do mesmo repositório Git.

---

## Pré-requisitos

- Conta no [GitHub](https://github.com) (ou GitLab / Bitbucket)
- Conta no [Supabase](https://supabase.com)
- Conta na [Vercel](https://vercel.com)

---

## 1. Publicar o repositório no GitHub

Na raiz do projeto (`FWG_DESK`), inicialize o Git (caso ainda não tenha feito) e envie para um repositório remoto:

```powershell
git init
git add .
git commit -m "chore: prepara projeto para deploy no Supabase e Vercel"
git branch -M main
git remote add origin https://github.com/SEU_USUARIO/fwg-desk.git
git push -u origin main
```

---

## 2. Criar o banco de dados no Supabase

1. Acesse [supabase.com](https://supabase.com) e clique em **New project**.
2. Escolha a organização, dê um nome (ex.: `fwg-desk`), defina uma **Database Password** forte (guarde essa senha!) e selecione a região **South America (São Paulo)**.
3. Quando o projeto ficar pronto, clique em **Connect** (no topo do painel) e copie duas strings de conexão (substituindo `[YOUR-PASSWORD]` pela senha real):
   - **Direct connection** (porta `5432`) — usada apenas para rodar migrações (`migrate`) localmente.
   - **Transaction pooler** (porta `6543`) — usada na Vercel (`DATABASE_URL`).

> **Importante:** Na Vercel (ambiente serverless), **sempre use o Transaction Pooler (porta `6543`)**. O `backend/config/settings/prod.py` já está configurado com `CONN_MAX_AGE=0`, `sslmode=require` e `DISABLE_SERVER_SIDE_CURSORS=True` para funcionar sem erros com o pooler.

### 2.1. Rodar as migrações e criar o superusuário

No terminal local (na pasta `backend/`), usando a **Direct connection (porta `5432`)**:

```powershell
cd backend
$env:DJANGO_SETTINGS_MODULE="config.settings.prod"
$env:SECRET_KEY="chave-temporaria-ou-sua-secret-key"
$env:DATABASE_URL="postgresql://postgres:SUA_SENHA@db.SEU_REF.supabase.co:5432/postgres?sslmode=require"

python manage.py migrate
python manage.py createsuperuser
```

### 2.2. Blindar o banco no Supabase (RLS)

O Django cria suas tabelas no schema `public`, que fica exposto por padrão na Data API do Supabase. **Logo após rodar `migrate`**:

1. No painel do Supabase, abra **SQL Editor** → **New query**.
2. Cole o conteúdo de `backend/scripts/supabase_enable_rls.sql` e clique em **Run**.

Isso ativa Row Level Security (RLS) e revoga permissões das roles `anon` e `authenticated` em todas as tabelas do Django, bloqueando acesso pela API pública do Supabase enquanto o backend Django continua funcionando normalmente.

---

## 3. Deploy do Backend (Django) na Vercel

1. No painel da Vercel, clique em **Add New... → Project** e importe o repositório `fwg-desk`.
2. Em **Root Directory**, clique em **Edit** e selecione **`backend`**.
3. O **Framework Preset** será detectado automaticamente (ou selecione **Django** / **Other**).
4. Em **Environment Variables**, adicione:

| Variável | Valor de exemplo | Obrigatória |
| --- | --- | --- |
| `DJANGO_SETTINGS_MODULE` | `config.settings.prod` | Sim |
| `SECRET_KEY` | *(string aleatória longa, 50+ chars)* | Sim |
| `DATABASE_URL` | `postgresql://postgres.SEU_REF:SUA_SENHA@aws-0-sa-east-1.pooler.supabase.com:6543/postgres?sslmode=require` | Sim |
| `ALLOWED_HOSTS` | `.vercel.app` *(ou seu domínio, separados por vírgula)* | Sim |
| `CORS_ALLOWED_ORIGINS` | `https://seu-frontend.vercel.app` | Sim |
| `CSRF_TRUSTED_ORIGINS` | `https://seu-backend.vercel.app,https://seu-frontend.vercel.app` | Sim |

> **Dica para gerar `SECRET_KEY`:**
> ```powershell
> python -c "import secrets; print(secrets.token_urlsafe(50))"
> ```

5. Clique em **Deploy**.
6. Após concluir, teste abrindo `https://SEU-BACKEND.vercel.app/api/v1/docs/` e `https://SEU-BACKEND.vercel.app/admin/`.

### 3.1. (Opcional) Uploads de imagens com Supabase Storage

Como a Vercel não mantém arquivos enviados em disco, se você usar uploads (avatares, logos, fotos de OS):

1. No Supabase, vá em **Storage → New bucket** e crie um bucket privado chamado `media`.
2. Em **Storage → Settings → S3 Access Keys**, gere um par de chaves (`Access Key ID` e `Secret Access Key`).
3. Adicione estas variáveis no projeto do **Backend** na Vercel:
   - `USE_S3=True`
   - `AWS_ACCESS_KEY_ID=<sua-access-key>`
   - `AWS_SECRET_ACCESS_KEY=<sua-secret-key>`
   - `AWS_STORAGE_BUCKET_NAME=media`
   - `AWS_S3_REGION_NAME=sa-east-1` *(mesma região do projeto Supabase)*
   - `AWS_S3_ENDPOINT_URL=https://SEU_REF.storage.supabase.co/storage/v1/s3`

---

## 4. Deploy do Frontend (Vite/React) na Vercel

1. Na Vercel, clique novamente em **Add New... → Project** e importe o **mesmo repositório** `fwg-desk`.
2. Em **Root Directory**, selecione **`frontend`**.
3. O **Framework Preset** será detectado como **Vite** (`Build Command: npm run build`, `Output Directory: dist`).
4. Em **Environment Variables**, adicione:

| Variável | Valor |
| --- | --- |
| `VITE_API_BASE_URL` | `https://SEU-BACKEND.vercel.app/api/v1` |

5. Clique em **Deploy**.

---

## 5. Conectar CORS após obter as URLs finais

Depois que o Frontend estiver no ar (ex.: `https://fwg-desk.vercel.app`):

1. Volte nas **Settings → Environment Variables** do projeto **Backend** na Vercel.
2. Atualize `CORS_ALLOWED_ORIGINS` com a URL exata do Frontend (sem barra no final):
   `https://fwg-desk.vercel.app`
3. Atualize `CSRF_TRUSTED_ORIGINS` com as URLs do Backend e do Frontend:
   `https://fwg-desk-api.vercel.app,https://fwg-desk.vercel.app`
4. Vá em **Deployments** no projeto do Backend e clique em **Redeploy**.

---

## Notas técnicas sobre o que foi adaptado

- **Pooler do Supabase (`backend/config/settings/prod.py`)**: configurado com `CONN_MAX_AGE=0`, `sslmode=require` e `DISABLE_SERVER_SIDE_CURSORS=True`.
- **Arquivos estáticos**: `whitenoise` adicionado em `backend/requirements/prod.txt` e no middleware de `prod.py`.
- **Celery sem Redis na Vercel**: `CELERY_TASK_ALWAYS_EAGER=True` executa as tarefas de notificação de forma síncrona por padrão em produção na Vercel.
- **SPA Routing (`frontend/vercel.json`)**: reescreve todas as rotas para `/index.html`, evitando erro 404 ao recarregar páginas internas.
- **API dinâmica (`frontend/src/lib/axios.ts`)**: usa `VITE_API_BASE_URL` tanto nas requisições quanto no refresh de token (`/auth/refresh/`).
