# Project Requirements Document (PRD)

**Project:** DataStraw – Smart Roster Management System  
**Source of Truth:** DataStraw Tech Internship Assessment Test PDF (Pages 1–7)  
**Repository:** `https://github.com/eshwar-builds/Smart-Roster-Management-System`

---

## 1. Problem Statement & Core Objective

A growing customer experience (CX) and operations company manages support and operational processes (such as Customer Support `CS`, Abandoned Cart Conversions `ACC`, `Retention`, Non-Delivery Report management `NDR`, and brand-specific workflows) for multiple D2C brands using a team of **at least 30 employees** grouped into **operational pods** overseen by **pod leads**.

The goal is **not** to build a simple calendar or digitize a spreadsheet, but to solve the underlying operational scheduling problem:
- ~80% of brands rely on a **single dedicated employee** handling all processes for that brand.
- ~20% of brands have **2–3 employees** (handling separate processes and/or sharing the same process).
- Employees may serve **multiple brands or processes**, meaning a single weekly off or leave can cascade across client accounts.
- Different brands and different processes within the same brand operate under different working-day calendars and minimum coverage requirements.
- The system must generate monthly rosters, enforce mandatory constraints over preferences, detect and explain conflicts clearly (never silently producing invalid rosters), support multi-level views, allow validated manual edits, and handle ongoing availability/rule changes.

---

## 2. Core Domain Entities & Relationships

| Entity | Description & Key Attributes | Relationships |
| :--- | :--- | :--- |
| **Pod** | Operational team grouping (e.g., Pod Alpha, Pod Beta). | Has 1 Pod Lead; contains multiple Employees. |
| **Pod Lead** | Manager overseeing a pod (may be an employee/lead record with lead role). | Oversees 1+ Pods and their assigned Employees. |
| **Employee** | Team member (at least 30 in sample data). Holds role/lead flag, weekly-off rules, preferred off days, availability, shift compatibility/capacity limits. | Belongs to 1 Pod; has 0..N Assignments, Planned Leaves, Comp-Offs, and Roster Entries. |
| **Brand** | D2C client account. | Has 1..N Brand Processes; served by 1..N Employees via Assignments. |
| **Process** | Operational function (`CS`, `ACC`, `NDR`, `Retention`, or custom brand-specific processes). | Can exist in a reusable catalog and/or be configured per Brand (`BrandProcess`). |
| **Brand Process Rule / Operating Calendar** | Defines operating requirements for a specific Brand + Process pair: schedule type (`365_DAYS`, `DAILY_EXCEPT_HOLIDAYS`, `SUNDAYS_AND_HOLIDAYS_OFF`, or custom operating weekdays + holiday flag), default min staffing, and date/weekday-specific min staffing overrides. | Belongs to 1 Brand and 1 Process. |
| **Resource Allocation (Assignment)** | Maps an Employee to a specific Brand + Process (and optional shift window / primary-or-backup designation / effective dates). | Links Employee <-> BrandProcess. Enables single-resource bundling and multi-employee split/shared processes. |
| **Public Holiday** | Calendar date + holiday name (+ optional brand/region applicability). | Checked against each BrandProcess operating rule during generation & validation. |
| **Leave & Comp-Off** | Dated employee unavailability (`PLANNED_LEAVE`, `APPROVED_COMP_OFF`, `UNPLANNED_ABSENCE`, etc.) with status (`APPROVED`, `PENDING`, `CANCELLED`). | Belongs to Employee; triggers generation constraints and post-generation change impact analysis. |
| **Monthly Roster & Roster Entry** | Monthly plan (`YYYY-MM`) containing per-employee per-day status (`WORKING`, `WEEKLY_OFF`, `PUBLIC_HOLIDAY`, `PLANNED_LEAVE`, `COMP_OFF`) and active assigned BrandProcess coverage records. | Belongs to Month/Roster run; links Employee + Date + BrandProcess assignments. |
| **Scheduling Conflict** | Detected mandatory violation or soft preference warning with severity (`ERROR` / `WARNING`), category, affected dates, brand, process, employee(s), and human-readable explanation + resolution hint. | Attached to a Roster Run / Validation pass. |

