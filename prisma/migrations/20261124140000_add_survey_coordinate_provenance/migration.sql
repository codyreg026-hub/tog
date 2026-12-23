ALTER TABLE `SiteSurveyBooking`
    ADD COLUMN `coordinateSource` ENUM('GPS_DEVICE', 'MAP_PIN_SELECTED', 'UNVERIFIED') NOT NULL DEFAULT 'UNVERIFIED',
    ADD COLUMN `gpsAccuracyMeters` INTEGER NULL;

UPDATE `SiteSurveyBooking`
SET `latitude` = NULL,
    `longitude` = NULL,
    `gpsAccuracyMeters` = NULL
WHERE `coordinateSource` = 'UNVERIFIED';
