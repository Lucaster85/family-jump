CREATE TABLE `business_hours` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`location_id` char(26) character set ascii collate ascii_bin NOT NULL,
	`weekday` int NOT NULL,
	`opens_at` time NOT NULL,
	`closes_at` time NOT NULL,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	`created_by` char(26) character set ascii collate ascii_bin,
	`updated_by` char(26) character set ascii collate ascii_bin,
	CONSTRAINT `business_hours_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `calendar_exceptions` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`location_id` char(26) character set ascii collate ascii_bin NOT NULL,
	`date` date NOT NULL,
	`type` varchar(30) NOT NULL,
	`opens_at` time,
	`closes_at` time,
	`description` varchar(255),
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	`created_by` char(26) character set ascii collate ascii_bin,
	`updated_by` char(26) character set ascii collate ascii_bin,
	CONSTRAINT `calendar_exceptions_id` PRIMARY KEY(`id`),
	CONSTRAINT `calendar_exceptions_location_date_unique` UNIQUE(`location_id`,`date`)
);
--> statement-breakpoint
CREATE TABLE `holidays` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`date` date NOT NULL,
	`name` varchar(100) NOT NULL,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	`created_by` char(26) character set ascii collate ascii_bin,
	`updated_by` char(26) character set ascii collate ascii_bin,
	CONSTRAINT `holidays_id` PRIMARY KEY(`id`),
	CONSTRAINT `holidays_date_unique` UNIQUE(`date`)
);
--> statement-breakpoint
CREATE TABLE `locations` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`name` varchar(120) NOT NULL,
	`address` varchar(255),
	`phone` varchar(40),
	`timezone` varchar(60) NOT NULL DEFAULT 'America/Argentina/Buenos_Aires',
	`latitude` decimal(9,6),
	`longitude` decimal(9,6),
	`is_active` boolean NOT NULL DEFAULT true,
	`archived_at` datetime(3),
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	`created_by` char(26) character set ascii collate ascii_bin,
	`updated_by` char(26) character set ascii collate ascii_bin,
	CONSTRAINT `locations_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `business_hours` ADD CONSTRAINT `business_hours_location_id_locations_id_fk` FOREIGN KEY (`location_id`) REFERENCES `locations`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `calendar_exceptions` ADD CONSTRAINT `calendar_exceptions_location_id_locations_id_fk` FOREIGN KEY (`location_id`) REFERENCES `locations`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `business_hours_location_weekday_idx` ON `business_hours` (`location_id`,`weekday`);