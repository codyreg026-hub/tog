ALTER TABLE `Order`
    MODIFY `status` ENUM(
        'PENDING',
        'PENDING_PAYMENT',
        'PENDING_CASH',
        'PAID',
        'DISPATCHED',
        'DELIVERED',
        'PROCESSING',
        'COMPLETED',
        'CANCELLED'
    ) NOT NULL DEFAULT 'PENDING',
    ADD COLUMN `cashReceiptReference` VARCHAR(191) NULL;

ALTER TABLE `SiteSurveyBooking`
    ADD COLUMN `assignedTechnicianId` VARCHAR(191) NULL,
    ADD COLUMN `technicianNotes` TEXT NULL,
    ADD INDEX `SiteSurveyBooking_assignedTechnicianId_status_idx` (`assignedTechnicianId`, `status`);

ALTER TABLE `SiteSurveyBooking`
    ADD CONSTRAINT `SiteSurveyBooking_assignedTechnicianId_fkey`
    FOREIGN KEY (`assignedTechnicianId`) REFERENCES `User`(`id`)
    ON DELETE SET NULL ON UPDATE CASCADE;