---

## 3. Mandatory Requirements Mapping (PDF Sections 2–4)

### A. Team, Brand, and Process Management (PDF Sec. 3.A)
| ID | PDF Requirement | Planned Feature | Priority |
| :--- | :--- | :--- | :--- |
| `REQ-A1` | Support at least 30 employees, scalable to more. | Employee CRUD + search/filter + pod grouping, tested with >=30 employees. | Mandatory |
| `REQ-A2` | Multiple brands, operational pods, and pod leads. | Pod & Pod Lead management; Brand management UI & API. | Mandatory |
| `REQ-A3` | Multiple processes, assignable independently or shared across employees. | Dynamic process catalog + per-brand process configuration. | Mandatory |
| `REQ-A4` | Support ~80% single-resource brands and ~20% multi-employee brands (both split & shared processes), plus multi-brand employees. | Flexible `Employee <-> BrandProcess` assignment model supporting many-to-many allocations without hardcoding 1:1 limits. | Mandatory |
| `REQ-A5` | Operations manager can add, edit, or remove assignments without code changes. | Full CRUD UI for employees, pods, brands, processes, and resource allocations with guardrails/warnings. | Mandatory |

### B. Client-Specific Working Rules (PDF Sec. 3.B)
| ID | PDF Requirement | Planned Feature | Priority |
| :--- | :--- | :--- | :--- |
| `REQ-B1` | Separate brand/process operating calendar from employee schedule. | Distinct `BrandProcess` operating calendar entities vs. `Employee` weekly-off & leave entities. | Mandatory |
| `REQ-B2` | Support 365-day operations, daily except public holidays, Sundays & public holidays off, and custom day rules. | Configurable operating pattern + `obeysPublicHolidays` boolean + active weekday set per BrandProcess. | Mandatory |
| `REQ-B3` | Different coverage rules per process within the same brand. | Rules configured at the `(Brand, Process)` level rather than globally at the Brand level. | Mandatory |
| `REQ-B4` | Minimum staffing requirements, including day-specific overrides. | `defaultMinStaff` plus day-of-week / specific-date minimum staffing overrides per BrandProcess. | Mandatory |
| `REQ-B5` | Different weekly-off patterns for employees on the same brand. | Per-employee weekly-off pattern (`FIXED_DAY`, `ROTATING`, `PREFERRED_DAY`, off-days/week) independently configurable. | Mandatory |
| `REQ-B6` | Configure employee availability, weekly offs, planned leaves, comp-offs, and public holidays. | Management views/forms for Public Holidays, Employee Weekly Off Rules, Planned Leaves, and Approved Comp-Offs. | Mandatory |

### C. Monthly Roster Generation (PDF Sec. 3.C)
| ID | PDF Requirement | Planned Feature | Priority |
| :--- | :--- | :--- | :--- |
| `REQ-C1` | Select a month/year and generate a team-wide monthly roster. | Roster generation trigger by `YYYY-MM` running the deterministic scheduling engine. | Mandatory |
| `REQ-C2` | Respect operating calendars, assignments, availability, weekly offs, public holidays, leaves, comp-offs, min staffing, cross-brand loads, and preferences. | Multi-pass constraint solver evaluating mandatory constraints first, then optimizing weekly-off placement & preferences. | Mandatory |
| `REQ-C3` | Show who is working, who is off (with reason), and whether every brand/process has adequate coverage each required day. | Persisted daily employee statuses + daily brand-process coverage ledger. | Mandatory |
| `REQ-C4` | Never silently produce an invalid roster; explain unsatisfied requirements. | Explicit conflict objects attached to roster run + clear conflict banner/drawer explaining exact gaps & causes. | Mandatory |

