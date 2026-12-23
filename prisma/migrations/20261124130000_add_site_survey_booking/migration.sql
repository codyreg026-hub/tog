CREATE TABLE `SiteSurveyBooking` (
    `id` VARCHAR(191) NOT NULL,
    `bookingReference` VARCHAR(32) NOT NULL,
    `customerId` VARCHAR(191) NULL,
    `customerName` VARCHAR(191) NOT NULL,
    `customerEmail` VARCHAR(191) NOT NULL,
    `customerPhone` VARCHAR(32) NOT NULL,
    `county` VARCHAR(191) NOT NULL,
    `townOrEstate` VARCHAR(191) NOT NULL,
    `propertyAddress` TEXT NOT NULL,
    `propertyType` ENUM('RESIDENTIAL', 'COMMERCIAL', 'AGRICULTURAL_BOREHOLE') NOT NULL,
    `roofType` ENUM('IRON_SHEETS', 'CLAY_CONCRETE_TILES', 'FLAT_CONCRETE_SLAB', 'GROUND_MOUNT') NOT NULL,
    `monthlyBillKes` DECIMAL(10, 2) NULL,
    `preferredDate` DATE NOT NULL,
    `recommendedInverterKva` DECIMAL(6, 2) NULL,
    `recommendedBatteryKwh` DECIMAL(8, 2) NULL,
    `recommendedSolarKw` DECIMAL(8, 2) NULL,
    `preferredKitSlug` VARCHAR(191) NULL,
    `notes` TEXT NULL,
    `latitude` DECIMAL(10, 7) NULL,
    `longitude` DECIMAL(10, 7) NULL,
    `status` ENUM('REQUESTED', 'SCHEDULED', 'ASSIGNED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED') NOT NULL DEFAULT 'REQUESTED',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `SiteSurveyBooking_bookingReference_key`(`bookingReference`),
    INDEX `SiteSurveyBooking_customerId_createdAt_idx`(`customerId`, `createdAt`),
    INDEX `SiteSurveyBooking_status_preferredDate_idx`(`status`, `preferredDate`),
    INDEX `SiteSurveyBooking_county_idx`(`county`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `SiteSurveyBooking`
    ADD CONSTRAINT `SiteSurveyBooking_customerId_fkey`
    FOREIGN KEY (`customerId`) REFERENCES `User`(`id`)
    ON DELETE SET NULL ON UPDATE CASCADE;
