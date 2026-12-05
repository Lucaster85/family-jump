CREATE TABLE `product_price_history` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`product_id` char(26) character set ascii collate ascii_bin NOT NULL,
	`product_variant_id` char(26) character set ascii collate ascii_bin,
	`price_rule_id` char(26) character set ascii collate ascii_bin,
	`change` varchar(30) NOT NULL,
	`price` decimal(12,2),
	`summary` varchar(250) NOT NULL,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	`created_by` char(26) character set ascii collate ascii_bin,
	`updated_by` char(26) character set ascii collate ascii_bin,
	CONSTRAINT `product_price_history_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `product_variants` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`product_id` char(26) character set ascii collate ascii_bin NOT NULL,
	`name` varchar(60) NOT NULL,
	`price` decimal(12,2),
	`is_active` boolean NOT NULL DEFAULT true,
	`position` int NOT NULL,
	`archived_at` datetime(3),
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	`created_by` char(26) character set ascii collate ascii_bin,
	`updated_by` char(26) character set ascii collate ascii_bin,
	CONSTRAINT `product_variants_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `products` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`name` varchar(120) NOT NULL,
	`short_description` varchar(200),
	`description` text,
	`type` varchar(30) NOT NULL,
	`category_id` char(26) character set ascii collate ascii_bin NOT NULL,
	`business_unit_id` char(26) character set ascii collate ascii_bin NOT NULL,
	`base_price` decimal(12,2) NOT NULL,
	`vat_rate` varchar(10) NOT NULL DEFAULT '21',
	`sku` varchar(40),
	`image_media_id` char(26) character set ascii collate ascii_bin,
	`sell_web` boolean NOT NULL DEFAULT false,
	`sell_pos` boolean NOT NULL DEFAULT true,
	`position` int NOT NULL,
	`archived_at` datetime(3),
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	`created_by` char(26) character set ascii collate ascii_bin,
	`updated_by` char(26) character set ascii collate ascii_bin,
	CONSTRAINT `products_id` PRIMARY KEY(`id`),
	CONSTRAINT `products_sku_unique` UNIQUE(`sku`)
);
--> statement-breakpoint
ALTER TABLE `product_price_history` ADD CONSTRAINT `product_price_history_product_id_products_id_fk` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `product_price_history` ADD CONSTRAINT `product_price_history_product_variant_id_product_variants_id_fk` FOREIGN KEY (`product_variant_id`) REFERENCES `product_variants`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `product_variants` ADD CONSTRAINT `product_variants_product_id_products_id_fk` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `products` ADD CONSTRAINT `products_category_id_product_categories_id_fk` FOREIGN KEY (`category_id`) REFERENCES `product_categories`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `products` ADD CONSTRAINT `products_business_unit_id_business_units_id_fk` FOREIGN KEY (`business_unit_id`) REFERENCES `business_units`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `products` ADD CONSTRAINT `products_image_media_id_media_assets_id_fk` FOREIGN KEY (`image_media_id`) REFERENCES `media_assets`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `product_price_history_product_idx` ON `product_price_history` (`product_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `product_price_history_variant_idx` ON `product_price_history` (`product_variant_id`);--> statement-breakpoint
CREATE INDEX `product_variants_product_idx` ON `product_variants` (`product_id`,`position`);--> statement-breakpoint
CREATE INDEX `products_category_idx` ON `products` (`category_id`,`position`);--> statement-breakpoint
CREATE INDEX `products_business_unit_idx` ON `products` (`business_unit_id`);--> statement-breakpoint
CREATE INDEX `products_type_idx` ON `products` (`type`);--> statement-breakpoint
CREATE INDEX `products_name_idx` ON `products` (`name`);--> statement-breakpoint
CREATE INDEX `products_image_idx` ON `products` (`image_media_id`);