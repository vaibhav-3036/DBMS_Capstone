# Smart Campus – MongoDB Role-Based Booking System

A campus resource and lab booking app built with React, Express, and MongoDB Atlas. The website backend uses MongoDB only; it no longer connects to MySQL.

The previous MySQL database is not imported or deleted by this change. The MongoDB seed creates a separate demo dataset; the old database remains available independently if you still need it.

## Features

- Role-specific sign-in and server-enforced permissions
- Browse campus rooms, labs, and equipment
- Submit, review, and cancel bookings
- Check booking overlaps before requests are accepted
- Manage department resources and maintenance tickets
- Read institution-wide booking analytics as Management
- Audit important booking, resource, and maintenance actions

## Roles

| Role | Permissions |
|---|---|
| Student | Browse resources; request, view, and cancel own bookings |
| Faculty | Student booking actions plus review pending bookings in their department |
| Coordinator | Review department bookings; manage department resources and maintenance |
| Department Admin | Manage department bookings, resources, and maintenance |
| Maintenance Staff | View department resources and manage maintenance tickets |
| Management | Read-only institution-wide analytics |

API permissions are enforced on the server. Hiding a menu item in the frontend is not used as the security boundary.

## MongoDB document model

The backend creates collections, validators, and indexes at startup:

- `users`: login identity, hashed password, role, and department snapshot
- `resources`: resource plus embedded type, location, and department details
- `bookings`: booking plus embedded requester/resource snapshots and approval or cancellation details
- `maintenance`: ticket plus embedded resource, department, and reporter details
- `departments`, `locations`, `resource_types`: campus directory data
- `audit_logs`: important changes and the actor who made them

Related details needed by booking and maintenance pages are embedded to avoid rebuilding SQL-style joins. Booking writes run in MongoDB transactions and update a resource booking counter to serialize competing requests for that resource and prevent overlapping reservations. Use MongoDB Atlas or another replica-set deployment; standalone MongoDB does not support these transactions.

The backend reuses one `MongoClient` and keeps the driver's default connection-pool settings, which are appropriate for this low-traffic demo. If usage grows, check Atlas connection metrics and observed concurrency before changing pool options.

## Requirements

- Node.js LTS
- MongoDB Atlas cluster (or another replica set)
- VS Code

## Configure MongoDB Atlas

1. Create a MongoDB Atlas cluster and a database user.
2. Allow your development IP address in Atlas Network Access.
3. Copy the application connection string from Atlas. **Do not paste it into source code or commit it.**
4. In `backend`, copy `.env.example` to `.env` and set `MONGODB_URI` to that connection string. Keep `MONGODB_DB=smart_campus` and replace `JWT_SECRET` with a random value of at least 32 characters.

Example shell commands from the project root:

```bash
cd backend
cp .env.example .env
npm install
npm run seed
npm run dev
```

`npm run seed` creates the demo departments, locations, resources, six role accounts, sample bookings, and one maintenance ticket. It is safe to rerun: demo users and bookings are not duplicated.

Backend: http://localhost:5000  
Health check: http://localhost:5000/api/health

## Start the frontend

In another terminal, from the project root:

```bash
cd frontend
npm install
npm run dev
```

Open the Vite URL, usually http://localhost:5173.

## Demo accounts

All seeded accounts use `Campus@123`:

| Role | Email |
|---|---|
| Student | `vaibhav.student@example.com` |
| Faculty | `faculty@example.com` |
| Coordinator | `coordinator@example.com` |
| Department Admin | `admin@example.com` |
| Maintenance Staff | `maintenance@example.com` |
| Management | `management@example.com` |

These are shared coursework credentials for local demos. Do not deploy them publicly; replace demo credentials and use production-grade secrets and HTTPS before deployment.

## API routes

- `POST /api/auth/login` – sign in and receive a token
- `GET /api/auth/me` – current authenticated account
- `GET /api/dashboard` – role-scoped dashboard counts
- `GET /api/resources` – list resources allowed for the current role
- `POST /api/resources` – add a department resource (Coordinator / Department Admin)
- `PATCH /api/resources/:id/status` – update resource availability
- `GET /api/bookings` – list bookings allowed for the current role
- `POST /api/bookings` – request a booking (Student / Faculty)
- `PATCH /api/bookings/:id/status` – approve or reject a department booking
- `PATCH /api/bookings/:id/cancel` – cancel your own booking
- `GET, POST /api/maintenance` – view or create maintenance tickets
- `PATCH /api/maintenance/:id/status` – update a maintenance ticket
- `GET /api/reports` – institution-wide analytics (Management only)
