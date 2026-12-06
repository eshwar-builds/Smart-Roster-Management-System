# Smart Roster Management System

A full-stack operational scheduling and roster management system built for the **DataStraw Tech Internship Assessment**.

## Overview

This system helps an operations manager plan, generate, validate, and manage monthly rosters across multiple D2C brands, operational pods, pod leads, and processes (`CS`, `ACC`, `NDR`, `Retention`, and custom brand workflows).

## Technology Stack

- **Frontend (`frontend/`):** React (JavaScript JSX), Vite, Tailwind CSS, Lucide React, Recharts
- **Backend (`backend/`):** Node.js, Express (JavaScript ESM), REST APIs, Zod
- **Database:** PostgreSQL with Prisma ORM (Neon)
- **Scheduling Logic (`backend/src/engine/`):** Pure, deterministic rule-based JavaScript scheduling & conflict-validation engine
- **Testing:** Vitest, Supertest, Playwright E2E

## Local Setup

1. **Backend:**
   ```bash
   cd backend
   cp .env.example .env
   # Add your Neon PostgreSQL direct connection string to DATABASE_URL in backend/.env
   npm install
   npx prisma migrate deploy
   npm run dev
   ```
2. **Frontend:**
   ```bash
   cd frontend
   cp .env.example .env
   npm install
   npm run dev
   ```
3. **Run Tests:**
   ```bash
   cd backend
   npm test
   ```

## Project Documentation & Status

- [Project Rules (`AGENTS.md`)](AGENTS.md)
- [Requirements Mapping (`docs/REQUIREMENTS.md`)](docs/REQUIREMENTS.md)
- [Phased Roadmap (`docs/ROADMAP.md`)](docs/ROADMAP.md)

| Phase | Scope | Status |
| :--- | :--- | :--- |
| Phase 1 | Project understanding, repo setup, rules & roadmap | Done |
| Phase 2 | Project scaffolding, Express/Vite shells & Neon PostgreSQL schema | Done |
| Phase 3 | Pods, Pod Leads, Employees, Shifts, Processes, Brands & Assignments | Done |
| Phase 4 | Working calendars, weekly offs, holidays, leaves & comp-offs | Done |
| Phase 5 | Deterministic scheduling engine & monthly roster generation | Done |
| Phase 6 | Mandatory constraint validation & conflict detection engine | Done |
| Phase 7 | Multi-level roster views (Company, Pod, Brand, Process, Employee) | Done |
| Phase 8 | Manual roster editing & real-time validation | Done |
| Phase 9 | Handling changes & coverage gap resolution workflows | Done |
| Phase 10 | Full 30+ sample dataset, edge-case testing & requirement audit | Done |
| Phase 11 | UI polish, deployment (Vercel/Render/Neon), docs & submission | Next |
