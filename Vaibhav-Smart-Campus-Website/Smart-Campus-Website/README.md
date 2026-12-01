# Smart Campus – Full-Stack Project

A simple Smart Campus Resource & Lab Booking website built with:
- Frontend: React + Vite
- Backend: Node.js + Express
- Database: MySQL

## Features
- Dashboard with quick counts
- View available campus resources
- Submit a booking request
- View booking requests
- Approve or reject a booking (demo coordinator action)

This is a beginner-friendly college project starter. It intentionally keeps the interface simple and does not include authentication yet.

## 1. Requirements
Install:
- Node.js (LTS)
- MySQL Server / MySQL Workbench
- VS Code

## 2. Create the database
1. Open MySQL Workbench.
2. Open `database/schema.sql`.
3. Run the complete script.
4. It creates the `smart_campus` database, 13 project tables and sample records.

## 3. Start the backend
Open a terminal:

```bash
cd backend
npm install
```

Copy `.env.example` to `.env` and enter your MySQL username/password.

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
- `GET /api/dashboard` – dashboard counts
- `GET /api/resources` – list resources
- `GET /api/bookings` – list bookings
- `POST /api/bookings` – create a booking
- `PATCH /api/bookings/:id/status` – approve or reject a booking

## Notes
- The sample users are for demonstration only.
- Booking creation uses the first sample student user. A login system can be added later.
- This is a local development project. Do not deploy it publicly with demo credentials.
