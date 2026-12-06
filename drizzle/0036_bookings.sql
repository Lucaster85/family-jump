CREATE TABLE `booking_items` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`booking_id` char(26) character set ascii collate ascii_bin NOT NULL,
	`product_id` char(26) character set ascii collate ascii_bin NOT NULL,
	`zone_id` char(26) character set ascii collate ascii_bin NOT NULL,
	`starts_at` datetime(3) NOT NULL,
	`ends_at` datetime(3) NOT NULL,
	`slot_count` int NOT NULL,
	`persons` int NOT NULL,
	`status` varchar(30) NOT NULL DEFAULT 'active',
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	`created_by` char(26) character set ascii collate ascii_bin,
	`updated_by` char(26) character set ascii collate ascii_bin,
	CONSTRAINT `booking_items_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `booking_participants` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`booking_id` char(26) character set ascii collate ascii_bin NOT NULL,
	`participant_id` char(26) character set ascii collate ascii_bin NOT NULL,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	`created_by` char(26) character set ascii collate ascii_bin,
	`updated_by` char(26) character set ascii collate ascii_bin,
	CONSTRAINT `booking_participants_id` PRIMARY KEY(`id`),
	CONSTRAINT `booking_participants_unique` UNIQUE(`booking_id`,`participant_id`)
);
--> statement-breakpoint
CREATE TABLE `booking_slot_allocations` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`booking_item_id` char(26) character set ascii collate ascii_bin NOT NULL,
	`time_slot_id` char(26) character set ascii collate ascii_bin NOT NULL,
	`persons` int NOT NULL,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	`created_by` char(26) character set ascii collate ascii_bin,
	`updated_by` char(26) character set ascii collate ascii_bin,
	CONSTRAINT `booking_slot_allocations_id` PRIMARY KEY(`id`),
	CONSTRAINT `booking_slot_allocations_unique` UNIQUE(`booking_item_id`,`time_slot_id`)
);
--> statement-breakpoint
CREATE TABLE `bookings` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`code` varchar(10) NOT NULL,
	`location_id` char(26) character set ascii collate ascii_bin NOT NULL,
	`customer_id` char(26) character set ascii collate ascii_bin,
	`organization_id` char(26) character set ascii collate ascii_bin,
	`channel` varchar(30) NOT NULL,
	`status` varchar(30) NOT NULL,
	`held_until` datetime(3),
	`starts_at` datetime(3) NOT NULL,
	`business_date` date NOT NULL,
	`persons` int NOT NULL,
	`quote_snapshot` json,
	`notes` varchar(500),
	`cancelled_at` datetime(3),
	`cancel_reason` varchar(200),
	`expired_at` datetime(3),
	`reprogram_count` int NOT NULL DEFAULT 0,
	`customer_reprogram_count` int NOT NULL DEFAULT 0,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	`created_by` char(26) character set ascii collate ascii_bin,
	`updated_by` char(26) character set ascii collate ascii_bin,
	CONSTRAINT `bookings_id` PRIMARY KEY(`id`),
	CONSTRAINT `bookings_code_unique` UNIQUE(`code`)
);
--> statement-breakpoint
ALTER TABLE `booking_items` ADD CONSTRAINT `booking_items_booking_id_bookings_id_fk` FOREIGN KEY (`booking_id`) REFERENCES `bookings`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `booking_items` ADD CONSTRAINT `booking_items_product_id_products_id_fk` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `booking_items` ADD CONSTRAINT `booking_items_zone_id_zones_id_fk` FOREIGN KEY (`zone_id`) REFERENCES `zones`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `booking_participants` ADD CONSTRAINT `booking_participants_booking_id_bookings_id_fk` FOREIGN KEY (`booking_id`) REFERENCES `bookings`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `booking_participants` ADD CONSTRAINT `booking_participants_participant_id_participants_id_fk` FOREIGN KEY (`participant_id`) REFERENCES `participants`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `booking_slot_allocations` ADD CONSTRAINT `booking_slot_allocations_booking_item_id_booking_items_id_fk` FOREIGN KEY (`booking_item_id`) REFERENCES `booking_items`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `booking_slot_allocations` ADD CONSTRAINT `booking_slot_allocations_time_slot_id_time_slots_id_fk` FOREIGN KEY (`time_slot_id`) REFERENCES `time_slots`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `bookings` ADD CONSTRAINT `bookings_location_id_locations_id_fk` FOREIGN KEY (`location_id`) REFERENCES `locations`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `bookings` ADD CONSTRAINT `bookings_customer_id_customers_id_fk` FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `bookings` ADD CONSTRAINT `bookings_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `booking_items_booking_idx` ON `booking_items` (`booking_id`);--> statement-breakpoint
CREATE INDEX `booking_items_zone_start_idx` ON `booking_items` (`zone_id`,`starts_at`);--> statement-breakpoint
CREATE INDEX `booking_items_product_idx` ON `booking_items` (`product_id`);--> statement-breakpoint
CREATE INDEX `booking_participants_participant_idx` ON `booking_participants` (`participant_id`);--> statement-breakpoint
CREATE INDEX `booking_slot_allocations_slot_idx` ON `booking_slot_allocations` (`time_slot_id`);--> statement-breakpoint
CREATE INDEX `bookings_location_date_idx` ON `bookings` (`location_id`,`business_date`);--> statement-breakpoint
CREATE INDEX `bookings_customer_start_idx` ON `bookings` (`customer_id`,`starts_at`);--> statement-breakpoint
CREATE INDEX `bookings_status_held_idx` ON `bookings` (`status`,`held_until`);--> statement-breakpoint
CREATE INDEX `bookings_organization_idx` ON `bookings` (`organization_id`);--> statement-breakpoint
ALTER TABLE `consent_signatures` ADD CONSTRAINT `consent_signatures_booking_id_bookings_id_fk` FOREIGN KEY (`booking_id`) REFERENCES `bookings`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sales` ADD CONSTRAINT `sales_booking_id_bookings_id_fk` FOREIGN KEY (`booking_id`) REFERENCES `bookings`(`id`) ON DELETE no action ON UPDATE no action;