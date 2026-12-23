-- DropForeignKey
ALTER TABLE `refund` DROP FOREIGN KEY `Refund_orderId_fkey`;

-- DropForeignKey
ALTER TABLE `refund` DROP FOREIGN KEY `Refund_processedById_fkey`;

-- DropIndex
DROP INDEX `Refund_orderId_createdAt_idx` ON `refund`;

-- DropIndex
DROP INDEX `Refund_processedById_fkey` ON `refund`;

-- AlterTable
ALTER TABLE `refund`
    ADD COLUMN `approvedAt` DATETIME(3) NULL,
    ADD COLUMN `approvedById` VARCHAR(191) NULL,
    ADD COLUMN `rejectionReason` TEXT NULL,
    ADD COLUMN `requestedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    ADD COLUMN `requestedById` VARCHAR(191) NULL,
    ADD COLUMN `status` ENUM('PENDING_APPROVAL', 'APPROVED', 'REJECTED') NOT NULL DEFAULT 'APPROVED';

-- Preserve completed refunds from the legacy single-step workflow.
UPDATE `refund`
SET `requestedById` = `processedById`,
    `approvedById` = `processedById`,
    `requestedAt` = `createdAt`,
    `approvedAt` = `createdAt`;

-- New requests default to pending; existing rows remain approved.
ALTER TABLE `refund`
    MODIFY COLUMN `requestedById` VARCHAR(191) NOT NULL,
    MODIFY COLUMN `status` ENUM('PENDING_APPROVAL', 'APPROVED', 'REJECTED') NOT NULL DEFAULT 'PENDING_APPROVAL',
    DROP COLUMN `createdAt`,
    DROP COLUMN `processedById`;

-- CreateIndex
CREATE INDEX `Refund_orderId_status_requestedAt_idx` ON `Refund`(`orderId`, `status`, `requestedAt`);

-- AddForeignKey
ALTER TABLE `Refund` ADD CONSTRAINT `Refund_requestedById_fkey` FOREIGN KEY (`requestedById`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Refund` ADD CONSTRAINT `Refund_approvedById_fkey` FOREIGN KEY (`approvedById`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
