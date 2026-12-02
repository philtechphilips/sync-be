# Synq API 🚀

A high-performance, enterprise-grade NestJS backend for **Synq**—a multi-database management and synchronization platform. This API enables developers to manage database clusters (MySQL & PostgreSQL), execute AI-powered SQL operations, and synchronize schemas across environments with precision.

## 📑 Table of Contents

- [Overview](#-overview)
- [Core Features](#-core-features)
- [Technology Stack](#-technology-stack)
- [Architecture & Modules](#-architecture--modules)
  - [Clusters Module](#clusters-module)
  - [AI Module](#ai-module)
  - [Query Management Module](#query-management-module)
  - [Auth Module](#auth-module)
- [Project Structure](#-project-structure)
- [Getting Started](#-getting-started)
  - [Prerequisites](#prerequisites)
  - [Local Setup](#local-setup)
  - [Environment Variables](#environment-variables)
- [API Endpoints](#-api-endpoints)
- [Security & Performance](#-security--performance)
- [License](#-license)

---

## 🌟 Overview

Synq API serves as the backbone of the Synq ecosystem. It provides the heavy-lifting required for cross-database communications, schema introspection, and AI-driven intelligence. Designed for scalability and speed, it uses a modular architecture built on the **NestJS** framework.

---

## ✨ Core Features

### 🔌 Multi-Database Connectivity
*   **Engine Support**: Seamlessly connect to **PostgreSQL** and **MySQL** clusters.
*   **Data Explorer**: High-performance data retrieval with server-side pagination, sorting, and complex filtering.
*   **Real-time Introspection**: Fetch table schemas, relationship graphs, and metadata on the fly.

### 🤖 AI-Powered SQL Intelligence
*   **GPT-4o Integration**: Explain complex SQL queries in plain English.
*   **Optimization engine**: Receive actionable suggestions to improve query performance and indexing.

### 🔄 Schema Synchronization Workbench
*   **Drift Analysis**: Compare schemas between two clusters (e.g., Staging vs. Production).
*   **Automated Syncing**: Synchronize tables, columns, and relationships across different metadata stores.

### 📚 Hierarchical Query Management
*   **Persistent Library**: Save, tag, and organize SQL queries in a folder-based hierarchy.
*   **Tab Sync**: Persistent editor state that links local UI tabs to database-backed query records.

### 📦 Robust Data Export
*   **Multiple Formats**: Export table data to **CSV, JSON, SQL, PDF,** and **Markdown** using a high-performance streaming-ready architecture.

---

## 🛠 Technology Stack

*   **Framework**: NestJS (v11+)
*   **Language**: TypeScript
*   **ORM**: TypeORM (PostgreSQL for metadata storage)
*   **AI Engine**: OpenAI (GPT-4o)
*   **Authentication**: Passport.js (JWT & Google OAuth 2.0)
*   **Validation**: Class-Validator & Class-Transformer
*   **Security**: Helmet, Express Rate Limit, Bcrypt

---

## 🏗 Architecture & Modules

### Clusters Module
**Location**: `src/clusters/`
The core engine for database interaction. It handles native connections to target clusters using specialized adapters.
*   **Features**: Table CRUD operations, Schema comparison (Synq Workbench), Database backup/restore (SQL/JSON), and Query execution logs.

### AI Module
**Location**: `src/ai/`
Integrates with OpenAI to provide intelligence over raw SQL.
*   **Features**: Natural language explanations, Performance bottleneck detection, and Auto-complete suggestion support.

### Query Management Module
**Location**: `src/query-management/`
Manages the user's personal SQL library.
*   **Features**: Hierarchical collections (folders), Tag-based searching, and Tab persistence logic.

### Auth Module
**Location**: `src/auth/`
Handles identity management and access control.
*   **Features**: JWT-based session management, Refresh token rotations, Social login via Google, email confirmation for new password accounts, two-factor login with authenticator apps (TOTP) and single-use recovery codes, and browser-based CLI authentication (device-flow style — no keys copied in the terminal).

### Agent Module
**Location**: `src/agent/`
Manages the local agent relay over WebSocket.
*   **Features**: Per-user agent registration, live query routing to the connected agent, and key rotation with automatic disconnection. Agent keys are stored only as SHA-256 hashes, so each key is shown once, when it's issued.

---

## 📂 Project Structure

```
src/
├── ai/                   # AI Intelligence layer (GPT-4o)
├── auth/                 # Identity & Session Management
├── clusters/             # Database Connectivity & Sync Engine
├── query-management/     # Saved Queries & Collections
├── common/               # Midleware, Filters, Enriched Decorators
├── config/               # Joi-validated Environment Configuration
├── database/             # TypeORM Migrations & Entities
├── app.module.ts         # Root Application Module
└── main.ts               # Bootstrapping & Global Configuration
```

---

## 🚀 Getting Started

### Prerequisites
*   **Node.js**: v18 or higher (v20+ recommended)
*   **PNPM**: Recommended package manager
*   **PostgreSQL**: Local instance for Synq metadata storage
*   **Redis**: (Optional) For high-speed caching

### Local Setup

1. **Clone the repository**:
```bash
git clone <repository-url>
cd multidbm/api
```

2. **Install dependencies**:
```bash
pnpm install
```

3. **Configure Environment**:
Create a `.env` file based on the template below.

4. **Run Database Migrations**:
```bash
pnpm run migration:run
```

5. **Start Development Server**:
```bash
pnpm run start:dev
```

### Environment Variables

```env
# APP
PORT=3001
ENVIRONMENT=development            # development | staging | production

# METADATA DATABASE (MySQL) — schema is managed by migrations that run on startup
DB_HOST=localhost
DB_PORT=3306
DB_USERNAME=root
DB_PASSWORD=secret
DB_NAME=synq
DB_ENCRYPTION_KEY=<64 hex chars>   # openssl rand -hex 32 — encrypts stored DB credentials

# AUTH
JWTSECRET=<long random string>     # openssl rand -hex 32 (a warning is logged if < 32 chars)
JWT_RESET_SECRET=<optional>        # signs password-reset links; derived from JWTSECRET if unset
                                   # (email-confirmation links and the 2FA login step use
                                   # their own secrets, also derived from JWTSECRET)
JWT_ACCESS_EXPIRATION=15m
JWT_REFRESH_EXPIRATION=7d          # refresh tokens are httpOnly cookies, stored hashed per session
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
GOOGLE_REDIRECT_URI=https://api.example.com/v1/auth/oauth/google/callback

# COOKIES / PROXY
COOKIE_SAMESITE=lax                # use "none" only if the frontend is on a different site
COOKIE_DOMAIN=                     # optional
TRUST_PROXY="loopback, linklocal, uniquelocal"  # Express "trust proxy": proxies on this host or a private network (e.g. Docker)

# NETWORK SAFETY
ALLOW_PRIVATE_DB_HOSTS=            # default: true only when ENVIRONMENT=development.
                                   # When false, clusters can't point at private/loopback
                                   # addresses; use the local agent for those.
MAX_BACKUP_ROWS=1000000            # in-browser backups larger than this fail with a clear error
QUERY_LOG_RETENTION_DAYS=30        # query history older than this is deleted (checked every 6 hours)

# SCALING OUT (optional)
REDIS_URL=redis://localhost:6379   # set when running more than one API instance: agent
                                   # requests are routed to the instance holding the
                                   # agent's socket, and rate limits are shared

# EMAIL
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=...
SMTP_PASS=...
SMTP_FROM=...

# AI
OPENAI_API_KEY=sk-...

# FRONTEND
FRONTEND_URL=http://localhost:3000
```

Tests: see [test/README.md](test/README.md).

---

## 📡 API Endpoints

### Auth — `/v1/auth`

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| `POST` | `/login` | Public | Email/password login. With 2FA on, returns `{mfa_required, mfa_token}` instead of a session |
| `POST` | `/register` | Public | Create account and send the confirmation email |
| `POST` | `/verify-email` | Public | Confirm an email address with the emailed token |
| `POST` | `/resend-verification` | Public | Send the confirmation email again (same answer for unknown addresses) |
| `POST` | `/2fa/verify` | Public | Second sign-in step: `{code, mfa_token}` (Google sign-in sends the token as a cookie) |
| `POST` | `/2fa/setup` | JWT | Start 2FA: returns the secret and `otpauth://` URL |
| `POST` | `/2fa/enable` | JWT | Confirm with a code; returns 8 recovery codes, shown once |
| `POST` | `/2fa/disable` | JWT | Turn 2FA off with a code or recovery code |
| `POST` | `/refresh` | Public | Refresh access token |
| `POST` | `/forgot-password` | Public | Send password reset email |
| `POST` | `/reset-password` | Public | Reset password with token |
| `GET` | `/oauth/google` | Public | Initiate Google OAuth |
| `GET` | `/oauth/google/callback` | Public | Google OAuth callback |
| `GET` | `/status` | JWT | Get current user |
| `PATCH` | `/` | JWT | Update user fields |
| `PATCH` | `/profile` | JWT | Update name / avatar / settings |
| `PATCH` | `/password` | JWT | Change password |
| `GET` | `/agent-key` | JWT | `{hasKey}`: whether an agent key exists (the key itself is never returned again) |
| `POST` | `/rotate-agent-key` | JWT | Issue a new agent key (returned once), disconnect running agent |
| `GET` | `/agent-status` | JWT | Check if agent is connected |
| `POST` | `/cli-login/init` | Public | Start browser-based CLI auth — returns a short-lived `loginToken` |
| `GET` | `/cli-login/poll/:token` | Public | Poll until user approves — returns `{status, agentKey}` once, then the request is deleted |
| `POST` | `/cli-login/authorize` | JWT | Called by the web app to approve a CLI login token |

### Clusters — `/v1/clusters`

Endpoints for creating/listing clusters, executing queries, exploring schemas, and managing query logs.

### AI — `/v1/ai`

Endpoints for natural language SQL generation and query explanation (rate-limited to 300 req / 15 min).

### Query Management — `/v1/queries`, `/v1/collections`

Endpoints for saving, organizing, and retrieving named SQL queries and collections.

---

## 🛡 Security & Performance

*   **Rate Limiting**: Throttling implemented on sensitive endpoints (Auth, AI), keyed on the client IP behind trusted proxies (`TRUST_PROXY`).
*   **Account security**: Email confirmation for new password accounts, optional two-factor login (codes can't be reused), agent keys and recovery codes stored only as hashes.
*   **Parameterized Queries**: Built-in protection against SQL injection through TypeORM and native safe-binding.
*   **Security Headers**: Helmet configured for strict Content Security Policy (CSP).
*   **Validation Pipes**: Global pipes ensure all incoming data conforms to DTO specifications.

---

## 📜 License

UNLICENSED - Private Property of Synq.

---

**Built with ❤️ for Database Engineers.**
