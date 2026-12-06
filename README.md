# Smart Roster Management System

A full-stack operational scheduling and roster management system built for the **DataStraw Tech Internship Assessment**. It helps an operations manager plan, generate, validate, edit, and adapt monthly rosters across multiple D2C brands, processes, and operational pods without treating client coverage like a flat spreadsheet.

- **Live Application (Vercel):** https://smart-roster-management-system-murex.vercel.app
- **Live Backend API (Render):** https://smart-roster-management-system-i2uj.onrender.com/api/health
- **GitHub Repository:** https://github.com/eshwar-builds/Smart-Roster-Management-System

> *(Note: The Render backend runs on the free tier and sleeps after ~15 minutes of inactivity; the first load can take ~30–50 seconds while the server and Neon PostgreSQL compute wake up.)*

---

## Live Architecture & Technology Stack

- **Frontend (`frontend/`):** React 19 (JavaScript `.jsx`), Vite 8, Tailwind CSS v4, Lucide React, Recharts — deployed on **Vercel** (`frontend/vercel.json`)
- **Backend (`backend/`):** Node.js, Express 5 (JavaScript ESM `.js`), Zod v4 validation, Prisma 6 ORM — deployed on **Render** (`render.yaml`)
- **Database:** PostgreSQL hosted on **Neon** (`backend/prisma/schema.prisma`)
- **Pure Scheduling & Validation Engine (`backend/src/engine/`):** Deterministic, framework-free JavaScript modules (`calendar.js`, `generator.js`, `validator.js`, `views.js`, `editor.js`, `changes.js`) with zero Express, Prisma, or React coupling
- **Verification:** Vitest + Supertest (`9` test files, `33` backend tests) and Playwright Chromium E2E (`3` full desktop + mobile flows)

```text
  [Vercel: React + Vite UI]
             │ HTTPS / REST JSON (VITE_API_URL)
             ▼
  [Render: Express 5 API + Zod] ──► [Pure JS Engine: backend/src/engine/]
             │ Prisma 6 ORM
             ▼
  [Neon PostgreSQL Database]
```

---

## Approach Note

The core challenge in multi-brand CX operations is that **brand operating calendars** (e.g., 365-day `CS` vs. Sunday-off `NDR` inside the same brand) and **employee working rules** (weekly offs, approved leaves, comp-offs, active dates, and shift compatibility) are fundamentally independent entities connected by flexible `Employee <-> BrandProcess` allocations.

Instead of hardcoding single-staff assumptions or allowing silent invalid schedules, the backend isolates scheduling (`generator.js`), authoritative validation (`validator.js`), manual diff preview (`editor.js`), and mid-month impact simulation (`changes.js`) into pure deterministic functions. Hard constraints (operating requirements, shift overlaps, approved leaves/comp-offs, active start/stop dates, and Fixed weekly offs) always outrank soft preferences (Preferred target off days and consecutive-day streaks). Whenever a 365-day single-resource brand takes a mandatory off or an employee becomes unavailable mid-month, the system explicitly flags the gap (`ERROR`), blocks clean publishing until resolved, preserves unaffected team schedules, and ranks eligible backup candidates (`Trained Backup`, `Bench / Free Today`, `Compatible Shift`, `Flexible Off Swap`) for one-click review.

---

## Preloaded Sample Dataset (`backend/prisma/sampleDataset.json`)

- **32 Employees** (`30` active, `2` inactive / mid-month inactive edge cases) organized across **5 Operational Pods** (`Pod Alpha` through `Pod Epsilon`) with **5 Pod Leads** (`EMP-001`–`EMP-004`, `EMP-006`)
- **12 D2C Brands** (`35` configured Brand Processes across `6` Processes and `14` Shift definitions):
  - **9 Single-Resource Brands (75%)**: one dedicated employee handles all processes assigned to that brand
  - **3 Multi-Employee Brands (25%)**: `UrbanThread` (`3` workers split by process), `GlowSkin` (`4` workers with shared `CS`), and `VoltGear` (`6` workers with shared `CS` & `WAR` and Saturday `minStaff` override)
  - **2 Multi-Brand Employees** (`EMP-003`, `EMP-004`), demonstrating cross-account cascade gaps when one worker takes leave
