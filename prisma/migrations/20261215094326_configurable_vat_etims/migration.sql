-- AlterTable
ALTER TABLE `Order` ADD COLUMN `etimsCreditNoteNumber` VARCHAR(191) NULL,
    ADD COLUMN `etimsInvoiceNumber` VARCHAR(191) NULL,
    ADD COLUMN `etimsIssuedAt` DATETIME(3) NULL,
    ADD COLUMN `etimsIssuedById` VARCHAR(191) NULL,
    ADD COLUMN `pricesIncludeVat` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `standardVatRateBps` INTEGER NOT NULL DEFAULT 1600,
    ADD COLUMN `taxSummaryJson` TEXT NULL;

-- AlterTable
ALTER TABLE `Quote` ADD COLUMN `pricesIncludeVat` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `standardVatRateBps` INTEGER NOT NULL DEFAULT 1600,
    ADD COLUMN `taxSummaryJson` TEXT NULL;

-- AlterTable
ALTER TABLE `SiteSettings` ADD COLUMN `pricesIncludeVat` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `standardVatRateBps` INTEGER NOT NULL DEFAULT 1600;

-- Backfill the legacy pricing mode into the new explicit VAT-inclusion snapshots.
UPDATE `Order`
SET `pricesIncludeVat` = (`vatPricingMode` <> 'TAX_EXCLUSIVE');

UPDATE `Quote`
SET `pricesIncludeVat` = (`vatPricingMode` <> 'TAX_EXCLUSIVE');

UPDATE `SiteSettings`
SET `pricesIncludeVat` = (`vatPricingMode` <> 'TAX_EXCLUSIVE');

-- CreateIndex
CREATE INDEX `Order_etimsIssuedById_idx` ON `Order`(`etimsIssuedById`);

-- AddForeignKey
ALTER TABLE `Order` ADD CONSTRAINT `Order_etimsIssuedById_fkey` FOREIGN KEY (`etimsIssuedById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
