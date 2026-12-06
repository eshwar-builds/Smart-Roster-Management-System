# Project Rules – DataStraw Smart Roster Management System

> Permanent, living project-level rules for Antigravity and all development sessions in this workspace.

## 1. Project Context & Source of Truth

- **Project:** Smart Roster Management System (DataStraw Tech Internship Assessment).
- **Primary Source of Truth:** The original 7-page DataStraw assessment PDF, mapped in [`docs/REQUIREMENTS.md`](docs/REQUIREMENTS.md) and sequenced in [`docs/ROADMAP.md`](docs/ROADMAP.md).
- **Core Objective:** Solve the underlying operational scheduling problem across multiple D2C brands, processes, and pods—never build merely a static calendar or spreadsheet clone. A reliable scheduler with accurate constraint enforcement and clear conflict diagnostics takes top priority over decorative UI.

---

## 2. Approved Technology Stack & Architectural Boundaries

Prefer this stack consistently (the repository started empty, so there is no legacy code to preserve):

- **Frontend (`frontend/`):** React.js (JavaScript `.jsx` / `.js`), Vite, Tailwind CSS, shadcn/ui-style components, Lucide React, Recharts.
- **Backend (`backend/`):** Node.js, Express.js (JavaScript ESM `.js`), REST APIs, Zod validation.
- **Database:** PostgreSQL with Prisma ORM.
- **Scheduling & Business Logic (`backend/src/engine/`):** Pure, modular, deterministic rule-based JavaScript scheduling engine separating hard constraints from soft preferences, paired with an independent conflict detection and validation module. (Google OR-Tools would only be considered later if scheduling scale/complexity exceeds deterministic heuristics.)
- **Testing:** Vitest (unit/engine), Supertest (REST API integration), Playwright (end-to-end UI).
- **Deployment & VCS:** Vercel (frontend), Render (backend), Neon (PostgreSQL), Git & GitHub.

### Architectural Rules
1. **Incremental Dependencies:** Do not install every library upfront. Introduce dependencies only in the phase that needs them.
2. **Engine Independence:** Keep `backend/src/engine/` completely independent of the frontend, Express request/response objects, and Prisma database queries—it must operate on pure domain inputs and outputs.
3. **Layered Backend:** Keep Express routes (HTTP + Zod parsing), service/repository layer (Prisma persistence), and scheduling/validation engine strictly separated.
4. **Deterministic Validation Only:** Never use AI/LLMs as a replacement for mandatory scheduling constraints or conflict validation.
5. **Explain Major Changes:** Explain any significant technology, dependency, or architectural change and confirm with the user before implementing it.

---

## 3. Engineering & Collaboration Principles

### A. Requirement-First Development
- Always verify requirements against the original assessment PDF and `docs/REQUIREMENTS.md` before designing or coding.
- Never invent, silently alter, or drop mandatory PDF requirements.
- Keep mandatory requirements strictly separate from optional enhancements (PDF Section 6).

### B. Understand Before Modifying
- Inspect relevant files, schemas, types, and tests before modifying any code.
- Check existing patterns, helpers, and dependencies before introducing new ones; avoid duplicate logic and unnecessary rewrites.
- Never assume how existing code behaves without reading it.

### C. Maintainable Code
- Keep functions small, clear, modular, and well-typed.
- Handle errors explicitly—never swallow errors or fall back silently on invalid states.
- Leave zero fake implementations, stubbed logic presented as finished, or unrelated temporary code.

### D. Testing & Reliability
- Test every phase thoroughly (Vitest unit tests, Supertest API tests, Playwright/manual UI checks as appropriate).
- Cover both normal staffing scenarios and edge cases (365-day single-resource conflicts, cross-brand leave cascades, overlapping shifts, peak-day staffing).
- Verify that previously working functionality still passes after every change.
- Never report a test or feature as passing unless executed and observed passing after the final edit.

