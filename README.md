# TaskPulse — Task & Real-Time Time Tracking App

A full-stack productivity workspace built with **Next.js**, **Node.js**, **Express.js**, and **PostgreSQL**. Users can capture tasks in natural language (with AI-powered title and description structuring), track time in real time across tasks, manage manual session logs, and inspect timezone-aware daily and weekly productivity summaries.

---

## Live Demo & Test Credentials

- :white_check_mark: **Live Demo App (Vercel):** https://task-and-time-tracking-app-livid.vercel.app
- :white_check_mark: **Live Backend API (Render):** https://task-and-time-tracking-app-1p87.onrender.com/api/health
- :white_check_mark: **Working Auth / Seeded Test Credentials:**
  - **Email:** `demo@taskpulse.app`
  - **Password:** `DemoPass123!`
  - *(Or click **Try Demo Account** on the login page, or register a fresh account on `/signup`.)*
- **Local Development URLs:**
  - Frontend: `http://localhost:3000`
  - Backend API: `http://localhost:4000/api`

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| **Frontend** | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, Lucide Icons |
| **Backend** | Node.js, Express.js, TypeScript, Zod validation, `bcryptjs`, JWT (`httpOnly` cookies + `Bearer` token), Helmet, CORS |
| **Database** | PostgreSQL 18 (`pg` connection pool, SQL migrations, partial unique index for active timers) |
| **AI Task Enhancement** | Optional Google Gemini (`GEMINI_API_KEY`) or OpenAI (`OPENAI_API_KEY`) with built-in smart NLP parser fallback |
| **Testing** | Vitest + Supertest API integration tests against PostgreSQL |

---

## Core Features

1. **Authentication & Data Isolation**
   - Sign up, log in, and log out securely with `bcryptjs` password hashing and JWT tokens (`httpOnly` cookie + `Authorization: Bearer` support).
   - Server-side `revoked_tokens` table ensures logged-out tokens are invalidated immediately.
   - Every task, time log, and summary endpoint enforces strict user ownership checks (`401` / `403` / `404`).

2. **Natural Language Task Management**
   - Type informal tasks like `"follow up with designer"` and click **AI Enhance** (or **Smart Add**) to generate a structured title and actionable description (`"Follow up with UI Designer"` / `"Send a Slack message to confirm wireframe and design asset delivery status."`).
   - Full CRUD: view, search, filter by status (`Pending`, `In Progress`, `Completed`), edit title/description/status/reminder, and delete tasks.

3. **Real-Time Time Tracking**
   - One-click **Start** and **Stop** per task with a sticky live elapsed timer (`HH:MM:SS`) synced to PostgreSQL `start_time`.
   - Enforced single active timer per user at the database level (`idx_one_active_timer_per_user`); starting a timer on another task atomically stops the running session and starts the new one.
   - Dedicated **Time Logs** page displaying total time tracked per task, session counts, manual entry creation, log editing, and deletion.

4. **Daily & Weekly Productivity Summary (Bonus Charts & Reminders)**
   - **Daily Summary (`/summary`)** aligned to the browser's local IANA timezone (`Intl.DateTimeFormat().resolvedOptions().timeZone`):
     - Tasks worked on today
     - Total time tracked today (including live running sessions)
     - Completed tasks (highlighting completed today)
     - Remaining `In Progress` and `Pending` tasks with quick Start/Done actions
   - **Bonus:** 7-Day Focus Trend bar chart, Weekly Time by Task breakdown, and upcoming/overdue task reminders.

---

## Project Structure

```text
Task and Time Tracking App/
├── backend/
│   ├── src/
│   │   ├── config/env.ts            # Zod-validated environment variables
│   │   ├── controllers/             # Auth, Task, TimeLog, Summary controllers
│   │   ├── db/
│   │   │   ├── migrations/001_init.sql
│   │   │   ├── migrate.ts           # Idempotent migration runner
│   │   │   ├── pool.ts              # PostgreSQL pool + transaction helper
│   │   │   └── seed.ts              # Demo user & sample productivity data
│   │   ├── middleware/              # JWT auth, Zod validation, error mapping
│   │   ├── routes/                  # Modular Express routers
│   │   ├── services/                # Business logic + AI/NLP enhancement
│   │   ├── utils/                   # AppError, asyncHandler, JWT helpers
│   │   ├── validators/              # Zod request schemas
│   │   ├── app.ts
│   │   └── server.ts
│   ├── tests/api.test.ts            # Supertest integration tests
│   ├── Dockerfile
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── app/                     # Next.js App Router pages (/, /login, /signup, /dashboard, /time-logs, /summary)
│   │   ├── components/              # TaskComposer, TaskCard, ActiveTimerBanner, Charts, Modals
│   │   ├── hooks/                   # AuthProvider & live elapsed timer hook
│   │   ├── lib/                     # Typed API client & timezone/duration formatters
│   │   └── types/
│   ├── Dockerfile
│   └── package.json
├── docker-compose.yml
├── render.yaml
└── README.md
```

