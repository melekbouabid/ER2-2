<<<<<<< HEAD
# 🔐 The Room — Escape Game
  <img alt="Frontend" src="es.jpg">


<!-- Drop your photo in the repo root named "the-room.png" (or update the path above) and it will show here, under the title. -->

Full-stack website for **The Room** escape game (Tunis): a React public site with online
booking, and a React admin dashboard backed by **Express + PostgreSQL**, packaged for
**Docker Compose**.

<p align="left">
  <img alt="Frontend" src="https://img.shields.io/badge/frontend-React-61DAFB?logo=react&logoColor=white">
  <img alt="Backend" src="https://img.shields.io/badge/backend-Express-000000?logo=express&logoColor=white">
  <img alt="Database" src="https://img.shields.io/badge/database-PostgreSQL-4169E1?logo=postgresql&logoColor=white">
  <img alt="Container" src="https://img.shields.io/badge/deploy-Docker%20Compose-2496ED?logo=docker&logoColor=white">
  <img alt="Auth" src="https://img.shields.io/badge/auth-JWT-000000?logo=jsonwebtokens&logoColor=white">
</p>

> This is the **repository root**. The actual application — frontend, backend, and its own
> detailed documentation — lives in [`escape - Copie/`](escape%20-%20Copie/README.md).

---

## 📑 Table of Contents

