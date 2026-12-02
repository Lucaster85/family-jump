CREATE TABLE `customer_participants` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`customer_id` char(26) character set ascii collate ascii_bin NOT NULL,
	`participant_id` char(26) character set ascii collate ascii_bin NOT NULL,
	`relationship` varchar(30) NOT NULL,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	`created_by` char(26) character set ascii collate ascii_bin,
	`updated_by` char(26) character set ascii collate ascii_bin,
	CONSTRAINT `customer_participants_id` PRIMARY KEY(`id`),
	CONSTRAINT `customer_participants_unique` UNIQUE(`customer_id`,`participant_id`)
);
--> statement-breakpoint
CREATE TABLE `customers` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`first_name` varchar(80) NOT NULL,
	`last_name` varchar(80) NOT NULL,
	`document_type` varchar(30),
	`document_number` varchar(30),
	`document_normalized` varchar(30),
	`email` varchar(190),
	`email_normalized` varchar(190),
	`phone` varchar(40),
	`phone_normalized` varchar(20),
	`birth_date` date,
	`user_id` char(26) character set ascii collate ascii_bin,
	`source` varchar(30) NOT NULL,
	`imported_points` int,
	`notes` text,
	`merged_into_id` char(26) character set ascii collate ascii_bin,
	`merged_at` datetime(3),
	`archived_at` datetime(3),
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	`created_by` char(26) character set ascii collate ascii_bin,
	`updated_by` char(26) character set ascii collate ascii_bin,
	CONSTRAINT `customers_id` PRIMARY KEY(`id`),
	CONSTRAINT `customers_user_id_unique` UNIQUE(`user_id`)
);
--> statement-breakpoint
CREATE TABLE `participants` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`first_name` varchar(80) NOT NULL,
	`last_name` varchar(80) NOT NULL,
	`birth_date` date,
	`document_type` varchar(30),
	`document_number` varchar(30),
	`document_normalized` varchar(30),
	`notes` text,
	`merged_into_id` char(26) character set ascii collate ascii_bin,
	`merged_at` datetime(3),
	`archived_at` datetime(3),
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	`created_by` char(26) character set ascii collate ascii_bin,
	`updated_by` char(26) character set ascii collate ascii_bin,
	CONSTRAINT `participants_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `customer_participants` ADD CONSTRAINT `customer_participants_customer_id_customers_id_fk` FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `customer_participants` ADD CONSTRAINT `customer_participants_participant_id_participants_id_fk` FOREIGN KEY (`participant_id`) REFERENCES `participants`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `customers` ADD CONSTRAINT `customers_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `customers` ADD CONSTRAINT `customers_merged_into_id_customers_id_fk` FOREIGN KEY (`merged_into_id`) REFERENCES `customers`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `participants` ADD CONSTRAINT `participants_merged_into_id_participants_id_fk` FOREIGN KEY (`merged_into_id`) REFERENCES `participants`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `customer_participants_participant_idx` ON `customer_participants` (`participant_id`);--> statement-breakpoint
CREATE INDEX `customers_name_idx` ON `customers` (`last_name`,`first_name`);--> statement-breakpoint
CREATE INDEX `customers_document_idx` ON `customers` (`document_normalized`);--> statement-breakpoint
CREATE INDEX `customers_email_idx` ON `customers` (`email_normalized`);--> statement-breakpoint
CREATE INDEX `customers_phone_idx` ON `customers` (`phone_normalized`);--> statement-breakpoint
CREATE INDEX `customers_merged_into_idx` ON `customers` (`merged_into_id`);--> statement-breakpoint
CREATE INDEX `participants_name_idx` ON `participants` (`last_name`,`first_name`);--> statement-breakpoint
CREATE INDEX `participants_document_idx` ON `participants` (`document_normalized`);