- **Diverse Operating Rules**: `ALWAYS_365`, `DAILY_EXCEPT_HOLIDAYS`, `SUNDAYS_AND_HOLIDAYS_OFF`, `CUSTOM_WEEKDAYS`, plus `4` peak-day staffing overrides, `5` public holidays, and `7` leaves / approved comp-offs

---

## Local Setup Instructions

### Prerequisites
- Node.js 20+ and npm
- A PostgreSQL database (such as a free **Neon** database at `neon.tech`)

### 1. Backend Setup
```bash
cd backend
cp .env.example .env
# Edit backend/.env and paste your PostgreSQL URL into DATABASE_URL
npm install
npx prisma generate
npx prisma migrate deploy
npm run prisma:seed
npm run dev
```
> **Seed Safety:** `npm run prisma:seed` safely skips seeding if employees already exist. Use `npm run prisma:reset-demo` only when intentionally resetting demo data.

### 2. Frontend Setup
```bash
cd frontend
cp .env.example .env
# Keep VITE_API_URL=http://localhost:4000 for local development
npm install
npm run dev
```
Open `http://localhost:5173`. Monthly Roster loads directly as the home workspace.

### 3. Run Automated Tests
```bash
# Backend unit + API integration suite (Vitest + Supertest)
cd backend
npm test

# Frontend production build + Playwright Chromium E2E suite (requires local dev servers running)
cd ../frontend
npm run build
npm run test:e2e
```

---

## Free Cloud Deployment Guide (Neon + Render + Vercel)

1. **PostgreSQL (`Neon`):** Keep your hosted Neon database running (`DATABASE_URL` copied from Neon dashboard) and verify schema + demo seed via `npx prisma migrate deploy && npm run prisma:seed`.
2. **Backend API (`Render` Web Service using `render.yaml`):**
   - Root Directory: `backend`
   - Build Command: `npm install && npm run prisma:generate`
   - Start Command: `npx prisma migrate deploy && npm run prisma:seed && npm start`
   - Environment Variables: `DATABASE_URL` (your Neon URL) and `FRONTEND_URL` (your Vercel URL, trailing slashes stripped automatically)
3. **Frontend App (`Vercel` Project using `frontend/vercel.json`):**
   - Framework Preset: `Vite` | Root Directory: `frontend`
   - Build Command: `npm run build` | Output Directory: `dist`
   - Environment Variable: `VITE_API_URL` = your live Render URL (`https://<your-backend>.onrender.com`)

> Note: On Render's free tier, idle services sleep after ~15 minutes of inactivity and take ~30–50 seconds to wake on the first request. `App.jsx` automatically retries with a clear wake-up status notice.

---

## Tell Us How You Think (Assessment Q&A — PDF Section 8)

### 1. How did you model employees, brands, processes, pods, and their relationships?
I modeled the domain relationally in PostgreSQL/Prisma (`backend/prisma/schema.prisma`) around **separation of responsibilities**:
- **Organization Layer (`Pod` <-> `Employee`):** Each `Employee` belongs optionally to one `Pod`, and a `Pod` designates one `Employee` as `podLead`. Assigning or removing a `podLeadId` automatically keeps `Employee.role` (`POD_LEAD` vs. `AGENT`) synchronized so organizational ownership never drifts.
- **Client & Operations Layer (`Brand` -> `BrandProcess` <- `Process`, `Shift`, `StaffingOverride`):** Instead of putting schedule rules on a `Brand`, operating rules (`calendarType`, `operatingWeekdays`, `obeysPublicHolidays`, `defaultMinStaff`, optional default `Shift`, and weekday/date `StaffingOverride` records) live on the `(Brand, Process)` junction (`BrandProcess`). That lets `CS` run 365 days while `NDR` on the exact same brand closes on Sundays and holidays.
- **Resource Allocation Layer (`Assignment`):** `Assignment` is a flexible many-to-many link between `Employee` and `BrandProcess` with optional `shiftId` override, `assignmentRole` (`PRIMARY`, `SHARED`, `BACKUP`), and optional `startDate`/`endDate`. Single-resource brands simply link one employee to all of a brand's `BrandProcess` rows, while multi-employee brands link different employees across split or shared processes—or one employee across multiple brands.