### E. UI & User Experience
- Build a clean, readable, professional operations interface with consistent layouts, spacing, typography, color coding, and components.
- Prioritize operational clarity: make it immediately obvious who is working, who is off (and why), whether each brand/process meets daily coverage, and where conflicts exist.
- Ensure responsiveness across desktop and mobile viewports.

### F. Documentation & Living Rules Synchronization
- **Auto-Maintain Project Rules:** Keep `AGENTS.md` automatically updated throughout development (during Step 5/6 of each phase or whenever architecture, schema/API conventions, error-prevention guardrails, or environment constraints evolve) so future sessions stay synchronized, consistent, and issue-resistant. Keep `AGENTS.md` concise and well below Antigravity's 24 KB limit without altering core PDF requirements.
- Keep `README.md`, `docs/REQUIREMENTS.md`, `docs/ROADMAP.md`, `.env.example`, and phase status trackers updated after every phase.
- Document scheduling assumptions, trade-offs, and complex constraint rules clearly.

### G. GitHub Discipline
- Maintain clean, small, feature-focused commits representing verified units of work.
- Commit only working, tested code.
- Never commit secrets, credentials, `.env` files, or local database dumps.
- Never create misleading or artificial commit history.
- Never force-push, delete branches, or overwrite existing history without explicit user permission.

---

## 4. Mandatory Phased Workflow

Development MUST proceed one phase at a time. Never build ahead into future phases without explicit user approval.

1. **Understand** — Re-read relevant PDF requirements and check dependencies on completed phases.
2. **Plan** — Explain what will be built, list files/dependencies to add or change, outline edge cases, and define tests. Confirm major decisions before coding.
3. **Develop** — Implement only the agreed phase cleanly, adding only needed dependencies.
4. **Test** — Run automated and manual tests, verify edge cases, fix all issues, and check for regressions.
5. **Review & Sync Rules** — Summarize changes, report actual test results and limitations, and update `AGENTS.md`, `docs/REQUIREMENTS.md`, and `docs/ROADMAP.md` with any newly established conventions, invariants, or lessons learned.
6. **GitHub** — Prepare a clean commit (and push only after user confirmation).
7. **Move Forward** — Stop and wait for the user's explicit instruction before starting the next phase.

---

## 5. Non-Negotiable Scheduling & Domain Rules

