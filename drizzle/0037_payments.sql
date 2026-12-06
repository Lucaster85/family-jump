CREATE TABLE `payment_intents` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`booking_id` char(26) character set ascii collate ascii_bin NOT NULL,
	`amount` decimal(12,2) NOT NULL,
	`provider` varchar(30) NOT NULL,
	`status` varchar(30) NOT NULL,
	`provider_payment_id` varchar(100),
	`checkout_url` varchar(500),
	`expires_at` datetime(3) NOT NULL,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	`created_by` char(26) character set ascii collate ascii_bin,
	`updated_by` char(26) character set ascii collate ascii_bin,
	CONSTRAINT `payment_intents_id` PRIMARY KEY(`id`),
	CONSTRAINT `payment_intents_provider_payment_unique` UNIQUE(`provider`,`provider_payment_id`)
);
--> statement-breakpoint
CREATE TABLE `payments` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`sale_id` char(26) character set ascii collate ascii_bin NOT NULL,
	`booking_id` char(26) character set ascii collate ascii_bin,
	`payment_intent_id` char(26) character set ascii collate ascii_bin,
	`amount` decimal(12,2) NOT NULL,
	`is_deposit` boolean NOT NULL DEFAULT false,
	`method` varchar(30) NOT NULL,
	`provider` varchar(30),
	`provider_payment_id` varchar(100),
	`business_date` date NOT NULL,
	`paid_at` datetime(3) NOT NULL,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	`created_by` char(26) character set ascii collate ascii_bin,
	`updated_by` char(26) character set ascii collate ascii_bin,
	CONSTRAINT `payments_id` PRIMARY KEY(`id`),
	CONSTRAINT `payments_intent_unique` UNIQUE(`payment_intent_id`)
);
--> statement-breakpoint
ALTER TABLE `payment_intents` ADD CONSTRAINT `payment_intents_booking_id_bookings_id_fk` FOREIGN KEY (`booking_id`) REFERENCES `bookings`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `payments` ADD CONSTRAINT `payments_sale_id_sales_id_fk` FOREIGN KEY (`sale_id`) REFERENCES `sales`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `payments` ADD CONSTRAINT `payments_booking_id_bookings_id_fk` FOREIGN KEY (`booking_id`) REFERENCES `bookings`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `payments` ADD CONSTRAINT `payments_payment_intent_id_payment_intents_id_fk` FOREIGN KEY (`payment_intent_id`) REFERENCES `payment_intents`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `payment_intents_booking_idx` ON `payment_intents` (`booking_id`);--> statement-breakpoint
CREATE INDEX `payment_intents_status_idx` ON `payment_intents` (`status`);--> statement-breakpoint
CREATE INDEX `payments_sale_idx` ON `payments` (`sale_id`);--> statement-breakpoint
CREATE INDEX `payments_booking_idx` ON `payments` (`booking_id`);