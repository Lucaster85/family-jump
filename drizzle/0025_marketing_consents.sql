CREATE TABLE `marketing_consents` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`customer_id` char(26) character set ascii collate ascii_bin NOT NULL,
	`channel` varchar(30) NOT NULL,
	`action` varchar(30) NOT NULL,
	`text_shown` varchar(500) NOT NULL,
	`source` varchar(30) NOT NULL,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	`created_by` char(26) character set ascii collate ascii_bin,
	`updated_by` char(26) character set ascii collate ascii_bin,
	CONSTRAINT `marketing_consents_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `marketing_consents` ADD CONSTRAINT `marketing_consents_customer_id_customers_id_fk` FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `marketing_consents_customer_idx` ON `marketing_consents` (`customer_id`,`channel`,`created_at`);