### 2. How does your system generate a roster and determine whether it satisfies the required constraints?
Generation and verification are split into two distinct deterministic stages in `backend/src/engine/`:
1. **Multi-Pass Deterministic Generator (`generator.js`):**
   - Evaluates every `(BrandProcess, Date)` operating status and required headcount using `evaluateBrandProcessDay()` (`calendar.js`).
   - Locks mandatory non-working states first (`inactiveFrom` unavailability, approved `PLANNED_LEAVE` / `APPROVED_COMP_OFF` / `UNAVAILABLE`, and `PUBLIC_HOLIDAY` where an employee's processes are closed).
   - Places weekly offs in strict priority order: **Fixed** weekly off weekdays first -> **Preferred (Flexible Target)** weekdays placed on days with the lowest brand coverage pain (shifting soft targets to keep critical coverage intact) -> **Rotating** offs staggered evenly across teammates sharing processes -> **Work-streak guard** ensuring `maxConsecutiveWorkDays` is respected unless prevented by hard locks.
2. **Independent Authoritative Validator (`validator.js`):**
   - Evaluates the resulting `(Employee, Date)` entries independently of how they were created (working equally for generated plans, live snapshots, manual edits, and simulated changes).
   - Cross-checks every operating `BrandProcess` date (`UNCOVERED_PROCESS`, `UNDERSTAFFED_PROCESS`), every employee's shift windows (`INCOMPATIBLE_SHIFT`), leave/off conflicts (`OFF_LEAVE_CONFLICT`), cross-account cascades (`MULTI_BRAND_CASCADE`), and soft rule violations (`PREFERENCE_OVERRIDDEN`, `CONSECUTIVE_DAYS_EXCEEDED`).
   - Computes `isPublishable = (errorCount === 0)`: rosters with `WARNING` notices can publish cleanly, while any `ERROR` keeps status at `HAS_CONFLICTS` and blocks `/publish` with HTTP `409`.

### 3. How did you handle the difference between single-resource brands and brands with multiple employees?
Rather than maintaining a hardcoded flag or separate scheduling branch per brand type, the system derives each brand's team topology (`SINGLE_RESOURCE`, `MULTI_EMPLOYEE_SPLIT`, `MULTI_EMPLOYEE_SHARED`, or `UNASSIGNED`) dynamically from its active `Assignment` links:
- **Single-Resource Brands:** One employee shares multiple `BrandProcess` assignments for the same brand—typically bundled under the same shift window (or flexible daily shift), which `calendar.js` recognizes as valid single-worker bundling rather than a shift conflict. When that person takes a weekly off or leave on an operating day, `generator.js` rotates/shifts flexible offs where possible, and flags any remaining uncovered operating day immediately as an explicit gap instead of silently working the employee 31 days straight.
- **Multi-Employee Brands:** When processes are split or shared across 2+ workers, `generator.js` scores candidate weekly-off days by daily staffing margin across teammates (`deficitRisk`), automatically staggering rotating/flexible offs so `minStaff` remains satisfied without manual tweaking.

### 4. What happens when an employee manages all processes for a brand but is unavailable on a required working day?
- During **initial generation** or when **applying a sudden leave/absence** via `/api/rosters/:id/apply-change`, `validator.js` evaluates each affected `BrandProcess` on that date, sees `assignedStaff === 0 < requiredStaff`, and emits explicit `UNCOVERED_PROCESS` and `OFF_LEAVE_CONFLICT` errors (plus `MULTI_BRAND_CASCADE` if the worker also handles another client account).
- In **Mid-Month Changes** and **Conflicts & Resolution**, every affected slot is surfaced in `deficitSlots` with **`isSingleResourceBrand: true`**.
- Right beside the conflict, `findCoverCandidatesForSlot()` (`changes.js`) evaluates every active teammate in the company across 4 ranked tiers without violating leaves, Fixed offs, or overlapping shifts: **Trained Backup -> Bench / Free Today -> Compatible Shift -> Flexible Off Swap**, letting the manager preview exact before/after error impact before assigning temporary cover.

### 5. How does your system handle conflicting requirements or insufficient staffing?
The system enforces a strict **"never silently produce an invalid roster"** policy with a two-tier severity model:
- **Hard Constraints (`ERROR` — blocks clean publishing):** Uncovered operating processes, headcount below `requiredStaff`, incompatible/overlapping shifts (`INCOMPATIBLE_SHIFT`), working on an approved leave/inactive date, and single-employee off-days leaving required operations uncovered.
- **Soft Constraints (`WARNING` — allowed with visibility):** Shifting an employee's flexible preferred weekly-off day to protect client coverage (`PREFERENCE_OVERRIDDEN`) or exceeding `maxConsecutiveWorkDays` when unavoidable (`CONSECUTIVE_DAYS_EXCEEDED`).
- Every manual cell edit (`POST /api/rosters/:id/preview-edit`) and mid-month rule/leave simulation (`POST /api/rosters/:id/change-impact`) computes exact before/after deltas (`resolvedConflicts` vs. `introducedConflicts`) using canonical signatures (`buildConflictSignature`) so operators never fix one brand by silently breaking another.

### 6. Which parts of the process did you automate, and which did you leave under human control? Why?
- **Automated (Deterministic Computation):** Operating-calendar day resolution, monthly baseline draft generation, staggering weekly offs across shared teams, full cross-brand shift-overlap & streak validation, before/after diff previews, impact analysis (distinguishing absorbed vs. deficit slots), and conflict-free cover candidate ranking. These tasks are tedious, error-prone across 30+ workers x 31 days, and strictly rule-governed.
- **Left Under Human Control:** Defining business policies (Pod leads, brand calendars, shifts, assignments), approving leaves/comp-offs, choosing *which* backup candidate takes over when a single-resource worker is unavailable or overworked (e.g., whether to pull in a Trained Backup vs. ask a teammate to swap a flexible off), deciding whether to accept soft `WARNING`s, and giving final **Publish Roster** sign-off. In real operations, cost, fatigue fairness, and client sensitivity require human accountability once the engine illuminates exact trade-offs.

### 7. If the company doubled its team and brand count, what would you change about your solution?
Assuming ~65–75 employees and ~25–30 brands (`~2,300` entries per monthly run):
1. **Replace Heuristic Pass with Constraint Optimization (OR-Tools / MILP sidecar):** At double scale with many cross-trained multi-brand pools and multi-tier shift rules, replacing the greedy weekly-off placement pass in `generator.js` with a constraint/MILP solver (keeping `validator.js` as the independent guardrail) would find globally optimal off-rotations and fewer cascading gaps in sub-second time.
2. **Scoped Incremental Views & Pagination:** Compute `/views` on demand by single requested lens (`?level=pod` already exists in the API, and client-side search/filter can shift to server-side pagination per pod/brand) instead of shipping a full company matrix payload on initial mount.
3. **Background Queue & Role-Based Scoping:** Run generation/re-validation inside an async worker with optimistic concurrency versioning (`version`) for concurrent Pod Leads editing simultaneously.

### 8. If you had one additional week to work on this, what would you improve first?
1. **Auto-Assign Backup / Fair Rotation Scoring (PDF Sec. 6):** Add an optional "Auto-Fill Eligible Backups" assistant in Conflicts & Resolution that balances weekend/holiday cover fairly across Pods (`fairOffDistribution` score) while still requiring manager review before committing.
2. **CSV / Excel Export & Pod Lead Sign-Off:** Export clean monthly matrices per Brand/Pod/Employee for payroll & client billing reconciliation, plus optional Pod Lead approval checkpoints before final Ops Manager publication.
3. **Rule Preset Templates & Bulk Importer:** Add CSV onboarding for new brands/employees alongside unit tests verifying solver optimality across 60+ day multi-month continuity.

---

## Project Documentation & Phase Tracker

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
| Phase 10 | Full 32-employee sample dataset, Playwright E2E, UX hierarchy & brand rule simulator | Done |
| Phase 11 | Cloud deployment (`Vercel` + `Render` + `Neon`), cold-start UX & PDF Q&A docs | Done |
