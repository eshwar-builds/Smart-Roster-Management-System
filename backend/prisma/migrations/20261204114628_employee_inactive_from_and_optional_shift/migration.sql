/*
  Warnings:

  - You are about to drop the column `maxConcurrentBrands` on the `Employee` table. All the data in the column will be lost.
  - You are about to drop the column `maxDailyShiftHours` on the `Employee` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "BrandProcess" ALTER COLUMN "shiftId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "Employee" DROP COLUMN "maxConcurrentBrands",
DROP COLUMN "maxDailyShiftHours",
ADD COLUMN     "inactiveFrom" DATE;