1. **Separate Calendars:** A brand/process operating calendar and an employee's working schedule are distinct entities and must never be conflated.
2. **Per-Process Rules:** Different processes within the same brand (e.g., CS vs. ACC vs. NDR) may have independent operating calendars and minimum staffing rules.
3. **Non-Uniform Team Topologies:** Support single-resource brands (~80%, one employee covering all brand processes), multi-employee brands with split processes, multi-employee brands with shared/overlapping processes, and multi-brand employees.
4. **Hard Constraints vs. Preferences:** Mandatory coverage, minimum staffing, approved leaves/comp-offs, and incompatible shift rules MUST outrank employee preferences.
5. **No Silent Invalid Rosters:** If constraints cannot all be satisfied, never silently generate an invalid roster or hide a gap. Flag the exact conflict, affected brand/process/employee/dates, and what needs attention.
6. **UI-Configurable Operations Data:** Adding/editing employees, pods, pod leads, brands, processes, assignments, holidays, leaves, comp-offs, and coverage rules must work via the UI without code edits.
7. **Known Project Conventions & Invariants:**
   - **Pure JavaScript (No TypeScript):** Both `backend/` (Node.js ESM `.js`) and `frontend/` (React JSX `.jsx` / `.js`) use plain JavaScript—do not introduce `.ts`/`.tsx` files or `tsconfig` files.
   - **Backend ESM (`backend/`):** Configured with `"type": "module"`; always include `.js` extensions on relative imports, run dev with `node --watch src/index.js`, and verify syntax cleanly alongside Vitest.
   - **Database & Prisma (`backend/prisma/schema.prisma`):** Pinned to Prisma `6.x` (`6.19.3`) using a single `DATABASE_URL` connected to Neon PostgreSQL (direct connection URL recommended for `prisma migrate dev`). Never read, print, or commit `backend/.env`.
   - **Engine Isolation:** `backend/src/engine/` exports pure domain constants/functions with zero imports from `express`, `@prisma/client`, or `frontend/`.
   - **Testable Express Factory:** Keep `createApp({ frontendUrl, checkDatabase, services })` pure in `backend/src/app.js` so Vitest/Supertest tests run with isolated in-memory `ManagementServices` without mutating Neon while `backend/src/index.js` wires real Prisma services.
   - **Express 5 & Zod v4 Conventions:** Use `paramString(req.params.id)` (`routes/routeHelpers.js`) for Express 5 param safety, `ZodError.issues` (Zod v4), and `asyncHandler` + `AppError`.
   - **Neon Cold-Start Tolerance:** Free-tier Neon computes auto-suspend after ~5 minutes idle; `checkDatabaseConnection()` retries once after 1000ms and `mapPrismaError()` converts `PrismaClientInitializationError`/`P1001`/`P1002` into sanitized `503` responses without leaking internal paths.
   - **UTC Date Storage (`@db.Date`):** Always convert `YYYY-MM-DD` strings to UTC midnight (`new Date('${iso}T00:00:00.000Z')`) when writing Prisma `@db.Date` fields to avoid local timezone shifts.
   - **Frontend (`frontend/`):** React 19 (`.jsx`) + Vite 8 + Tailwind CSS v4 (`@tailwindcss/vite` + `@import "tailwindcss";` in `src/index.css`) + `lucide-react` + `clsx`/`tailwind-merge` UI primitives (`whitespace-nowrap` on `Button`).
   - **PowerShell Caution:** Use single-quoted here-strings (`@' ... '@`) when passing inline Node code with `$` characters so PowerShell does not treat `$var` as an undefined shell variable.
   - **Shared UTC Date Utilities (`backend/src/utils/dateUtils.js`):** Centralize `toUtcDate`, `toIsoDate`, and `datesOverlap` for assignments, holidays, leaves, and calendar rules instead of duplicating date math across services.
   - **Calendar Evaluation Engine (`backend/src/engine/calendar.js`):** Evaluate a brand-process day deterministically using precedence: inactive process -> closed weekday -> applicable public holiday -> `SPECIFIC_DATE` staffing override -> `WEEKDAY` staffing override -> process `defaultMinStaff`.
   - **Pod Lead Role Auto-Sync (`backend/src/services/pods.service.js`):** New employees start as `AGENT` (no Role or `"No Pod"` selector in Employee UI); assigning a `Pod.podLeadId` automatically sets `role = 'POD_LEAD'` (and assigns `podId` if `null`), removing/deleting all led pods reverts them to `AGENT`, and active Pod Leads cannot be marked inactive (`isActive: false`).
   - **Employee Rules & Optional Shifts (`schema.prisma` / `TeamManagementView.jsx` / `AssignmentsView.jsx`):** Employees do not store upfront brand/hour caps; `isActive` and `inactiveFrom` appear only on edit, weekly-off policies use `Flexible Target` (`PREFERRED`), `Fixed Day` (`FIXED`), and `Rotating` (`ROTATING`), `BrandProcess.shiftId` is optional (`null` = flexible daily), and assignments distinguish valid same-shift bundling from conflicting/overlapping shift windows.
   - **Monthly Roster Generator & Neon Batch Writes (`backend/src/engine/generator.js` / `backend/src/services/rosters.service.js`):** Place non-working days (`inactiveFrom`, `PLANNED_LEAVE`/`COMP_OFF`/`UNAVAILABLE`, `PUBLIC_HOLIDAY`), then assign weekly offs in order `FIXED` -> `PREFERRED` (flexible shifts for lower coverage pain) -> `ROTATING` (staggered) -> cross-week `maxConsecutiveWorkDays` streak guard; persist entries/coverages/conflicts via `createMany` inside a `15000ms` Neon transaction timeout.
   - **Independent Validation & Publish Gate (`backend/src/engine/validator.js` / `backend/src/routes/rosters.routes.js`):** Share calendar/date helpers via `engine/dateHelpers.js`; `generateMonthlyRoster` delegates coverage & conflict evaluation to pure `validateRoster`; `POST /api/rosters/:id/validate` re-validates persisted entries against live operational data (dropping `PUBLISHED` back to `HAS_CONFLICTS` if new gaps appear), and `POST /api/rosters/:id/publish` blocks with `409` whenever `errorCount > 0` (`isPublishable: false`) while allowing soft `WARNING`s.
   - **Multi-Level Roster Views (`backend/src/engine/views.js` / `frontend/src/components/roster/RosterViewsHub.jsx`):** Compute Company, Pod (including an `Unassigned to Pod` fallback group and 0-member pods), Brand, Process, and Employee schedules deterministically via `buildRosterViews(...)` behind `GET /api/rosters/:id/views` (with optional `?level=` parity filtering), rendered with Recharts (`recharts`) charts and click-to-inspect day navigation.
   - **Manual Roster Editing & Live Impact Preview (`backend/src/engine/editor.js` / `frontend/src/components/roster/EditRosterEntryModal.jsx`):** Simulate edits via `previewRosterEntryEdit` behind non-mutating `POST /api/rosters/:id/preview-edit` (returning before/after summaries and resolved/introduced conflicts using shared `buildConflictSignature`); persist via `PATCH /api/rosters/:id/entries` (`isManualOverride: true`, refreshing coverage/conflicts atomically), while `validator.js` checks shift overlaps across all manually covered `assignedBrandProcessIds`.
   - **Mid-Month Changes & Cover Resolution (`backend/src/engine/changes.js` / `frontend/src/components/roster/ChangeResolutionPanel.jsx`):** Share `diffValidationStates` via `validator.js`; `analyzeRosterChangeImpact` supports both `EMPLOYEE_ABSENCE` and `BRAND_REQUIREMENT` (`SPECIFIC_DATE` peak override / `WHOLE_MONTH` rule) while keeping unaffected teammates preserved (`untouchedEmployeesCount`) and separating `deficitSlots` vs. `absorbedSlots`, while `findCoverCandidatesForSlot` ranks conflict-free candidates (`TRAINED_BACKUP` -> `BENCH_AVAILABLE` -> `COMPATIBLE_SHIFT` -> `FLEXIBLE_OFF_SWAP`) behind `/change-impact`, `/apply-change`, and `/cover-options`.
   - **Sample Dataset, Safe Seed & UX Hierarchy (`backend/prisma/seed.js` / `App.jsx` / `primitives.jsx` / `frontend/e2e/roster.e2e.spec.js`):** Deterministic `32`-employee, `5`-Pod/`5`-Lead, `12`-brand (`75%` single-resource / `25%` multi-employee) dataset in `sampleDataset.json`; `npm run prisma:seed` safely skips non-empty DBs unless `--reset` (`npm run prisma:reset-demo`) is passed. UI boots onto `Monthly Roster` (`Zinc/Obsidian/Teal/Coral` theme, matrix above chart, `PageHeader` + top `SectionTabs` across setup tabs so no section hides below the fold); verify E2E via `npm --prefix frontend run test:e2e`.
   - **Cloud Deployment & Cold-Start Polish (`render.yaml` / `frontend/vercel.json` / `config/env.js` / `App.jsx`):** `FRONTEND_URL` supports trailing-slash stripping and comma-separated origins via `parseAllowedOrigins`; `frontend/vercel.json` handles SPA rewrites, `render.yaml` sets `rootDir: backend` (`prisma generate` -> `prisma migrate deploy && npm run prisma:seed && npm start`), and `App.jsx` retries initial load across `1.5s` / `3.5s` backoff with a clear free-tier wake-up message (`API_BASE_URL`).

---

## 6. Collaboration Style

- Always talk with the user in very simple words and easy grammar. Avoid hard technical words unless you explain them in one simple line.
- Ask before making major architectural, database, dependency, or workflow decisions.
- Be transparent about limitations, open questions, and exact verification scope.
