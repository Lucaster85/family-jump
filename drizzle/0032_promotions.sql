CREATE TABLE `promotion_products` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`promotion_id` char(26) character set ascii collate ascii_bin NOT NULL,
	`product_id` char(26) character set ascii collate ascii_bin NOT NULL,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	`created_by` char(26) character set ascii collate ascii_bin,
	`updated_by` char(26) character set ascii collate ascii_bin,
	CONSTRAINT `promotion_products_id` PRIMARY KEY(`id`),
	CONSTRAINT `promotion_products_unique` UNIQUE(`promotion_id`,`product_id`)
);
--> statement-breakpoint
CREATE TABLE `promotions` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`location_id` char(26) character set ascii collate ascii_bin,
	`name` varchar(80) NOT NULL,
	`public_description` varchar(200),
	`image_media_id` char(26) character set ascii collate ascii_bin,
	`show_on_web` boolean NOT NULL DEFAULT false,
	`type` varchar(30) NOT NULL,
	`buy_quantity` int,
	`pay_quantity` int,
	`percent` decimal(5,2),
	`amount` decimal(12,2),
	`min_quantity` int,
	`channel_web` boolean NOT NULL DEFAULT true,
	`channel_pos` boolean NOT NULL DEFAULT true,
	`weekdays` varchar(7) NOT NULL DEFAULT '1234567',
	`time_from` time,
	`time_to` time,
	`use_date_from` date,
	`use_date_to` date,
	`holiday_mode` varchar(30) NOT NULL DEFAULT 'as_weekday',
	`sale_starts_at` datetime(3),
	`sale_ends_at` datetime(3),
	`combinable` boolean NOT NULL DEFAULT false,
	`is_active` boolean NOT NULL DEFAULT true,
	`position` int NOT NULL,
	`archived_at` datetime(3),
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	`created_by` char(26) character set ascii collate ascii_bin,
	`updated_by` char(26) character set ascii collate ascii_bin,
	CONSTRAINT `promotions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `promotion_products` ADD CONSTRAINT `promotion_products_promotion_id_promotions_id_fk` FOREIGN KEY (`promotion_id`) REFERENCES `promotions`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `promotion_products` ADD CONSTRAINT `promotion_products_product_id_products_id_fk` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `promotions` ADD CONSTRAINT `promotions_location_id_locations_id_fk` FOREIGN KEY (`location_id`) REFERENCES `locations`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `promotions` ADD CONSTRAINT `promotions_image_media_id_media_assets_id_fk` FOREIGN KEY (`image_media_id`) REFERENCES `media_assets`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `promotion_products_product_idx` ON `promotion_products` (`product_id`);--> statement-breakpoint
CREATE INDEX `promotions_position_idx` ON `promotions` (`position`);--> statement-breakpoint
CREATE INDEX `promotions_active_idx` ON `promotions` (`is_active`,`archived_at`);--> statement-breakpoint
CREATE INDEX `promotions_location_idx` ON `promotions` (`location_id`);--> statement-breakpoint
CREATE INDEX `promotions_image_idx` ON `promotions` (`image_media_id`);