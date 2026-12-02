CREATE TABLE `customer_link_requests` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`user_id` char(26) character set ascii collate ascii_bin NOT NULL,
	`customer_id` char(26) character set ascii collate ascii_bin NOT NULL,
	`requester_customer_id` char(26) character set ascii collate ascii_bin,
	`method` varchar(30) NOT NULL,
	`status` varchar(30) NOT NULL,
	`code_hash` varchar(200),
	`code_expires_at` datetime(3),
	`attempts` int NOT NULL DEFAULT 0,
	`resolved_at` datetime(3),
	`resolved_by` char(26) character set ascii collate ascii_bin,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	`created_by` char(26) character set ascii collate ascii_bin,
	`updated_by` char(26) character set ascii collate ascii_bin,
	CONSTRAINT `customer_link_requests_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `customer_link_requests` ADD CONSTRAINT `customer_link_requests_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `customer_link_requests` ADD CONSTRAINT `customer_link_requests_customer_id_customers_id_fk` FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `customer_link_requests` ADD CONSTRAINT `customer_link_requests_requester_customer_id_customers_id_fk` FOREIGN KEY (`requester_customer_id`) REFERENCES `customers`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `customer_link_requests_customer_idx` ON `customer_link_requests` (`customer_id`,`status`);--> statement-breakpoint
CREATE INDEX `customer_link_requests_user_idx` ON `customer_link_requests` (`user_id`,`status`);