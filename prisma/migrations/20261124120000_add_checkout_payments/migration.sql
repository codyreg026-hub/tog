-- Preserve existing order history while adding contact and delivery details.
ALTER TABLE `order` DROP FOREIGN KEY `Order_customerId_fkey`;

ALTER TABLE `order`
    ADD COLUMN `checkoutTokenHash` VARCHAR(64) NULL,
    ADD COLUMN `customerEmail` VARCHAR(191) NULL,
    ADD COLUMN `customerName` VARCHAR(191) NULL,
    ADD COLUMN `customerPhone` VARCHAR(32) NULL,
    ADD COLUMN `deliveryAddress` TEXT NULL,
    ADD COLUMN `deliveryCounty` VARCHAR(191) NULL,
    ADD COLUMN `mpesaCheckoutRequestId` VARCHAR(191) NULL,
    ADD COLUMN `mpesaReceiptNumber` VARCHAR(64) NULL,
    MODIFY `customerId` VARCHAR(191) NULL,
    MODIFY `status` ENUM('PENDING', 'PENDING_PAYMENT', 'PENDING_CASH', 'PAID', 'PROCESSING', 'COMPLETED', 'CANCELLED') NOT NULL DEFAULT 'PENDING';

UPDATE `order` AS o
LEFT JOIN `User` AS u ON u.`id` = o.`customerId`
SET o.`customerName` = COALESCE(u.`name`, ''),
    o.`customerEmail` = COALESCE(u.`email`, ''),
    o.`customerPhone` = COALESCE(u.`phone`, ''),
    o.`deliveryAddress` = '',
    o.`deliveryCounty` = '';

ALTER TABLE `order`
    MODIFY `customerEmail` VARCHAR(191) NOT NULL,
    MODIFY `customerName` VARCHAR(191) NOT NULL,
    MODIFY `customerPhone` VARCHAR(32) NOT NULL,
    MODIFY `deliveryAddress` TEXT NOT NULL,
    MODIFY `deliveryCounty` VARCHAR(191) NOT NULL;

ALTER TABLE `orderitem`
    ADD COLUMN `includedProductItemsJson` TEXT NULL,
    ADD COLUMN `itemType` ENUM('PRODUCT', 'KIT') NOT NULL DEFAULT 'PRODUCT',
    ADD COLUMN `kitId` VARCHAR(191) NULL,
    MODIFY `productId` VARCHAR(191) NULL;

CREATE UNIQUE INDEX `Order_mpesaCheckoutRequestId_key` ON `Order`(`mpesaCheckoutRequestId`);
CREATE UNIQUE INDEX `Order_mpesaReceiptNumber_key` ON `Order`(`mpesaReceiptNumber`);
CREATE INDEX `OrderItem_kitId_idx` ON `OrderItem`(`kitId`);

ALTER TABLE `order`
    ADD CONSTRAINT `Order_customerId_fkey`
    FOREIGN KEY (`customerId`) REFERENCES `User`(`id`)
    ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `orderitem`
    ADD CONSTRAINT `OrderItem_kitId_fkey`
    FOREIGN KEY (`kitId`) REFERENCES `SolarKit`(`id`)
    ON DELETE RESTRICT ON UPDATE CASCADE;
