-- CreateEnum
CREATE TYPE "EmployeeRole" AS ENUM ('AGENT', 'POD_LEAD');

-- CreateEnum
CREATE TYPE "WeeklyOffMode" AS ENUM ('FIXED', 'PREFERRED', 'ROTATING');

-- CreateEnum
CREATE TYPE "OperatingCalendarType" AS ENUM ('ALWAYS_365', 'DAILY_EXCEPT_HOLIDAYS', 'SUNDAYS_AND_HOLIDAYS_OFF', 'CUSTOM_WEEKDAYS');

-- CreateEnum
CREATE TYPE "OverrideType" AS ENUM ('WEEKDAY', 'SPECIFIC_DATE');

-- CreateEnum
CREATE TYPE "AssignmentRole" AS ENUM ('PRIMARY', 'SHARED', 'BACKUP');

-- CreateEnum
CREATE TYPE "AbsenceType" AS ENUM ('PLANNED_LEAVE', 'APPROVED_COMP_OFF', 'UNAVAILABLE');

-- CreateEnum
CREATE TYPE "RequestStatus" AS ENUM ('APPROVED', 'PENDING', 'CANCELLED', 'REJECTED');

-- CreateEnum
CREATE TYPE "RosterStatus" AS ENUM ('DRAFT', 'HAS_CONFLICTS', 'VALIDATED', 'PUBLISHED');

-- CreateEnum
CREATE TYPE "RosterDayStatus" AS ENUM ('WORKING', 'WEEKLY_OFF', 'PUBLIC_HOLIDAY', 'PLANNED_LEAVE', 'COMP_OFF', 'UNAVAILABLE');

-- CreateEnum
CREATE TYPE "CoverageStatus" AS ENUM ('NOT_REQUIRED', 'COVERED', 'UNDERSTAFFED', 'UNCOVERED');

-- CreateEnum
CREATE TYPE "ConflictSeverity" AS ENUM ('ERROR', 'WARNING');

-- CreateEnum
CREATE TYPE "ConflictCategory" AS ENUM ('UNCOVERED_PROCESS', 'UNDERSTAFFED_PROCESS', 'INCOMPATIBLE_SHIFT', 'WORKLOAD_OVERLOAD', 'OFF_LEAVE_CONFLICT', 'MULTI_BRAND_CASCADE', 'PREFERENCE_OVERRIDDEN', 'CONSECUTIVE_DAYS_EXCEEDED');

