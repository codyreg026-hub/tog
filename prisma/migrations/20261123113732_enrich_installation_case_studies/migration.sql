-- AlterTable
ALTER TABLE `installationcasestudy` ADD COLUMN `estimatedMonthlyKplcSavingsKsh` DECIMAL(10, 2) NULL,
    ADD COLUMN `installedEquipment` JSON NULL,
    ADD COLUMN `performanceMetrics` JSON NULL,
    ADD COLUMN `problem` TEXT NULL,
    ADD COLUMN `solution` TEXT NULL,
    ADD COLUMN `systemSizeKva` DECIMAL(6, 2) NULL;