- [Overview](#-overview)
- [Features](#-features)
- [Tech Stack](#-tech-stack)
- [Repository Layout](#-repository-layout)
- [Prerequisites](#-prerequisites)
- [Quick Start (full stack)](#-quick-start-full-stack)
- [Services & Ports](#-services--ports)
- [Environment Variables](#-environment-variables)
- [Two Compose Setups](#-two-compose-setups)
- [Common Commands](#-common-commands)
- [Debugging in VS Code](#-debugging-in-vs-code)
- [Default Admin Access](#-default-admin-access)
- [Troubleshooting](#-troubleshooting)
- [Further Documentation](#-further-documentation)

---

## 🎯 Overview

The Room is an escape-game venue in Tunis. This project delivers its complete web
presence in one repository:

- A **public-facing site** where visitors browse rooms and book a session online.
- An **admin dashboard** for staff to manage rooms, bookings, availability, and content.
- A **REST API** (Express) persisting everything to **PostgreSQL**.

Everything runs together with a single `docker compose up`, and each part can also be
run in isolation for development or debugging.

---

## ✨ Features

**Public site (`front/` — user)**
- Browse escape rooms with descriptions, difficulty, capacity, and duration.
- Online booking flow with date/time slot selection.
- Booking rules enforced (availability, capacity, opening hours).
- Responsive layout for mobile and desktop.

**Admin dashboard (`front/` — admin)**
- Secure login (JWT-based authentication).
- Manage rooms (create / edit / disable).
- View, confirm, and manage bookings.
- Control availability and scheduling.

**Backend (`backend/`)**
- REST API built with Express.
- PostgreSQL data layer.
- JWT authentication and protected admin routes.
- Email notifications (booking confirmations).

> Adjust or extend this list to match the exact feature set in
> [`escape - Copie/README.md`](escape%20-%20Copie/README.md).

---

## 🧰 Tech Stack

| Layer            | Technology                                  |
| ---------------- | ------------------------------------------- |
| Public site      | React                                       |
| Admin dashboard  | React                                       |
| Shared code      | `shared/` (used by both front parts)        |
| API              | Node.js + Express                           |
| Database         | PostgreSQL                                  |
| Auth             | JWT                                         |
| Web server       | Nginx (admin/user containers)               |
| Orchestration    | Docker Compose                              |
| Debug tooling    | VS Code + Docker extension, Node `--inspect`|

---

## 📁 Repository Layout

```
├── escape - Copie/            # The application itself (see its README.md for full docs)
│   ├── front/                 #   React source (public site + admin dashboard)
│   ├── backend/               #   Express API + PostgreSQL
│   ├── admin/, user/          #   Docker build assets for the admin/user Nginx containers
│   ├── shared/                #   Code shared by both front parts
│   ├── docker-compose.yml     #   Full stack: db + api + user + admin
│   ├── .env.example           #   Template for required environment variables
│   ├── START_WEBSITE.txt      #   Default admin logins + non-Docker setup instructions
│   └── README.md              #   Full documentation (architecture, features, tests, deploy)
├── compose.yaml               # Minimal Docker Compose file (VS Code "Run/Debug Containers")
├── compose.debug.yaml         # Same, with Node inspector enabled (--inspect=0.0.0.0:9229)
└── .vscode/                   # Launch/task config wiring the debug compose file to VS Code
```

---

## ✅ Prerequisites

Make sure the following are installed before you start:

| Tool                     | Recommended version | Notes                                    |
| ------------------------ | ------------------- | ---------------------------------------- |
| Docker                   | 24+                 | Required for the full-stack quick start  |
| Docker Compose           | v2 (`docker compose`) | Bundled with recent Docker Desktop     |
| Node.js                  | 18+ LTS             | Only for non-Docker / local dev          |
| npm                      | 9+                  | Ships with Node.js                       |
| Git                      | any recent          | To clone the repository                  |

> For the containerized quick start you only need **Docker** and **Docker Compose** —
> Node/npm are needed only if you run the frontend or backend directly.

---

## 🚀 Quick Start (full stack)

```bash
cd "escape - Copie"

# 1. Create your environment file from the template and fill in real values
cp .env.example .env
#    → edit .env: database credentials, JWT_SECRET, email settings

# 2. Build and launch the full stack
docker compose up --build
```

Once the containers are healthy:

| Service         | URL                     |
| --------------- | ----------------------- |
| Public site     | http://localhost:8080   |
| Admin dashboard | http://localhost:8082   |
| API             | http://localhost:8081   |

To stop and remove the containers:

```bash
docker compose down
```

To also wipe the database volume (⚠️ destroys all data):

```bash
docker compose down -v
```

---

## 🌐 Services & Ports

| Container         | Purpose                        | Host port |
| ----------------- | ------------------------------ | --------- |
| `db`              | PostgreSQL database            | internal  |
| `api`             | Express REST API               | 8081      |
| `user`            | Public site (Nginx)            | 8080      |
| `admin`           | Admin dashboard (Nginx)        | 8082      |
| `theroombackend`* | Backend-only debug image       | 3000      |

\* Built by the root `compose.yaml` / `compose.debug.yaml`, **not** by the full stack.
See [Two Compose Setups](#-two-compose-setups).

---

## 🔑 Environment Variables

Copy `escape - Copie/.env.example` to `escape - Copie/.env` and fill in real values.
Typical variables include:

| Variable          | Description                                    | Example                     |
| ----------------- | ---------------------------------------------- | --------------------------- |
| `POSTGRES_USER`   | Database username                              | `theroom`                   |
| `POSTGRES_PASSWORD` | Database password                            | `change-me`                 |
| `POSTGRES_DB`     | Database name                                  | `theroom`                   |
| `DATABASE_URL`    | Full connection string used by the API         | `postgres://…`              |
| `JWT_SECRET`      | Secret used to sign admin auth tokens          | `a-long-random-string`      |
| `EMAIL_HOST`      | SMTP host for booking emails                   | `smtp.example.com`          |
| `EMAIL_USER`      | SMTP username                                  | `bookings@theroom.tn`       |
| `EMAIL_PASSWORD`  | SMTP password / app password                   | `change-me`                 |

> ⚠️ **Never commit your real `.env`.** Keep secrets out of version control and rotate
> `JWT_SECRET` and any leaked credentials. Confirm the authoritative variable list in
> `escape - Copie/.env.example`.

---

## 🧩 Two Compose Setups

This repo intentionally has **two** Compose configurations for different jobs:

| File                          | Location          | What it runs                                  | Use it for                                      |
| ----------------------------- | ----------------- | --------------------------------------------- | ----------------------------------------------- |
| `docker-compose.yml`          | `escape - Copie/` | **Full stack**: db + api + user + admin       | Running the real application                     |
| `compose.yaml`                | repo root         | **Backend only** (`theroombackend`, port 3000) | Quick container run from VS Code                 |
| `compose.debug.yaml`          | repo root         | Backend only, with Node inspector enabled      | Attaching a debugger (`--inspect=0.0.0.0:9229`)  |

**Rule of thumb:** for anything user-facing, use `docker-compose.yml` inside
`escape - Copie/`. The root compose files exist purely for fast, isolated backend
debugging via VS Code's Docker extension.

---

## 🛠 Common Commands

Run these from inside `escape - Copie/` unless noted otherwise.

```bash
# Start the full stack (rebuild images)
docker compose up --build

# Start in the background (detached)
docker compose up -d --build

# Follow logs for all services
docker compose logs -f

# Follow logs for a single service
docker compose logs -f api

# Restart one service
docker compose restart api

# Open a shell inside a running container
docker compose exec api sh

# Stop everything
docker compose down
```

Backend-only debug run (from the **repo root**):

```bash
docker compose -f compose.debug.yaml up --build
# Node inspector is exposed on 0.0.0.0:9229
```

---

## 🐞 Debugging in VS Code

The `.vscode/` folder wires `compose.debug.yaml` into VS Code's launch/task config so you
can build and attach to the backend container with the Node inspector.

1. Install the **Docker** extension in VS Code.
2. Use the provided **Run/Debug Containers** task, or run
   `docker compose -f compose.debug.yaml up --build` from the root.
3. Attach the debugger to `localhost:9229`.

---

## 👤 Default Admin Access

Default admin logins and full **non-Docker** setup instructions live in
[`escape - Copie/START_WEBSITE.txt`](escape%20-%20Copie/START_WEBSITE.txt).

> 🔒 Change the default admin credentials before deploying to any public environment.

---

## 🔧 Troubleshooting

| Symptom                                   | Likely cause / fix                                                        |
| ----------------------------------------- | ------------------------------------------------------------------------- |
| `port is already allocated`               | Another process uses 8080/8081/8082 — stop it or change the host port.    |
| API can't connect to the database         | Check `DATABASE_URL` / `POSTGRES_*` in `.env`; ensure the `db` container is healthy. |
| Admin login fails immediately             | Verify `JWT_SECRET` is set and consistent; confirm credentials in `START_WEBSITE.txt`. |
| Booking emails never arrive               | Check `EMAIL_*` SMTP settings; some providers require an app password.    |
| Changes not showing after edits           | Rebuild images: `docker compose up --build` (or `down` then `up`).        |
| Fresh database needed                     | `docker compose down -v` to drop the volume, then `up --build`.           |

---

## 📚 Further Documentation

For everything else — **architecture, tech stack, features, booking rules, tests, and
deployment** — see the full documentation:

➡️ **[`escape - Copie/README.md`](escape%20-%20Copie/README.md)**

---

<p align="center"><sub>The Room — Escape Game · Tunis 🇹🇳</sub></p>
=======
# The Room — Escape Game

Full-stack website for The Room escape game (Tunis): a React public site with online
booking, and a React admin dashboard backed by Express + PostgreSQL.

## Docker Architecture

```text
browser -> user container (Nginx)  -> /api -> api container (Express) -> db container (PostgreSQL)
browser -> admin container (Nginx) -> /api -> api container (Express) -> db container (PostgreSQL)
```

- `user` and `admin` are independent front containers, each serving its own entry page.
- `api` is the shared REST API service.
- `db` is the shared PostgreSQL service with a named volume for persistence.

## Docker Launch

```bash
docker compose up --build
```

- User site: `http://localhost:8080`
- Admin dashboard: `http://localhost:8082`
- API: `http://localhost:8081`

The compose file reads variables from `.env` at the repository root. Copy `.env.example`
to `.env`, then adjust ports, database credentials, and secrets as needed. The user and
admin containers talk to the API through the Docker service name `api`, not through
`localhost`.

## Project Structure

```
├── front/                  # React source workspace shared by the user and admin builds
│   ├── index.html          # User entry point
│   ├── admin.html          # Admin entry point
│   ├── src/
│   │   ├── pages/          # User pages
│   │   ├── components/     # User UI components
│   │   ├── contexts/       # User app context
│   │   ├── lib/            # Shared front logic
│   │   └── admin/          # Admin app, API client, store, exports
│   ├── public/             # Static assets
│   └── vite.config.js      # Dev server (port 5173) + /api proxy → API
├── backend/                # Express API server and PostgreSQL access
│   ├── server.js           # REST API, auth, SSE, jobs
│   ├── tests/              # Integration and load tests
│   ├── tools/              # Utility scripts
│   └── .env.example        # Backend env template
├── admin/                  # Docker build assets for the admin container
├── user/                   # Docker build assets for the user container
├── shared/                 # Shared code reused by both front parts
├── docker-compose.yml      # User + admin + API + DB orchestration
├── .env.example            # Root compose env template
└── package.json            # Root helper scripts
```

## Tech Stack

- **Frontend**: React 19, Vite, plain CSS (custom design system), FR/EN i18n
- **Backend**: Node.js, Express 4, PostgreSQL (`pg`), JWT auth, bcryptjs, nodemailer, helmet
- **Realtime**: Server-Sent Events (new reservations, status changes, catalog updates)

## Getting Started

Requirements for local non-Docker development: Node.js 18+, PostgreSQL running on the
port configured in `backend/.env`.

```bash
# 1. Install dependencies (both folders)
npm run install:all

# 2. Configure the backend
#    Copy backend/.env.example to backend/.env and fill in your values.

# 3. Development — two terminals:
npm run dev:backend    # Express API on http://localhost:8081
npm run dev:front      # React site on http://localhost:5173 (proxies /api)

# 4. Production:
npm run build          # Builds the front workspace for user + admin entry points
npm start              # Express serves the API and, outside Docker, can also serve the built front
```

For Dockerized deployment, prefer:

```bash
docker compose up --build
```

- Public site: `http://localhost:5173` (dev) or `http://localhost:8081` (production)
- Admin dashboard: `/admin` (or `/admin.html`) on either server
- Health check: `GET /api/health` → `{ status, db, uptime, scenarios }`

All tables are created (and migrated) automatically on first server start; the scenario
catalog and two default admin accounts are seeded (see `START_WEBSITE.txt`). Change the
default passwords before deploying.

## Features

**Public site** — cinematic home page (flashlight effect, ambient audio, animated CTA),
scenario pages with video, date/time-slot booking grid (past slots hidden, after-midnight
slots handled as the night of the selected day), 3-step reservation form with
multi-country phone selector (+216 strict rules, 17 countries), centered confirmations,
pricing by team size, FR/EN switch, Google Maps.

**Booking rules** (enforced on the frontend AND the backend):
- Online booking requires ≥ 90 minutes of lead time (below that, the site says to call).
- Scenarios sharing a room (“story”, e.g. Saw 1 & 2) block each other’s slot.
- Conflict check + insert are atomic (PostgreSQL advisory lock) — no double booking
  even for simultaneous clicks.
- Expired reservations are purged automatically (server job + UI filters).

**Admin dashboard (React, white theme)** — JWT login, roles (SUPER_ADMIN / ADMIN),
admin accounts stored in PostgreSQL (bcrypt, managed from the UI — no passwords in the
browser), reservations table (call alert 📞 under 90 min, status change with refusal
reason → automatic email to the client), manual reservation creation, **scenario catalog
stored in PostgreSQL** (edits are visible to every visitor on every device) with a slot
generator (first session / last session / interval), date-range overrides, notifications
(mark-all-read persisted, per-item delete, **monthly Excel export by email then
auto-cleanup**), weekly-planning **Excel export**, PDF export, live SSE updates.

## Tests

```bash
cd backend
npm test               # 14 integration tests against the running server
npm run test:load      # 60 simultaneous users (USERS=200 to push harder)
npm run email:test     # Sends a sample monthly export to the configured address
```

## Deploying

1. Set real values in `.env` at the repository root for Compose, and in `backend/.env`
  if you run the API outside Docker. Keep `JWT_SECRET`, DB credentials, and Gmail app-
  password values out of git.
2. Change the default admin passwords (admin UI → Gérer les admins).
3. `docker compose up --build` for the containerized stack, or `npm run build` then
  `npm start` for local source-mode development.
4. Verify: `npm test`, then `BASE_URL=https://yoursite.com npm run test:load`.
>>>>>>> 8056718 ( add readme.md)
 
## ?? Contributeurs 
 
- **Melek Bouabid** - [@melekbouabid](https://github.com/melekbouabid) 
- **Mohamed Raed Bouhali** - [@mohamedraedbouhali](https://github.com/mohamedraedbouhali) 
