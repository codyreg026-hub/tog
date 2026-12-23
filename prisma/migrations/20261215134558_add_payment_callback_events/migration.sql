-- CreateTable
CREATE TABLE `OrderPaymentEvent` (
    `id` VARCHAR(191) NOT NULL,
    `orderId` VARCHAR(191) NOT NULL,
    `checkoutRequestId` VARCHAR(191) NOT NULL,
    `outcome` ENUM('MPESA_PAYMENT_CONFIRMED', 'MPESA_PAYMENT_FAILED') NOT NULL,
    `resultCode` VARCHAR(16) NOT NULL,
    `amount` DECIMAL(10, 2) NULL,
    `mpesaReceiptNumber` VARCHAR(64) NULL,
    `receivedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `OrderPaymentEvent_checkoutRequestId_key`(`checkoutRequestId`),
    UNIQUE INDEX `OrderPaymentEvent_mpesaReceiptNumber_key`(`mpesaReceiptNumber`),
    INDEX `OrderPaymentEvent_orderId_receivedAt_idx`(`orderId`, `receivedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `OrderPaymentEvent` ADD CONSTRAINT `OrderPaymentEvent_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `Order`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
