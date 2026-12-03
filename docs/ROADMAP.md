# Phased Development Roadmap

**Project:** DataStraw – Smart Roster Management System  
**Stack:** React + TypeScript + Vite + Tailwind + shadcn/ui + Lucide + Recharts (`frontend/`) | Node.js + Express + TypeScript + Zod + Prisma + PostgreSQL (`backend/`) | Pure TS Scheduling Engine (`backend/src/engine/`)  
**Testing:** Vitest, Supertest, Playwright | **Deployment:** Vercel + Render + Neon  
**Workflow Rule:** Complete one phase at a time (Understand -> Plan -> Develop -> Test -> Review & Sync Rules -> GitHub -> Wait for approval). Add dependencies only when needed by the active phase.

---

## Phase Ordering & Architecture Rationale

1. **Separated Frontend/Backend for Clean Boundaries & Hosting:** Having standalone `frontend/` (Vite -> Vercel) and `backend/` (Express + Prisma -> Render -> Neon) enforces clean API boundaries and matches Vercel + Render + Neon deployment natively.
2. **Engine Isolation (`backend/src/engine/`):** Keeping the deterministic scheduler and validator as pure TypeScript modules inside `backend/src/engine/` ensures zero coupling to React/Vite, Express HTTP handlers, or Prisma ORM queries.
3. **Incremental Dependency Adoption:** Only install libraries required by the active phase (e.g., Express + Prisma + Zod + Vitest + core Vite/React/Tailwind in Phase 2; Supertest + shadcn/ui + Lucide in Phase 3; Recharts in Phase 7; Playwright in Phase 10).
4. **Authoritative Validator in Phase 6:** Separating roster generation (Phase 5) from standalone validation (Phase 6) lets Phase 7 views, Phase 8 manual edits, and Phase 9 change handling share one single source of constraint truth.
5. **Minimal Fixtures Early, Full Dataset in Phase 10:** Minimal test fixtures support Phases 2–9 while Phase 10 delivers and stress-tests the full >=30 employee realistic dataset (~80/20 split) and full PDF verification.

---

## Phase Overview & Dependencies

| Phase | Title | Depends On | Key Dependencies Added | Status |
| :--- | :--- | :--- | :--- | :--- |
| **1** | Project Understanding, Repo Inspection, Rules & Planning | — | None | `DONE` |
| **2** | Project Scaffolding, Database Design & Core Data Models | Phase 1 | Express, TypeScript, Zod, Prisma, PostgreSQL driver, Vitest, Vite, React, Tailwind | `DONE` |
| **3** | Employee, Brand, Process, Pod & Assignment Management | Phase 2 | Supertest, shadcn/ui base, Lucide React | `PENDING` |
| **4** | Working Calendars, Availability, Weekly Offs, Holidays, Leaves & Comp-Offs | Phase 3 | None (reuse Zod/shadcn/Lucide) | `PENDING` |
| **5** | Deterministic Scheduling Engine & Monthly Roster Generation | Phase 4 | None (pure TypeScript engine + Vitest) | `PENDING` |
| **6** | Mandatory Constraint Validation & Conflict Detection Engine | Phase 5 | None (pure TypeScript validator + Supertest/Vitest) | `PENDING` |
| **7** | Multi-Level Roster Views (Company, Pod, Brand, Process, Employee) | Phase 6 | Recharts (coverage health & staffing charts) | `PENDING` |
| **8** | Manual Roster Editing & Real-Time Validation | Phase 6, 7 | None | `PENDING` |
| **9** | Handling Changes & Coverage Gap Resolution Workflows | Phase 6, 8 | None | `PENDING` |
| **10** | Full 30+ Sample Dataset, Edge-Case Testing & Requirement Audit | Phase 9 | Playwright (E2E suite) | `PENDING` |
| **11** | UI Polish, Deployment (Vercel/Render/Neon), Docs & Submission | Phase 10 | None | `PENDING` |

---

## Detailed Phase Breakdown

### Phase 1: Project Understanding, Repo Inspection, Rules & Planning (Current)
- **Goal:** Read all 7 pages of the assessment PDF, inspect the GitHub repo, create living Antigravity rules (`AGENTS.md`), map PDF requirements (`docs/REQUIREMENTS.md`), and align on stack, architecture, and open decisions.
- **Completion Criteria:** Rules and planning docs created and synced with approved stack; zero premature app code written; user approves Phase 2 start.

