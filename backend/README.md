# SerawitLaw Express.js & MySQL Backend

A modular, production-ready Express.js REST API with MySQL, engineered using Sequelize models mapped directly from the Supabase schema of the SerawitLaw ERP platform.

---

## 📌 Architecture & Features

- **Express.js (ES Modules)**: Modern `import`/`export` syntax with Helmet, Morgan, and CORS.
- **MySQL 8.0+ / MariaDB**: Fully normalized relational schema with InnoDB engine and foreign keys.
- **Sequelize ORM**: All 20 models defined with exact data types, ENUMs, and bi-directional relationships (`hasMany`, `belongsTo`, `hasOne`).
- **Multi-Tenant Ready**: Automatic tenant isolation via `tenantMiddleware` supporting `x-tenant-id` header or query param.
- **Database Auto-Provisioning**: Automatically creates the database if it doesn't already exist.
- **Database Sync & Seeders**: One-command schema sync (`npm run db:init`) and sample test seeding (`npm run db:seed`).
- **Standalone DDL Script**: Includes `scripts/schema.sql` for running in MySQL Workbench / CLI.

---

## 🗄️ Database Models (20 Tables)

| Model / Table | Description |
| :--- | :--- |
| **`tenants`** | Multi-tenant law firm accounts, branding, and active modules |
| **`profiles`** | Authenticated law firm staff (super admins, attorneys, paralegals) |
| **`clients`** | External client accounts and contact details |
| **`leads`** | Prospective client leads, case interest, and acquisition status |
| **`matters`** | Legal cases/matters, case types, stages, and assigned staff |
| **`employees`** | Law firm staff directory and roles |
| **`case_assignments`** | Assigns attorneys, paralegals, and managers to matters |
| **`tasks`** | Case tasks, priority, due dates, and assignments |
| **`documents`** | Uploaded case files, document types, and approval statuses |
| **`appointments`** | Consultations, follow-ups, and review calendar events |
| **`invoices`** | Legal billing, due dates, stripe session IDs, and line items |
| **`payment_plans`** | Recurring billing plans, monthly installments, and schedules |
| **`payments`** | Transaction records and payment confirmations |
| **`payment_reminders`**| Scheduled automated invoice reminders |
| **`message_threads`**  | Communication channels between clients and staff |
| **`messages`**         | Chat/inbox messages and attachments |
| **`injury_case_details`** | Dedicated personal injury incident information |
| **`intake_responses`** | Client onboarding questionnaire responses |
| **`uscis_forms`**      | Catalog of immigration forms (I-130, I-485, N-400, etc.) |
| **`audit_logs`**       | System activity and security audit trail |

---

## 🚀 Getting Started

### 1. Prerequisites
- **Node.js** v18+ (tested on Node v22)
- **MySQL Server** (local MySQL, XAMPP, Docker, or remote MySQL)

### 2. Install Dependencies
```bash
cd backend
npm install
```

### 3. Environment Configuration
Edit `.env` (or copy from `.env.example`):
```ini
PORT=5000
NODE_ENV=development
CORS_ORIGIN=*

# MySQL Connection Details
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_mysql_password
DB_NAME=serawitlaw_db
DB_LOGGING=false
```

### 4. Initialize Database & Tables
To auto-create the database and create/sync all 20 tables:
```bash
npm run db:init
```

*(Alternatively, you can import `scripts/schema.sql` directly into MySQL Workbench or via CLI: `mysql -u root -p < scripts/schema.sql`)*

### 5. Seed Initial Data (Optional)
Populate the database with sample firm tenant, attorney, client, matter, appointments, and USCIS forms:
```bash
npm run db:seed
```

### 6. Run the Server
```bash
# Development (with auto-restart via nodemon)
npm run dev

# Production
npm start
```

---

## 📡 API Endpoints

### Base URL: `http://localhost:5000/api`

| Endpoint | Method | Description |
| :--- | :--- | :--- |
| `/api/health` | `GET` | Server status and health check |
| `/api/tenants` | `GET`, `POST` | List all law firms / create new tenant |
| `/api/tenants/:id` | `GET`, `PUT`, `DELETE` | Tenant details with nested staff and cases |
| `/api/profiles` | `GET`, `POST` | Firm staff, attorney & user profiles |
| `/api/profiles/:id` | `GET`, `PUT` | Single profile with assigned tasks & tenant |
| `/api/clients` | `GET`, `POST` | List and create clients |
| `/api/clients/:id` | `GET`, `PUT`, `DELETE` | Client with matters, documents, and invoices |
| `/api/matters` | `GET`, `POST` | Legal cases (filterable by stage, case_type) |
| `/api/matters/:id` | `GET`, `PUT`, `DELETE` | Matter details with tasks, assignments, docs |
| `/api/leads` | `GET`, `POST` | Lead intake management |
| `/api/appointments`| `GET`, `POST` | Appointments & consult scheduling |
| `/api/invoices` | `GET`, `POST` | Invoicing & billing |
| `/api/payments` | `GET`, `POST` | Payment transactions & status |
| `/api/payments/plans` | `GET`, `POST` | Installment payment plans |
| `/api/payments/reminders` | `GET`, `POST` | Scheduled payment reminders |
| `/api/tasks` | `GET`, `POST` | Case tasks & assignments |
| `/api/documents` | `GET`, `POST` | Document management |
| `/api/employees` | `GET`, `POST` | Employee management |
| `/api/messages/threads` | `GET`, `POST` | Message threads (by client/matter) |
| `/api/messages/threads/:threadId/messages` | `POST` | Send message in thread |
| `/api/intakes` | `GET`, `POST` | Questionnaire intake responses |
| `/api/intakes/injury/:matterId` | `GET`, `POST`, `PUT` | Personal injury case details |
| `/api/audit-logs` | `GET`, `POST` | System activity and audit trail |
| `/api/uscis-forms`| `GET` | USCIS immigration forms library |

---

### ⚡ Supabase PostgREST Compatibility Layer (`/api/rest/v1/:table`)
For seamless drop-in integration with Supabase-style clients:

```http
GET    /api/rest/v1/:table?select=*&order=created_at.desc&limit=20
POST   /api/rest/v1/:table
PATCH  /api/rest/v1/:table?id=eq.<uuid>
DELETE /api/rest/v1/:table?id=eq.<uuid>
```
Supports all 20 Supabase tables with PostgREST query operators (`eq.`, `neq.`, `gt.`, `gte.`, `lt.`, `lte.`, `like.`, `in.`).

---

### Multi-Tenancy Header
You can pass the active tenant ID in the request header:
```http
x-tenant-id: <tenant_uuid>
```
Or as a query parameter: `?tenant_id=<tenant_uuid>`.

