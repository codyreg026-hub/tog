-- CreateTable
CREATE TABLE `SiteSettings` (
    `id` VARCHAR(191) NOT NULL DEFAULT 'default',
    `companyName` VARCHAR(191) NOT NULL,
    `tagline` VARCHAR(191) NOT NULL,
    `logoSubtext` VARCHAR(191) NOT NULL,
    `announcementEnabled` BOOLEAN NOT NULL DEFAULT true,
    `announcementText` TEXT NOT NULL,
    `announcementCtaLabel` VARCHAR(191) NOT NULL,
    `announcementCtaHref` VARCHAR(191) NOT NULL,
    `salesPhone` VARCHAR(32) NOT NULL,
    `supportPhone` VARCHAR(32) NOT NULL,
    `whatsappNumber` VARCHAR(32) NOT NULL,
    `supportEmail` VARCHAR(191) NOT NULL,
    `headOfficeAddress` TEXT NOT NULL,
    `operatingHours` TEXT NOT NULL,
    `mpesaPaybillOrTill` VARCHAR(191) NOT NULL,
    `epraLicenseNumber` VARCHAR(191) NOT NULL,
    `warrantyHighlightText` TEXT NOT NULL,
    `serviceCountiesJson` TEXT NOT NULL,
    `socialLinksJson` TEXT NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
