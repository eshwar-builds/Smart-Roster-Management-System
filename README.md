# Smart Roster Management System

A full-stack operational scheduling and roster management system built for the **DataStraw Tech Internship Assessment**.

## Overview

This system helps an operations manager plan, generate, validate, and manage monthly rosters across multiple D2C brands, operational pods, pod leads, and processes (`CS`, `ACC`, `NDR`, `Retention`, and custom brand workflows).

## Technology Stack

- **Frontend (`frontend/`):** React, TypeScript, Vite, Tailwind CSS *(plus shadcn/ui, Lucide React, and Recharts in upcoming UI phases)*
- **Backend (`backend/`):** Node.js, Express, TypeScript, REST APIs, Zod
- **Database:** PostgreSQL with Prisma ORM (Neon)
- **Scheduling Logic (`backend/src/engine/`):** Pure, deterministic rule-based scheduling & conflict-validation engine
- **Testing:** Vitest *(plus Supertest and Playwright in upcoming phases)*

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

## Project Documentation & Status

- [Project Rules (`AGENTS.md`)](AGENTS.md)
- [Requirements Mapping (`docs/REQUIREMENTS.md`)](docs/REQUIREMENTS.md)
- [Phased Roadmap (`docs/ROADMAP.md`)](docs/ROADMAP.md)

| Phase | Scope | Status |
| :--- | :--- | :--- |
| Phase 1 | Project understanding, repo setup, rules & roadmap | Done |
| Phase 2 | Project scaffolding, Express/Vite shells & Neon PostgreSQL schema | Done |
| Phase 3 | Employees, Pods, Pod Leads, Brands, Processes & Assignments | Next |