### Phase 2: Project Scaffolding, Database Design & Core Data Models
- **PDF Refs:** Sec. 2, 3.A, 3.B, 4, 5
- **Deliverables:**
  - Initialize Git repo linked to `origin` (`Smart-Roster-Management-System`), root `.gitignore`, `.env.example` templates (`backend/.env.example`, `frontend/.env.example`).
  - Scaffold `backend/` (Express + TypeScript + Zod + Prisma + Vitest + `/api/health`) and `frontend/` (React + Vite + TypeScript + Tailwind CSS shell).
  - Design and migrate PostgreSQL Prisma schema: `Pod`, `Employee`, `Brand`, `Process`, `BrandProcess`, `StaffingOverride`, `Assignment`, `PublicHoliday`, `LeaveOrCompOff`, `RosterRun`, `RosterEntry`, `RosterCoverage`, and `RosterConflict`.
- **Testing Criteria:** Clean Prisma migration on PostgreSQL, schema relation/constraint verification, backend health check test (`Vitest`), TypeScript build clean for both `backend/` and `frontend/`.

### Phase 3: Employee, Brand, Process, Pod & Assignment Management
- **PDF Refs:** Sec. 3.A (`REQ-A1`–`REQ-A5`)
- **Deliverables:**
  - REST APIs (`/api/pods`, `/api/employees`, `/api/brands`, `/api/processes`, `/api/assignments`) with Zod request validation and service-layer separation.
  - Install `supertest` (backend) and `shadcn/ui` + `lucide-react` (frontend).
  - Operations UI to list, search, create, edit, and delete Pods, Pod Leads, Employees, Brands, Processes, and Assignments without code changes.
- **Testing Criteria:** Supertest API integration tests for full CRUD & validation error cases; manual UI verification managing single-resource brands, split-process brands, shared-process brands, and multi-brand employees.

### Phase 4: Working Calendars, Availability, Weekly Offs, Holidays, Leaves & Comp-Offs
- **PDF Refs:** Sec. 3.B (`REQ-B1`–`REQ-B6`)
- **Deliverables:**
  - REST APIs & UI for Brand-Process operating calendars (`365_DAYS`, `DAILY_EXCEPT_HOLIDAYS`, `SUNDAYS_AND_HOLIDAYS_OFF`, custom weekdays, `defaultMinStaff`, day-of-week & specific-date min staffing overrides).
  - Public Holiday calendar CRUD.
  - Employee weekly-off pattern configuration (`FIXED_DAY`, `ROTATING`, `PREFERRED_DAY`, off days/week), shift compatibility/capacity settings, Planned Leaves, and Approved Comp-Offs.
- **Testing Criteria:** Vitest + Supertest tests proving brand/process operating calendars remain decoupled from employee working schedules, per-process rules within the same brand stay independent, and date overrides resolve cleanly.

### Phase 5: Deterministic Scheduling Engine & Monthly Roster Generation
- **PDF Refs:** Sec. 3.C (`REQ-C1`–`REQ-C4`)
- **Deliverables:**
  - Pure TypeScript solver in `backend/src/engine/generator.ts` accepting month (`YYYY-MM`) + normalized operational snapshot and returning daily employee assignments, statuses (`WORKING`, `WEEKLY_OFF`, `PUBLIC_HOLIDAY`, `PLANNED_LEAVE`, `COMP_OFF`), daily brand-process coverage ledger, and unsatisfied constraints.
  - Express endpoint (`POST /api/rosters/generate`) + service persisting `RosterRun`, `RosterEntry`, and `RosterCoverage`.
  - Frontend "Generate Monthly Roster" workflow with month picker and summary.
- **Testing Criteria:** Comprehensive Vitest suite covering 28/29/30/31-day months, 365-day vs. holiday-off vs. Sunday-off calendars, staggered weekly offs on shared processes, multi-brand employees, and mandatory coverage overriding preferences.

### Phase 6: Mandatory Constraint Validation & Conflict Detection Engine
- **PDF Refs:** Sec. 3.D (`REQ-D1`–`REQ-D6`)
- **Deliverables:**
  - Pure TypeScript validator in `backend/src/engine/validator.ts` detecting all hard errors (`UNCOVERED_PROCESS`, `UNDERSTAFFED_PROCESS`, `INCOMPATIBLE_SHIFT_OR_OVERLOAD`, `OFF_LEAVE_COVERAGE_CONFLICT`, `MULTI_BRAND_CASCADE_GAP`) and soft warnings (`PREFERENCE_OVERRIDDEN`, `ROTATION_WARNING`).
  - Persist/refresh `RosterConflict` records on generation and via `POST /api/rosters/:id/validate`.
  - Clear Conflict Diagnostics drawer/panel explaining exact dates, brand, process, affected employees, and what needs attention.
