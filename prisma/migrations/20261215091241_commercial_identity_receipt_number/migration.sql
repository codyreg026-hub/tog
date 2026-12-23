ALTER TABLE `sitesettings`
    MODIFY COLUMN `companyKraPin` VARCHAR(32) NULL;

ALTER TABLE `order`
    ADD COLUMN `receiptNumber` VARCHAR(255) NULL;

UPDATE `order`
SET `receiptNumber` = CONCAT(
    'RCP-',
    YEAR(COALESCE(`paidAt`, `createdAt`)),
    '-',
    `orderNumber`
)
WHERE `status` IN ('PAID', 'DISPATCHED', 'DELIVERED', 'PROCESSING', 'COMPLETED')
   OR `cancelledAfterPayment` = true;

CREATE UNIQUE INDEX `Order_receiptNumber_key` ON `order`(`receiptNumber`);
