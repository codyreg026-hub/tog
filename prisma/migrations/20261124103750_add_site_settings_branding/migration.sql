-- AlterTable
ALTER TABLE `sitesettings` ADD COLUMN `brandColorHex` VARCHAR(7) NOT NULL DEFAULT '#38b6ff',
    ADD COLUMN `logoUrl` TEXT NULL;