-- CreateTable
CREATE TABLE "Pod" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "podLeadId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Pod_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Employee" (
    "id" TEXT NOT NULL,
    "employeeCode" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "email" TEXT,
    "role" "EmployeeRole" NOT NULL DEFAULT 'AGENT',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "podId" TEXT,
    "weeklyOffMode" "WeeklyOffMode" NOT NULL DEFAULT 'PREFERRED',
    "weeklyOffCount" INTEGER NOT NULL DEFAULT 1,
    "preferredOffDays" INTEGER[] DEFAULT ARRAY[0]::INTEGER[],
    "maxConsecutiveWorkDays" INTEGER NOT NULL DEFAULT 6,
    "maxConcurrentBrands" INTEGER NOT NULL DEFAULT 2,
    "maxDailyShiftHours" DOUBLE PRECISION NOT NULL DEFAULT 9.0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Employee_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Shift" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,
    "startMinutes" INTEGER NOT NULL,
    "durationHours" DOUBLE PRECISION NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Shift_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Brand" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Brand_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Process" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "description" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Process_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BrandProcess" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "processId" TEXT NOT NULL,
    "shiftId" TEXT NOT NULL,
    "calendarType" "OperatingCalendarType" NOT NULL DEFAULT 'ALWAYS_365',
    "operatingWeekdays" INTEGER[] DEFAULT ARRAY[0, 1, 2, 3, 4, 5, 6]::INTEGER[],
    "obeysPublicHolidays" BOOLEAN NOT NULL DEFAULT false,
    "defaultMinStaff" INTEGER NOT NULL DEFAULT 1,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BrandProcess_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StaffingOverride" (
    "id" TEXT NOT NULL,
    "brandProcessId" TEXT NOT NULL,
    "overrideType" "OverrideType" NOT NULL,
    "weekday" INTEGER,
    "specificDate" DATE,
    "minStaff" INTEGER NOT NULL,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StaffingOverride_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Assignment" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "brandProcessId" TEXT NOT NULL,
    "shiftId" TEXT,
    "assignmentRole" "AssignmentRole" NOT NULL DEFAULT 'PRIMARY',
    "startDate" DATE,
    "endDate" DATE,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Assignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PublicHoliday" (
    "id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "name" TEXT NOT NULL,
    "brandId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PublicHoliday_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LeaveOrCompOff" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "type" "AbsenceType" NOT NULL,
    "status" "RequestStatus" NOT NULL DEFAULT 'APPROVED',
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LeaveOrCompOff_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RosterRun" (
    "id" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "month" INTEGER NOT NULL,
    "label" TEXT NOT NULL,
    "status" "RosterStatus" NOT NULL DEFAULT 'DRAFT',
    "version" INTEGER NOT NULL DEFAULT 1,
    "generatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RosterRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RosterEntry" (
    "id" TEXT NOT NULL,
    "rosterRunId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "dayStatus" "RosterDayStatus" NOT NULL,
    "assignedBrandProcessIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "isManualOverride" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RosterEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RosterCoverage" (
    "id" TEXT NOT NULL,
    "rosterRunId" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "brandProcessId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "isOperatingDay" BOOLEAN NOT NULL,
    "requiredStaff" INTEGER NOT NULL,
    "assignedStaff" INTEGER NOT NULL,
    "coverageStatus" "CoverageStatus" NOT NULL,
    "assignedEmployeeIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RosterCoverage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RosterConflict" (
    "id" TEXT NOT NULL,
    "rosterRunId" TEXT NOT NULL,
    "severity" "ConflictSeverity" NOT NULL,
    "category" "ConflictCategory" NOT NULL,
    "date" DATE,
    "brandId" TEXT,
    "brandProcessId" TEXT,
    "employeeId" TEXT,
    "title" TEXT NOT NULL,
    "explanation" TEXT NOT NULL,
    "suggestedAction" TEXT,
    "isResolved" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RosterConflict_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Pod_name_key" ON "Pod"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Employee_employeeCode_key" ON "Employee"("employeeCode");

-- CreateIndex
CREATE UNIQUE INDEX "Employee_email_key" ON "Employee"("email");

-- CreateIndex
CREATE INDEX "Employee_podId_idx" ON "Employee"("podId");

-- CreateIndex
CREATE UNIQUE INDEX "Shift_name_key" ON "Shift"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Brand_name_key" ON "Brand"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Brand_code_key" ON "Brand"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Process_name_key" ON "Process"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Process_code_key" ON "Process"("code");

-- CreateIndex
CREATE INDEX "BrandProcess_brandId_idx" ON "BrandProcess"("brandId");

-- CreateIndex
CREATE INDEX "BrandProcess_processId_idx" ON "BrandProcess"("processId");

-- CreateIndex
CREATE UNIQUE INDEX "BrandProcess_brandId_processId_key" ON "BrandProcess"("brandId", "processId");

-- CreateIndex
CREATE INDEX "StaffingOverride_brandProcessId_idx" ON "StaffingOverride"("brandProcessId");

-- CreateIndex
CREATE INDEX "StaffingOverride_specificDate_idx" ON "StaffingOverride"("specificDate");

-- CreateIndex
CREATE INDEX "Assignment_employeeId_idx" ON "Assignment"("employeeId");

-- CreateIndex
CREATE INDEX "Assignment_brandProcessId_idx" ON "Assignment"("brandProcessId");

-- CreateIndex
CREATE INDEX "PublicHoliday_date_idx" ON "PublicHoliday"("date");

-- CreateIndex
CREATE INDEX "PublicHoliday_brandId_idx" ON "PublicHoliday"("brandId");

-- CreateIndex
CREATE INDEX "LeaveOrCompOff_employeeId_startDate_endDate_idx" ON "LeaveOrCompOff"("employeeId", "startDate", "endDate");

-- CreateIndex
CREATE UNIQUE INDEX "RosterRun_year_month_key" ON "RosterRun"("year", "month");

-- CreateIndex
CREATE INDEX "RosterEntry_rosterRunId_date_idx" ON "RosterEntry"("rosterRunId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "RosterEntry_rosterRunId_employeeId_date_key" ON "RosterEntry"("rosterRunId", "employeeId", "date");

-- CreateIndex
CREATE INDEX "RosterCoverage_rosterRunId_date_idx" ON "RosterCoverage"("rosterRunId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "RosterCoverage_rosterRunId_brandProcessId_date_key" ON "RosterCoverage"("rosterRunId", "brandProcessId", "date");

-- CreateIndex
CREATE INDEX "RosterConflict_rosterRunId_severity_idx" ON "RosterConflict"("rosterRunId", "severity");

-- AddForeignKey
ALTER TABLE "Pod" ADD CONSTRAINT "Pod_podLeadId_fkey" FOREIGN KEY ("podLeadId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Employee" ADD CONSTRAINT "Employee_podId_fkey" FOREIGN KEY ("podId") REFERENCES "Pod"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BrandProcess" ADD CONSTRAINT "BrandProcess_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BrandProcess" ADD CONSTRAINT "BrandProcess_processId_fkey" FOREIGN KEY ("processId") REFERENCES "Process"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BrandProcess" ADD CONSTRAINT "BrandProcess_shiftId_fkey" FOREIGN KEY ("shiftId") REFERENCES "Shift"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StaffingOverride" ADD CONSTRAINT "StaffingOverride_brandProcessId_fkey" FOREIGN KEY ("brandProcessId") REFERENCES "BrandProcess"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Assignment" ADD CONSTRAINT "Assignment_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Assignment" ADD CONSTRAINT "Assignment_brandProcessId_fkey" FOREIGN KEY ("brandProcessId") REFERENCES "BrandProcess"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Assignment" ADD CONSTRAINT "Assignment_shiftId_fkey" FOREIGN KEY ("shiftId") REFERENCES "Shift"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PublicHoliday" ADD CONSTRAINT "PublicHoliday_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeaveOrCompOff" ADD CONSTRAINT "LeaveOrCompOff_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RosterEntry" ADD CONSTRAINT "RosterEntry_rosterRunId_fkey" FOREIGN KEY ("rosterRunId") REFERENCES "RosterRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RosterEntry" ADD CONSTRAINT "RosterEntry_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RosterCoverage" ADD CONSTRAINT "RosterCoverage_rosterRunId_fkey" FOREIGN KEY ("rosterRunId") REFERENCES "RosterRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RosterCoverage" ADD CONSTRAINT "RosterCoverage_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RosterCoverage" ADD CONSTRAINT "RosterCoverage_brandProcessId_fkey" FOREIGN KEY ("brandProcessId") REFERENCES "BrandProcess"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RosterConflict" ADD CONSTRAINT "RosterConflict_rosterRunId_fkey" FOREIGN KEY ("rosterRunId") REFERENCES "RosterRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RosterConflict" ADD CONSTRAINT "RosterConflict_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RosterConflict" ADD CONSTRAINT "RosterConflict_brandProcessId_fkey" FOREIGN KEY ("brandProcessId") REFERENCES "BrandProcess"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RosterConflict" ADD CONSTRAINT "RosterConflict_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;
