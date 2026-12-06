CREATE TABLE `number_sequences` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`scope` varchar(60) NOT NULL,
	`last_number` int NOT NULL DEFAULT 0,
	`updated_at` datetime(3) NOT NULL,
	CONSTRAINT `number_sequences_id` PRIMARY KEY(`id`),
	CONSTRAINT `number_sequences_scope_unique` UNIQUE(`scope`)
);
--> statement-breakpoint
CREATE TABLE `sale_discounts` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`sale_id` char(26) character set ascii collate ascii_bin NOT NULL,
	`sale_item_id` char(26) character set ascii collate ascii_bin NOT NULL,
	`kind` varchar(30) NOT NULL,
	`promotion_id` char(26) character set ascii collate ascii_bin,
	`label` varchar(80) NOT NULL,
	`percent` decimal(5,2),
	`amount` decimal(12,2) NOT NULL,
	`scope` varchar(30) NOT NULL,
	`discount_group` char(26) character set ascii collate ascii_bin,
	`reason` varchar(200),
	`authorized_by` char(26) character set ascii collate ascii_bin,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	`created_by` char(26) character set ascii collate ascii_bin,
	`updated_by` char(26) character set ascii collate ascii_bin,
	CONSTRAINT `sale_discounts_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `sale_items` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`sale_id` char(26) character set ascii collate ascii_bin NOT NULL,
	`parent_item_id` char(26) character set ascii collate ascii_bin,
	`credits_item_id` char(26) character set ascii collate ascii_bin,
	`product_id` char(26) character set ascii collate ascii_bin NOT NULL,
	`product_variant_id` char(26) character set ascii collate ascii_bin,
	`product_name` varchar(120) NOT NULL,
	`variant_name` varchar(60),
	`business_unit_id` char(26) character set ascii collate ascii_bin NOT NULL,
	`vat_rate` varchar(10) NOT NULL,
	`quantity` int NOT NULL,
	`unit_list_price` decimal(12,2) NOT NULL,
	`list_total` decimal(12,2) NOT NULL,
	`discount_total` decimal(12,2) NOT NULL,
	`total` decimal(12,2) NOT NULL,
	`price_source` varchar(30) NOT NULL,
	`price_rule_name` varchar(60),
	`use_at` datetime(3),
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	`created_by` char(26) character set ascii collate ascii_bin,
	`updated_by` char(26) character set ascii collate ascii_bin,
	CONSTRAINT `sale_items_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `sales` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`kind` varchar(30) NOT NULL,
	`number` int NOT NULL,
	`credits_sale_id` char(26) character set ascii collate ascii_bin,
	`reason` varchar(200),
	`location_id` char(26) character set ascii collate ascii_bin NOT NULL,
	`booking_id` char(26) character set ascii collate ascii_bin,
	`business_date` date NOT NULL,
	`context` varchar(30) NOT NULL,
	`channel` varchar(30) NOT NULL,
	`customer_id` char(26) character set ascii collate ascii_bin,
	`organization_id` char(26) character set ascii collate ascii_bin,
	`list_total` decimal(12,2) NOT NULL,
	`discount_total` decimal(12,2) NOT NULL,
	`total` decimal(12,2) NOT NULL,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	`created_by` char(26) character set ascii collate ascii_bin,
	`updated_by` char(26) character set ascii collate ascii_bin,
	CONSTRAINT `sales_id` PRIMARY KEY(`id`),
	CONSTRAINT `sales_kind_number_unique` UNIQUE(`kind`,`number`),
	CONSTRAINT `sales_credits_sale_unique` UNIQUE(`credits_sale_id`)
);
--> statement-breakpoint
ALTER TABLE `sale_discounts` ADD CONSTRAINT `sale_discounts_sale_id_sales_id_fk` FOREIGN KEY (`sale_id`) REFERENCES `sales`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sale_discounts` ADD CONSTRAINT `sale_discounts_sale_item_id_sale_items_id_fk` FOREIGN KEY (`sale_item_id`) REFERENCES `sale_items`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sale_discounts` ADD CONSTRAINT `sale_discounts_promotion_id_promotions_id_fk` FOREIGN KEY (`promotion_id`) REFERENCES `promotions`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sale_items` ADD CONSTRAINT `sale_items_sale_id_sales_id_fk` FOREIGN KEY (`sale_id`) REFERENCES `sales`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sale_items` ADD CONSTRAINT `sale_items_parent_item_id_sale_items_id_fk` FOREIGN KEY (`parent_item_id`) REFERENCES `sale_items`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sale_items` ADD CONSTRAINT `sale_items_credits_item_id_sale_items_id_fk` FOREIGN KEY (`credits_item_id`) REFERENCES `sale_items`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sale_items` ADD CONSTRAINT `sale_items_product_id_products_id_fk` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sale_items` ADD CONSTRAINT `sale_items_product_variant_id_product_variants_id_fk` FOREIGN KEY (`product_variant_id`) REFERENCES `product_variants`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sale_items` ADD CONSTRAINT `sale_items_business_unit_id_business_units_id_fk` FOREIGN KEY (`business_unit_id`) REFERENCES `business_units`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sales` ADD CONSTRAINT `sales_credits_sale_id_sales_id_fk` FOREIGN KEY (`credits_sale_id`) REFERENCES `sales`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sales` ADD CONSTRAINT `sales_location_id_locations_id_fk` FOREIGN KEY (`location_id`) REFERENCES `locations`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sales` ADD CONSTRAINT `sales_customer_id_customers_id_fk` FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sales` ADD CONSTRAINT `sales_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `sale_discounts_sale_idx` ON `sale_discounts` (`sale_id`);--> statement-breakpoint
CREATE INDEX `sale_discounts_item_idx` ON `sale_discounts` (`sale_item_id`);--> statement-breakpoint
CREATE INDEX `sale_discounts_promotion_idx` ON `sale_discounts` (`promotion_id`);--> statement-breakpoint
CREATE INDEX `sale_items_sale_idx` ON `sale_items` (`sale_id`);--> statement-breakpoint
CREATE INDEX `sale_items_parent_idx` ON `sale_items` (`parent_item_id`);--> statement-breakpoint
CREATE INDEX `sale_items_credits_idx` ON `sale_items` (`credits_item_id`);--> statement-breakpoint
CREATE INDEX `sale_items_product_idx` ON `sale_items` (`product_id`);--> statement-breakpoint
CREATE INDEX `sale_items_variant_idx` ON `sale_items` (`product_variant_id`);--> statement-breakpoint
CREATE INDEX `sale_items_business_unit_idx` ON `sale_items` (`business_unit_id`);--> statement-breakpoint
CREATE INDEX `sales_business_date_idx` ON `sales` (`business_date`);--> statement-breakpoint
CREATE INDEX `sales_booking_idx` ON `sales` (`booking_id`);--> statement-breakpoint
CREATE INDEX `sales_customer_idx` ON `sales` (`customer_id`);--> statement-breakpoint
CREATE INDEX `sales_location_idx` ON `sales` (`location_id`);--> statement-breakpoint
CREATE INDEX `sales_organization_idx` ON `sales` (`organization_id`);