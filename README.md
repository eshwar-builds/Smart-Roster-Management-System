# Smart Roster Management System

I built this full-stack roster management app for the DataStraw Tech Internship Assessment. The goal was not just to draw a monthly calendar, but to handle the real operational scheduling constraints across multiple D2C brands, processes, and pods.

- **Live App:** https://smart-roster-management-system-murex.vercel.app
- **Backend Health Check:** https://smart-roster-management-system-i2uj.onrender.com/api/health
- **Repository:** https://github.com/eshwar-builds/Smart-Roster-Management-System

*(Heads up: the backend is hosted on Render's free tier, so if nobody has visited for ~15 minutes, the first page load takes about 30 to 50 seconds while the server wakes up. The UI retries automatically.)*

## How I Approached the Problem

In multi-brand CX operations, the main mistake in simple roster spreadsheets is mixing a brand's operating calendar with an employee's personal schedule. A brand's Customer Support queue might run 365 days a year while its NDR queue closes on Sundays and public holidays, and the employee covering them still needs their own weekly offs, planned leaves, and non-overlapping shifts.

To model this properly, I kept brand-process rules and employee availability completely separate, joined only through flexible assignments (`Employee <-> BrandProcess`). All of the scheduling, conflict checking, edit previews, and mid-month impact simulation live as plain JavaScript modules inside `backend/src/engine/` with no Express, Prisma, or React imports.

Hard constraints (client coverage rules, overlapping shift windows, approved leaves, comp-offs, active dates, and Fixed weekly offs) always win over soft preferences (flexible target off days or work-streak limits). Whenever a 365-day single-resource brand has an off day or someone goes on sudden leave, the roster flags the exact gap as a blocking error instead of hiding it, keeps everyone else's schedule untouched, and ranks available backup candidates for quick cover assignment.

## Tech Stack

- **Frontend:** React 19 (JavaScript), Vite, Tailwind CSS, Lucide icons, Recharts (hosted on Vercel)
- **Backend:** Node.js, Express 5 (ESM JavaScript), Zod validation, Prisma 6 (hosted on Render)
- **Database:** PostgreSQL on Neon
- **Scheduling Engine:** Pure deterministic JavaScript (`calendar.js`, `generator.js`, `validator.js`, `views.js`, `editor.js`, `changes.js`)
- **Tests:** Vitest + Supertest (9 backend test files, 33 tests) and Playwright E2E (3 end-to-end Chromium specs)

## Preloaded Sample Data

The database seed (`backend/prisma/sampleDataset.json`) loads a realistic starting setup so the live app works out of the box:

- 32 employees (30 active plus 2 inactive / mid-month inactive edge cases)
- 5 operational pods (`Pod Alpha` to `Pod Epsilon`) with 5 Pod Leads (`EMP-001` through `EMP-004` and `EMP-006`)
- 12 D2C brands across 6 processes and 14 shifts:
  - 9 single-resource brands (75%), where one dedicated person handles every process for that brand
  - 3 multi-employee brands (25%): `UrbanThread` (3 employees split across processes), `GlowSkin` (4 employees with shared CS), and `VoltGear` (6 employees with shared CS/WAR and Saturday peak staffing)
  - 2 multi-brand employees (`EMP-003` and `EMP-004`) to test cross-account cascade conflicts
- All 4 calendar patterns (`ALWAYS_365`, `DAILY_EXCEPT_HOLIDAYS`, `SUNDAYS_AND_HOLIDAYS_OFF`, `CUSTOM_WEEKDAYS`), 4 staffing overrides, 5 public holidays, and 7 planned leaves / approved comp-offs

## Running It Locally

You'll need Node.js 20+ and a PostgreSQL database (a free Neon connection string works well).

**1. Backend**

```bash
cd backend
cp .env.example .env
# Add your PostgreSQL URL to DATABASE_URL in backend/.env
npm install
npx prisma generate
npx prisma migrate deploy
npm run prisma:seed
npm run dev
```

`npm run prisma:seed` skips automatically if data is already present so you don't overwrite your DB by accident. If you ever want a clean reset back to demo data, run `npm run prisma:reset-demo`.

**2. Frontend**

```bash
cd frontend
cp .env.example .env
# Keep VITE_API_URL=http://localhost:4000 for local development
npm install
npm run dev
```

Open `http://localhost:5173`. The app boots directly into the Monthly Roster workspace.

**3. Running Tests**

```bash
# Backend unit and API tests
cd backend
npm test

# Frontend build and Playwright E2E tests (with local servers running)
cd ../frontend
npm run build
npm run test:e2e
```

## Tell Us How You Think

### 1. How did you model employees, brands, processes, pods, and their relationships?

I split the Prisma schema (`backend/prisma/schema.prisma`) into three clear parts:

1. **People & Pods:** Each `Employee` can belong to one `Pod`, and each `Pod` links to a `podLead`. Whenever you pick or change a Pod Lead in the UI, the backend automatically updates that person's `role` (`POD_LEAD` vs `AGENT`) so pod ownership never gets out of sync.
2. **Brands, Processes & Calendars:** Instead of putting operating rules on the `Brand` table, rules live on the `BrandProcess` join table (`calendarType`, `operatingWeekdays`, `obeysPublicHolidays`, `defaultMinStaff`, optional `Shift`, and `StaffingOverride` rows). That way Customer Support on a brand can run 365 days while NDR on the exact same brand stays closed on Sundays and holidays.
3. **Allocations:** `Assignment` links an `Employee` to a `BrandProcess` with a role (`PRIMARY`, `SHARED`, `BACKUP`), an optional shift override, and optional start/end dates. Single-resource brands just link one employee to all processes of a brand, while multi-employee brands link different employees across split or shared processes.

### 2. How does your system generate a roster and determine whether it satisfies the required constraints?

Generation and validation are separate steps in `backend/src/engine/`:

- **Generating (`generator.js`):** First it evaluates every `(BrandProcess, Date)` pair using `evaluateBrandProcessDay()` to see whether the process is open and how many staff it needs. Next it locks non-working days (inactive dates, approved leaves, comp-offs, and public holidays where a person's brands are closed). Then it places weekly offs in priority order: `FIXED` days first, `PREFERRED` (flexible target) days picked on the lowest coverage-pain days of the week, and `ROTATING` offs staggered evenly across teammates. Finally it checks `maxConsecutiveWorkDays` across weeks.
- **Validating (`validator.js`):** Whether a roster was just generated, edited by hand, or hit by a mid-month change, `validateRoster()` checks every single day independently. It looks for uncovered operating processes, understaffed slots, shift overlaps across an employee's processes, leave/off gaps, multi-brand cascades, and soft rule warnings (`PREFERENCE_OVERRIDDEN`, `CONSECUTIVE_DAYS_EXCEEDED`). Publishing (`POST /api/rosters/:id/publish`) returns a 409 error if any hard error remains.

### 3. How did you handle the difference between single-resource brands and brands with multiple employees?

There is no separate hardcoded flag per brand. Each brand's structure (`SINGLE_RESOURCE`, `MULTI_EMPLOYEE_SPLIT`, `MULTI_EMPLOYEE_SHARED`, or `UNASSIGNED`) is computed directly from its active assignments.

- For **single-resource brands**, one person covers multiple processes on that brand, usually under the same shift window (or flexible daily shift), which the validator treats as valid bundling rather than an overlap. Because the generator refuses to overwork someone 31 days straight, any operating day where that sole person takes a weekly off or leave is immediately flagged as a coverage gap needing backup cover.
- For **multi-employee brands**, the generator scores daily staffing margins across teammates before picking flexible or rotating weekly offs, naturally staggering who takes off on which day so minimum coverage holds without manual editing.

### 4. What happens when an employee manages all processes for a brand but is unavailable on a required working day?

Both during initial generation and when an absence is simulated or applied mid-month via `/api/rosters/:id/apply-change`, `validator.js` detects `assignedStaff < requiredStaff` on every active process for that brand and creates explicit `UNCOVERED_PROCESS` and `OFF_LEAVE_CONFLICT` errors (plus `MULTI_BRAND_CASCADE` if the person also covers other brands).

In the **Conflicts & Resolution** and **Mid-Month Changes** views, those affected slots show up under deficit slots with a single-resource indicator. Clicking **Find Cover** queries `findCoverCandidatesForSlot()`, which scans all active staff without violating their leaves, fixed weekly offs, or shift windows and ranks options in four tiers: Trained Backup, Bench / Free Today, Compatible Shift, and Flexible Off Swap. From there you can preview the exact conflict diff before assigning temporary cover.

### 5. How does your system handle conflicting requirements or insufficient staffing?

It separates issues into two tiers so nothing is ever swept under the rug:

- **Hard Errors (`ERROR`):** Uncovered operating days, headcount under `requiredStaff`, overlapping or incompatible shifts on the same person, working during an approved leave or inactive date, and off-days causing zero coverage. Any error keeps the roster in `HAS_CONFLICTS` and blocks publishing.
- **Soft Warnings (`WARNING`):** Moving a flexible preferred off-day to save critical coverage, or crossing `maxConsecutiveWorkDays` when no other option exists. Warnings stay visible in diagnostics, though a manager is still allowed to publish.

On every manual cell edit (`POST /api/rosters/:id/preview-edit`) and mid-month change (`POST /api/rosters/:id/change-impact`), the engine compares before and after validation states so you see both resolved and newly introduced conflicts before saving.

### 6. Which parts of the process did you automate, and which did you leave under human control? Why?

I automated the repetitive, error-prone checking across 30+ staff and 31 days: calendar date resolution, initial monthly draft generation, staggering weekly offs across shared processes, cross-brand shift and streak validation, before/after impact diffs, and ranking eligible replacement candidates.

I kept policy setup (pods, calendars, assignments), leave approvals, choosing *which* backup person fills an open gap, accepting soft warnings, and final roster publication in the manager's hands. Real ops teams weigh employee fatigue, client familiarity, and fairness nuance that a person should confirm once the system lays out the exact impact.

### 7. If the company doubled its team and brand count, what would you change about your solution?

At ~65–70 staff and ~25 brands (around 2,000+ daily roster entries a month), three changes would matter most:

1. Swap the greedy weekly-off pass in `generator.js` for a proper constraint/MILP solver (keeping `validator.js` as the independent check) so overlapping multi-brand pools get cleaner global off distributions.
2. Load schedule views per active tab (`?level=pod` or server-paginated employee matrices) instead of shipping the entire company matrix in one payload on first render.
3. Move heavy full-month generation into a background job queue with optimistic locking (`version`) if multiple Pod Leads edit at the same time.

### 8. If you had one additional week to work on this, what would you improve first?

1. Add a one-click "Suggest & Fill Backups" helper with fairness scoring so weekend and holiday cover rotates evenly across pods instead of always landing on the same bench employees.
2. Add CSV/Excel export on the Company, Pod, Brand, and Payroll summary views, plus a two-step Pod Lead review -> Ops Manager publish flow.
3. Add CSV bulk import for onboarding new brands/employees and reusable schedule templates.
