CREATE TABLE `bundle_group_options` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`bundle_group_id` char(26) character set ascii collate ascii_bin NOT NULL,
	`product_id` char(26) character set ascii collate ascii_bin NOT NULL,
	`product_variant_id` char(26) character set ascii collate ascii_bin,
	`quantity` decimal(10,3) NOT NULL,
	`quantity_basis` varchar(30) NOT NULL,
	`surcharge` decimal(12,2) NOT NULL DEFAULT '0.00',
	`is_default` boolean NOT NULL DEFAULT false,
	`position` int NOT NULL,
	`archived_at` datetime(3),
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	`created_by` char(26) character set ascii collate ascii_bin,
	`updated_by` char(26) character set ascii collate ascii_bin,
	CONSTRAINT `bundle_group_options_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `bundle_groups` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`bundle_product_id` char(26) character set ascii collate ascii_bin NOT NULL,
	`name` varchar(60) NOT NULL,
	`min_choices` int NOT NULL,
	`max_choices` int NOT NULL,
	`position` int NOT NULL,
	`archived_at` datetime(3),
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	`created_by` char(26) character set ascii collate ascii_bin,
	`updated_by` char(26) character set ascii collate ascii_bin,
	CONSTRAINT `bundle_groups_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `bundle_group_options` ADD CONSTRAINT `bundle_group_options_bundle_group_id_bundle_groups_id_fk` FOREIGN KEY (`bundle_group_id`) REFERENCES `bundle_groups`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `bundle_group_options` ADD CONSTRAINT `bundle_group_options_product_id_products_id_fk` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `bundle_group_options` ADD CONSTRAINT `bundle_group_options_product_variant_id_product_variants_id_fk` FOREIGN KEY (`product_variant_id`) REFERENCES `product_variants`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `bundle_groups` ADD CONSTRAINT `bundle_groups_bundle_product_id_products_id_fk` FOREIGN KEY (`bundle_product_id`) REFERENCES `products`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `bundle_group_options_group_idx` ON `bundle_group_options` (`bundle_group_id`,`position`);--> statement-breakpoint
CREATE INDEX `bundle_group_options_product_idx` ON `bundle_group_options` (`product_id`);--> statement-breakpoint
CREATE INDEX `bundle_group_options_variant_idx` ON `bundle_group_options` (`product_variant_id`);--> statement-breakpoint
CREATE INDEX `bundle_groups_product_idx` ON `bundle_groups` (`bundle_product_id`,`position`);