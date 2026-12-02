# Smart Campus – Role-Based Full-Stack Project

A simple Smart Campus Resource & Lab Booking website built with:
- Frontend: React + Vite
- Backend: Node.js + Express
- Database: MySQL

## Features
- Dashboard with quick counts
- Sign in with a role-specific account
- Request and cancel your own bookings
- Review department bookings according to role
- Manage department resources and maintenance
- Read institution-wide analytics as Management

The API authenticates every application request and checks the signed-in user's role and department before returning data or performing actions. The frontend hides actions a role cannot use, but API checks are the actual access control.

## Role permissions

| Role | Permissions |
|---|---|
| Student | Browse resources, request bookings, view and cancel own bookings |
| Faculty | Student booking actions plus review pending bookings in their department |
| Coordinator | Review department bookings, manage department resources and maintenance |
| Department Admin | Manage department bookings, resources and maintenance |
| Maintenance Staff | View department resources and create/update maintenance tickets |
| Management | Read-only institution-wide booking analytics |

Department-scoped roles cannot manage another department's records. Users cannot approve their own booking.

## 1. Requirements
Install:
- Node.js (LTS)
- MySQL Server / MySQL Workbench
- VS Code

## 2. Create the database
For a **new/empty demo database**:
1. Open MySQL Workbench.
2. Open `database/schema.sql` and run the complete script.
3. It creates the `smart_campus` database, tables and sample records.

For the existing project database, run `database/migrate_role_auth.sql` **once** instead. It preserves current bookings and adds password hashes and demo accounts. Do not rerun `schema.sql` on data you want to keep; it drops and recreates the tables.

## 3. Start the backend
Open a terminal:

```bash
cd backend
npm install
```

Copy `.env.example` to `.env`, enter your MySQL username/password, and replace `JWT_SECRET` with a random value at least 32 characters long.

```bash
npm run dev
```

Backend runs at: http://localhost:5000

Test: http://localhost:5000/api/health

## 4. Start the frontend
Open a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open the local URL shown by Vite (usually http://localhost:5173).

## 5. Folder structure

```text
Smart-Campus-Website/
├── frontend/
│   ├── src/
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   └── style.css
│   └── package.json
├── backend/
│   ├── server.js
│   ├── db.js
│   ├── package.json
│   └── .env.example
└── database/
    └── schema.sql
```

## API routes
- `GET /api/health` – backend status
- `POST /api/auth/login` – sign in and receive a token
- `GET /api/auth/me` – current authenticated account
- `GET /api/dashboard` – dashboard counts
- `GET /api/resources` – list resources visible to the signed-in role
- `POST /api/resources` – add a department resource (Coordinator / Department Admin)
- `PATCH /api/resources/:id/status` – update resource availability (Coordinator / Department Admin)
- `GET /api/bookings` – list bookings visible to the signed-in role
- `POST /api/bookings` – create a booking (Student / Faculty)
- `PATCH /api/bookings/:id/status` – approve or reject a department booking (Faculty / Coordinator / Department Admin)
- `PATCH /api/bookings/:id/cancel` – cancel your own booking
- `GET, POST /api/maintenance` – view/create department maintenance tickets
- `PATCH /api/maintenance/:id/status` – update a maintenance ticket
- `GET /api/reports` – institution-wide analytics (Management only)

## Local demo accounts

All seeded accounts use the password `Campus@123`:

| Role | Email |
|---|---|
| Student | `vaibhav.student@example.com` |
| Faculty | `faculty@example.com` |
| Coordinator | `coordinator@example.com` |
| Department Admin | `admin@example.com` |
| Maintenance Staff | `maintenance@example.com` |
| Management | `management@example.com` |

These are shared local-demo credentials. Change them and configure production-grade secrets and HTTPS before deployment; this project is intended for local coursework, not public production use.