### D. Conflict Detection and Validation (PDF Sec. 3.D)
| ID | PDF Requirement | Planned Feature | Priority |
| :--- | :--- | :--- | :--- |
| `REQ-D1` | Detect brand/process requiring coverage when zero assigned employees are available. | `UNCOVERED_PROCESS` (`ERROR`) validator check. | Mandatory |
| `REQ-D2` | Detect insufficient staffing for a process on a particular day. | `UNDERSTAFFED_PROCESS` (`ERROR`) checking available assigned workers < required `minStaff`. | Mandatory |
| `REQ-D3` | Detect employee assigned to overlapping responsibilities or incompatible shifts. | `INCOMPATIBLE_SHIFT_OR_OVERLOAD` (`ERROR`) checking incompatible shift windows or max concurrent capacity rules. | Mandatory |
| `REQ-D4` | Detect weekly offs or leaves conflicting with required coverage. | `OFF_LEAVE_COVERAGE_CONFLICT` (`ERROR`) identifying which weekly off / leave / comp-off caused undercoverage. | Mandatory |
| `REQ-D5` | Detect changes to one employee creating gaps across multiple brands. | `MULTI_BRAND_CASCADE_GAP` (`ERROR` / impact grouping) aggregating all affected brands/processes per employee change. | Mandatory |
| `REQ-D6` | Distinguish mandatory constraints from preferences (e.g., coverage overrides preferred weekly-off day) and flag rule/preference violations. | Two-tier severity model: Hard Constraints (`ERROR` blocks clean publish) vs. Soft Constraints / Preference Overrides (`WARNING`). | Mandatory |

### E. Roster Views and Editing (PDF Sec. 3.E)
| ID | PDF Requirement | Planned Feature | Priority |
| :--- | :--- | :--- | :--- |
| `REQ-E1` | Company-wide view across all pods. | Full-month team matrix + company KPI summary (coverage %, open conflicts, daily headcount). | Mandatory |
| `REQ-E2` | Pod-wise view grouped by pod lead. | Pod selector/accordion view showing pod lead, pod members, and daily schedules. | Mandatory |
| `REQ-E3` | Brand-wise view showing assigned employees, processes, and daily coverage. | Brand detail matrix showing per-process daily required vs. assigned count + gap highlights. | Mandatory |
| `REQ-E4` | Process-wise view showing staffing and working schedules per process. | Cross-brand process matrix (CS, ACC, NDR, Retention, etc.) with coverage indicators. | Mandatory |
| `REQ-E5` | Employee-wise view showing working days, weekly offs, holidays, leaves, comp-offs. | Individual monthly calendar/list breakdown + assigned brand-process load per day. | Mandatory |
| `REQ-E6` | Manual schedule & assignment editing with real-time impact validation. | Interactive roster cell editor (change status / override / assign temporary cover) running the validator immediately before/on save. | Mandatory |

### F. Handling Changes (PDF Sec. 3.F)
| ID | PDF Requirement | Planned Feature | Priority |
| :--- | :--- | :--- | :--- |
| `REQ-F1` | Handle post-generation changes (new/updated leave, availability loss, brand rule change) without rebuilding the entire roster manually. | Incremental change-impact workflow: apply or simulate change -> isolate affected dates/brands/processes -> preserve unaffected roster cells. | Mandatory |
| `REQ-F2` | Handle single-resource brand unavailability by flagging gap and guiding resolution. | Detect zero-coverage gap on single-resource brand + show available candidate employees or schedule adjustments for resolution. | Mandatory |
| `REQ-F3` | Handle multi-employee brand unavailability by evaluating remaining capacity. | Re-evaluate remaining assigned employees against `minStaff`; confirm coverage if sufficient, or flag exact deficit dates if insufficient. | Mandatory |

---

## 4. Sample Data & Submission Requirements (PDF Sec. 4, 7, 8, 9)

- **Sample Dataset (`REQ-S1`):**
  - >= 30 employees across multiple pods and pod leads.
  - Multiple D2C brands (~80% single-resource dedicated; ~20% multi-employee with split and shared processes).
  - Diverse process schedules (365-day, daily except holidays, Sundays + holidays off, peak-day min staffing).
  - Pre-populated public holidays, weekly-off rules, planned leaves, and approved comp-offs demonstrating both clean coverage and realistic conflict/change scenarios.