- **Testing Criteria:** Exhaustive Vitest + Supertest cases triggering every conflict type cleanly; confirmation that invalid rosters are never silently marked valid.

### Phase 7: Multi-Level Roster Views
- **PDF Refs:** Sec. 3.E (`REQ-E1`–`REQ-E5`)
- **Deliverables:**
  - Install `recharts` for daily coverage health & staffing vs. demand visualizations.
  - Five dedicated stakeholder views:
    1. **Company-wide view** (all pods/employees + daily coverage health KPIs/chart)
    2. **Pod-wise view** (grouped by pod & pod lead)
    3. **Brand-wise view** (assigned employees, per-process requirements, daily coverage status)
    4. **Process-wise view** (CS, ACC, NDR, Retention schedules & coverage across brands)
    5. **Employee-wise view** (monthly personal schedule: working days, weekly offs, holidays, leaves, comp-offs)
- **Testing Criteria:** API query parity tests + responsive UI checks across desktop and mobile viewports showing clear working/off/gap visibility.

### Phase 8: Manual Roster Editing & Real-Time Validation
- **PDF Refs:** Sec. 3.E (`REQ-E6`)
- **Deliverables:**
  - Interactive editing of employee daily roster cells and temporary/manual coverage assignments in roster views.
  - Preview validation endpoint (`POST /api/rosters/:id/preview-edit`) and live save validation powered by `backend/src/engine/validator.ts` showing exact newly created or resolved conflicts before/on commit.
- **Testing Criteria:** Supertest + UI tests confirming manual edit to Weekly Off on a critical brand triggers immediate conflict warning, while adding cover resolves the conflict cleanly.

### Phase 9: Handling Changes & Coverage Gap Resolution Workflows
- **PDF Refs:** Sec. 3.F (`REQ-F1`–`REQ-F3`)
- **Deliverables:**
  - Incremental change-impact endpoint & UI workflow for post-generation changes (new/updated leave, employee unavailability, brand min-staffing/calendar update) without rebuilding the whole roster manually.
  - Explicit handling & resolution helper for:
    - Single-resource brand unavailability -> flags affected processes & cross-brand impact, surfaces eligible idle/cross-trained employees or off-swap options.
    - Multi-employee brand unavailability -> evaluates remaining employees against `minStaff` and flags only actual deficit dates (or confirms coverage remains valid).
- **Testing Criteria:** Automated tests + walkthrough verifying both PDF Section 3.F scenarios accurately preserve unaffected roster entries.

### Phase 10: Full 30+ Sample Dataset, Edge-Case Testing & Requirement Audit
- **PDF Refs:** Sec. 4 (`REQ-S1`), all Core Requirements
- **Deliverables:**
  - Install Playwright (`frontend/` or root E2E suite).
  - Build deterministic realistic seed script (`>=30` employees across 4–5 pods, ~18–20 brands with ~80% single-resource and ~20% multi-employee split & shared processes, varied calendars, holidays, leaves, comp-offs, and pre-baked conflict/change scenarios) plus safe "Reset Demo Dataset" trigger.
  - Full Playwright E2E suite + regression pass + line-by-line audit against `docs/REQUIREMENTS.md`.
- **Testing Criteria:** All Vitest, Supertest, and Playwright tests pass 100%; verified ~80/20 team distribution and >=30 employees.

### Phase 11: UI Polish, Deployment (Vercel/Render/Neon), Docs & Submission
- **PDF Refs:** Sec. 7, 8, 9
- **Deliverables:**
  - UX/accessibility/loading/cold-start polish.
  - Provision Neon PostgreSQL, deploy Express backend to Render (with seeded sample data), deploy Vite React frontend to Vercel.
  - Complete `README.md` (setup instructions, `.env.example` guide, architecture diagram, explicit answers to all 8 "Tell Us How You Think" questions from PDF Section 8) and concise Approach Note.
- **Testing Criteria:** Live public Vercel URL verified end-to-end against Render + Neon; fresh local setup steps verified; full submission checklist complete.
