-- AlterTable
ALTER TABLE `order` ADD COLUMN `privacyConsentAt` DATETIME(3) NULL,
    ADD COLUMN `privacyNoticeVersion` VARCHAR(32) NULL;

-- AlterTable
ALTER TABLE `sitesurveybooking` ADD COLUMN `locationConsentAt` DATETIME(3) NULL,
    ADD COLUMN `privacyConsentAt` DATETIME(3) NULL,
    ADD COLUMN `privacyNoticeVersion` VARCHAR(32) NULL;

-- AlterTable
ALTER TABLE `user` ADD COLUMN `privacyConsentAt` DATETIME(3) NULL,
    ADD COLUMN `privacyNoticeVersion` VARCHAR(32) NULL;

-- CreateTable
CREATE TABLE `OrderInstallation` (
    `id` VARCHAR(191) NOT NULL,
    `orderId` VARCHAR(191) NOT NULL,
    `commissioningStatus` ENUM('NOT_STARTED', 'IN_PROGRESS', 'COMMISSIONED', 'HANDED_OVER') NOT NULL DEFAULT 'NOT_STARTED',
    `commissionedAt` DATETIME(3) NULL,
    `handedOverAt` DATETIME(3) NULL,
    `warrantyStartAt` DATETIME(3) NULL,
    `warrantyEndAt` DATETIME(3) NULL,
    `warrantyNotes` TEXT NULL,
    `handoverNotes` TEXT NULL,
    `updatedById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `OrderInstallation_orderId_key`(`orderId`),
    INDEX `OrderInstallation_updatedById_idx`(`updatedById`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `OrderEquipmentSerial` (
    `id` VARCHAR(191) NOT NULL,
    `installationId` VARCHAR(191) NOT NULL,
    `equipmentType` ENUM('INVERTER', 'BATTERY', 'SOLAR_PANEL') NOT NULL,
    `serialNumber` VARCHAR(191) NOT NULL,

    INDEX `OrderEquipmentSerial_installationId_equipmentType_idx`(`installationId`, `equipmentType`),
    UNIQUE INDEX `OrderEquipmentSerial_installationId_equipmentType_serialNumb_key`(`installationId`, `equipmentType`, `serialNumber`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `OrderInstallation` ADD CONSTRAINT `OrderInstallation_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `Order`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `OrderInstallation` ADD CONSTRAINT `OrderInstallation_updatedById_fkey` FOREIGN KEY (`updatedById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `OrderEquipmentSerial` ADD CONSTRAINT `OrderEquipmentSerial_installationId_fkey` FOREIGN KEY (`installationId`) REFERENCES `OrderInstallation`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