---

## Local Development Setup

### Prerequisites

- Node.js `>= 20` (tested on `v22.19.0`)
- PostgreSQL `>= 15` (tested on PostgreSQL 18)

### 1. Create Databases

```sql
CREATE DATABASE task_time_tracker;
CREATE DATABASE task_time_tracker_test;
```

### 2. Configure & Start the Backend

```bash
cd backend
cp .env.example .env
# Update DATABASE_URL / TEST_DATABASE_URL / JWT_SECRET if needed
# Optionally set GEMINI_API_KEY or OPENAI_API_KEY for LLM-powered task structuring

npm install
npm run db:migrate
npm run db:seed
npm run dev
```

The API starts at `http://localhost:4000` (health check: `GET http://localhost:4000/api/health`).

### 3. Configure & Start the Frontend

```bash
cd frontend
cp .env.example .env.local
# Ensure NEXT_PUBLIC_API_URL=http://localhost:4000/api

npm install
npm run dev
```

Open `http://localhost:3000` in your browser. Click **Try Demo Account (`demo@taskpulse.app`)** on `/login` or register a new account on `/signup`.

### 4. Run Backend Integration Tests

```bash
cd backend
npm test
```

---

## API Overview

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | API & PostgreSQL health check |
| `POST` | `/api/auth/signup` | Register user account |
| `POST` | `/api/auth/login` | Log in and receive JWT cookie + token |
| `POST` | `/api/auth/logout` | Revoke JWT and clear auth cookie |
| `GET` | `/api/auth/me` | Fetch authenticated user profile |
| `POST` | `/api/tasks/enhance` | Generate AI/NLP title & description suggestion |
| `GET` | `/api/tasks` | List user's tasks with tracked totals & active timer |
| `POST` | `/api/tasks` | Create task (supports `rawInput` + `autoEnhance`) |
| `PATCH` | `/api/tasks/:id` | Update title, description, status, or reminder |
| `DELETE` | `/api/tasks/:id` | Delete task and its time logs |
| `GET` | `/api/time-logs` | List time logs + per-task duration summary |
| `GET` | `/api/time-logs/active` | Get currently running timer session |
| `POST` | `/api/time-logs/start` | Start tracking time for a task |
| `POST` | `/api/time-logs/stop` | Stop running timer and record duration |
| `POST` | `/api/time-logs` | Create manual time log entry |
| `PATCH` | `/api/time-logs/:id` | Edit time log timestamps or notes |
| `DELETE` | `/api/time-logs/:id` | Delete time log entry |
| `GET` | `/api/summary/daily` | Current day summary (`?date=YYYY-MM-DD&tz=...`) |
| `GET` | `/api/summary/weekly` | 7-day productivity summary & top tasks |

---

## Deployment

### Option A: Render Blueprint (`render.yaml`)

1. Push this repository to GitHub.
2. In Render, choose **New + -> Blueprint** and select your repository.
3. Render provisions PostgreSQL (`taskpulse-db`), the Express API (`taskpulse-api`), and the Next.js app (`taskpulse-web`).
4. Set `CORS_ORIGIN` on `taskpulse-api` to your frontend URL and `NEXT_PUBLIC_API_URL` on `taskpulse-web` to `https://<your-api-domain>/api`.

### Option B: Vercel (Frontend) + Render/Railway (Backend & Postgres)

1. Deploy `backend/` on Render/Railway with `DATABASE_URL`, `JWT_SECRET`, `NODE_ENV=production`, and `CORS_ORIGIN=https://<your-vercel-app>.vercel.app`.
2. Deploy `frontend/` on Vercel (set Root Directory to `frontend`) with `NEXT_PUBLIC_API_URL=https://<your-api-domain>/api`.

### Option C: Docker Compose

```bash
docker compose up --build
```