- **Deployment & Repo (`REQ-SUB1`):**
  - Publicly accessible deployed application URL preloaded with sample data.
  - Clean GitHub repository with `README.md`, setup instructions, `.env.example`, and answers to all 8 "Tell Us How You Think" questions (PDF Section 8).
  - Approach note + demo-ready workflows for a 3–5 minute walkthrough.

> **Phase 11 Audit Status:** All mandatory functional, edge-case, and sample-data requirements (`REQ-A1`–`REQ-A5`, `REQ-B1`–`REQ-B6`, `REQ-C1`–`REQ-C4`, `REQ-D1`–`REQ-D6`, `REQ-E1`–`REQ-E6`, `REQ-F1`–`REQ-F3` including both employee absences and brand requirement changes, and `REQ-S1`) are implemented, tested (`Vitest`, `Supertest`, `Playwright E2E`), and deployed live (`https://smart-roster-management-system-murex.vercel.app` -> `https://smart-roster-management-system-i2uj.onrender.com` -> Neon PostgreSQL), with `README.md` answering all 8 Section 8 questions + Approach Note. Only the user's demo video and submission email remain.

---

## 5. Optional Enhancements (PDF Section 6 — Deferred / Out of Core Scope)

These features from PDF Section 6 will **NOT** be mixed into core phases unless explicitly approved after mandatory requirements pass:
1. Fair distribution / rotation scoring for weekly offs across employees (beyond basic staggered rotation).
2. Rich preference-based scheduling optimization.
3. Automatic full/partial roster regeneration triggers on leave approval.
4. Automated ranked backup resource recommendations.
5. Side-by-side comparison of alternative roster plans.
6. Multi-step roster approval workflows (Pod Lead -> Operations Manager).
7. Notifications on published roster changes.
8. Roster export to CSV, Excel, or Google Sheets.
9. AI-assisted natural-language explanations of scheduling conflicts.
10. Advanced dynamic rule builders beyond core configurable brand/process rules.

---

## 6. Approved Architecture & Key Assumptions Pending Confirmation

### Approved Technology Stack
- **Frontend (`frontend/`):** React.js (JavaScript JSX), Vite, Tailwind CSS, shadcn/ui-style primitives, Lucide React, Recharts (deployed to **Vercel**).
- **Backend (`backend/`):** Node.js, Express.js (JavaScript ESM), REST APIs, Zod validation (deployed to **Render**).
- **Database:** PostgreSQL + Prisma ORM (deployed to **Neon**).
- **Business Logic (`backend/src/engine/`):** Separate, pure deterministic JavaScript rule-based scheduling engine + independent conflict detection and validation module (no frontend, HTTP, or Prisma coupling; no AI replacement for mandatory validation).
- **Testing:** Vitest (engine/unit), Supertest (REST API integration), Playwright (E2E browser verification).
- **Dependency Policy:** Introduce libraries incrementally only in the phase where they are required.

### Confirmed Domain & Workflow Decisions
1. **Shifts, Shift Length & Overlap Modeling (Confirmed):** Model configurable shifts with start/end times and shift length (hours) per BrandProcess/Assignment plus a configurable daily max concurrent workload/brand capacity per employee. Single-resource bundling (`CS + ACC + NDR` for the same brand in the same shift) is valid, multi-employee sharing on one process is valid, while overlapping/incompatible shift windows, excess daily shift length, or overloaded concurrent brand responsibilities trigger explicit errors.
2. **Weekly Offs vs. 365-Day Single-Resource Brands (Confirmed):** Employees always retain their mandatory weekly off rather than being silently overworked 365 days/year. Soft off-day preferences can shift to protect coverage (flagged as a `WARNING`), while a 365-day single-resource brand without backup explicitly flags a **red coverage gap conflict** (`ERROR`) with backup resolution support.

### Remaining Assumptions Pending Confirmation
3. **No Auth Wall for Evaluators:** Launching directly into the Operations Manager workspace (with role/pod filters) so evaluators can test the public Vercel URL immediately without credentials.
4. **Render Free-Tier Cold Start Handling:** Adding a lightweight `/api/health` endpoint and clear loading/wake-up feedback in the frontend when the Render backend wakes from sleep.
