CREATE TABLE `price_rules` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`product_id` char(26) character set ascii collate ascii_bin NOT NULL,
	`location_id` char(26) character set ascii collate ascii_bin,
	`product_variant_id` char(26) character set ascii collate ascii_bin,
	`name` varchar(60) NOT NULL,
	`weekdays` varchar(7) NOT NULL DEFAULT '1234567',
	`time_from` time,
	`time_to` time,
	`date_from` date,
	`date_to` date,
	`holiday_mode` varchar(30) NOT NULL DEFAULT 'as_weekday',
	`price` decimal(12,2) NOT NULL,
	`position` int NOT NULL,
	`archived_at` datetime(3),
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	`created_by` char(26) character set ascii collate ascii_bin,
	`updated_by` char(26) character set ascii collate ascii_bin,
	CONSTRAINT `price_rules_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `price_rules` ADD CONSTRAINT `price_rules_product_id_products_id_fk` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `price_rules` ADD CONSTRAINT `price_rules_location_id_locations_id_fk` FOREIGN KEY (`location_id`) REFERENCES `locations`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `price_rules` ADD CONSTRAINT `price_rules_product_variant_id_product_variants_id_fk` FOREIGN KEY (`product_variant_id`) REFERENCES `product_variants`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `price_rules_product_idx` ON `price_rules` (`product_id`,`position`);--> statement-breakpoint
CREATE INDEX `price_rules_location_idx` ON `price_rules` (`location_id`);--> statement-breakpoint
CREATE INDEX `price_rules_variant_idx` ON `price_rules` (`product_variant_id`);--> statement-breakpoint
ALTER TABLE `product_price_history` ADD CONSTRAINT `product_price_history_price_rule_id_price_rules_id_fk` FOREIGN KEY (`price_rule_id`) REFERENCES `price_rules`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `product_price_history_rule_idx` ON `product_price_history` (`price_rule_id`);