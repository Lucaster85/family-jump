CREATE TABLE `slot_blocks` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`location_id` char(26) character set ascii collate ascii_bin NOT NULL,
	`zone_id` char(26) character set ascii collate ascii_bin,
	`date_from` date NOT NULL,
	`date_to` date NOT NULL,
	`time_from` time,
	`time_to` time,
	`seats` int,
	`reason` varchar(120) NOT NULL,
	`archived_at` datetime(3),
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	`created_by` char(26) character set ascii collate ascii_bin,
	`updated_by` char(26) character set ascii collate ascii_bin,
	CONSTRAINT `slot_blocks_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `time_slots` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`location_id` char(26) character set ascii collate ascii_bin NOT NULL,
	`zone_id` char(26) character set ascii collate ascii_bin NOT NULL,
	`business_date` date NOT NULL,
	`starts_at` datetime(3) NOT NULL,
	`ends_at` datetime(3) NOT NULL,
	`turnover_minutes` int NOT NULL,
	`capacity` int NOT NULL,
	`blocked_seats` int NOT NULL DEFAULT 0,
	`occupied` int NOT NULL DEFAULT 0,
	`outside_hours` boolean NOT NULL DEFAULT false,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	`created_by` char(26) character set ascii collate ascii_bin,
	`updated_by` char(26) character set ascii collate ascii_bin,
	CONSTRAINT `time_slots_id` PRIMARY KEY(`id`),
	CONSTRAINT `time_slots_zone_start_unique` UNIQUE(`zone_id`,`starts_at`)
);
--> statement-breakpoint
ALTER TABLE `slot_blocks` ADD CONSTRAINT `slot_blocks_location_id_locations_id_fk` FOREIGN KEY (`location_id`) REFERENCES `locations`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `slot_blocks` ADD CONSTRAINT `slot_blocks_zone_id_zones_id_fk` FOREIGN KEY (`zone_id`) REFERENCES `zones`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `time_slots` ADD CONSTRAINT `time_slots_location_id_locations_id_fk` FOREIGN KEY (`location_id`) REFERENCES `locations`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `time_slots` ADD CONSTRAINT `time_slots_zone_id_zones_id_fk` FOREIGN KEY (`zone_id`) REFERENCES `zones`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `slot_blocks_location_idx` ON `slot_blocks` (`location_id`,`date_from`);--> statement-breakpoint
CREATE INDEX `slot_blocks_zone_idx` ON `slot_blocks` (`zone_id`);--> statement-breakpoint
CREATE INDEX `time_slots_location_date_idx` ON `time_slots` (`location_id`,`business_date`);--> statement-breakpoint
CREATE INDEX `time_slots_date_zone_idx` ON `time_slots` (`business_date`,`zone_id`);