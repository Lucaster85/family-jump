CREATE TABLE `jump_products` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`product_id` char(26) character set ascii collate ascii_bin NOT NULL,
	`zone_id` char(26) character set ascii collate ascii_bin NOT NULL,
	`slot_count` int NOT NULL DEFAULT 1,
	`persons_per_unit` int NOT NULL DEFAULT 1,
	`requires_consent` boolean NOT NULL DEFAULT true,
	`arrival_minutes` int NOT NULL,
	`min_age` int,
	`max_age` int,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	`created_by` char(26) character set ascii collate ascii_bin,
	`updated_by` char(26) character set ascii collate ascii_bin,
	CONSTRAINT `jump_products_id` PRIMARY KEY(`id`),
	CONSTRAINT `jump_products_product_unique` UNIQUE(`product_id`)
);
--> statement-breakpoint
CREATE TABLE `slot_templates` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`zone_id` char(26) character set ascii collate ascii_bin NOT NULL,
	`name` varchar(60) NOT NULL,
	`weekdays` varchar(7) NOT NULL DEFAULT '1234567',
	`time_from` time,
	`time_to` time,
	`date_from` date,
	`date_to` date,
	`holiday_mode` varchar(30) NOT NULL DEFAULT 'as_weekday',
	`capacity` int,
	`turnover_minutes` int,
	`position` int NOT NULL,
	`archived_at` datetime(3),
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	`created_by` char(26) character set ascii collate ascii_bin,
	`updated_by` char(26) character set ascii collate ascii_bin,
	CONSTRAINT `slot_templates_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `zones` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`location_id` char(26) character set ascii collate ascii_bin NOT NULL,
	`name` varchar(60) NOT NULL,
	`capacity` int NOT NULL,
	`turnover_minutes` int NOT NULL DEFAULT 10,
	`color` varchar(20) NOT NULL DEFAULT 'blue',
	`position` int NOT NULL,
	`archived_at` datetime(3),
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	`created_by` char(26) character set ascii collate ascii_bin,
	`updated_by` char(26) character set ascii collate ascii_bin,
	CONSTRAINT `zones_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `jump_products` ADD CONSTRAINT `jump_products_product_id_products_id_fk` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `jump_products` ADD CONSTRAINT `jump_products_zone_id_zones_id_fk` FOREIGN KEY (`zone_id`) REFERENCES `zones`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `slot_templates` ADD CONSTRAINT `slot_templates_zone_id_zones_id_fk` FOREIGN KEY (`zone_id`) REFERENCES `zones`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `zones` ADD CONSTRAINT `zones_location_id_locations_id_fk` FOREIGN KEY (`location_id`) REFERENCES `locations`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `jump_products_zone_idx` ON `jump_products` (`zone_id`);--> statement-breakpoint
CREATE INDEX `slot_templates_zone_idx` ON `slot_templates` (`zone_id`,`position`);--> statement-breakpoint
CREATE INDEX `zones_location_idx` ON `zones` (`location_id`,`position`);