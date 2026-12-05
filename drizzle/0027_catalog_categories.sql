CREATE TABLE `business_units` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`name` varchar(60) NOT NULL,
	`position` int NOT NULL,
	`archived_at` datetime(3),
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	`created_by` char(26) character set ascii collate ascii_bin,
	`updated_by` char(26) character set ascii collate ascii_bin,
	CONSTRAINT `business_units_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `product_categories` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`name` varchar(60) NOT NULL,
	`parent_id` char(26) character set ascii collate ascii_bin,
	`default_business_unit_id` char(26) character set ascii collate ascii_bin,
	`position` int NOT NULL,
	`archived_at` datetime(3),
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	`created_by` char(26) character set ascii collate ascii_bin,
	`updated_by` char(26) character set ascii collate ascii_bin,
	CONSTRAINT `product_categories_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `product_categories` ADD CONSTRAINT `product_categories_parent_id_product_categories_id_fk` FOREIGN KEY (`parent_id`) REFERENCES `product_categories`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `product_categories` ADD CONSTRAINT `product_categories_business_unit_fk` FOREIGN KEY (`default_business_unit_id`) REFERENCES `business_units`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `business_units_position_idx` ON `business_units` (`position`);--> statement-breakpoint
CREATE INDEX `product_categories_parent_idx` ON `product_categories` (`parent_id`,`position`);--> statement-breakpoint
CREATE INDEX `product_categories_business_unit_idx` ON `product_categories` (`default_business_unit_id`);