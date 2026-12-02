CREATE TABLE `billing_profiles` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`customer_id` char(26) character set ascii collate ascii_bin,
	`organization_id` char(26) character set ascii collate ascii_bin,
	`tax_id` varchar(11) NOT NULL,
	`legal_name` varchar(150) NOT NULL,
	`vat_condition` varchar(30) NOT NULL,
	`fiscal_address` varchar(250) NOT NULL,
	`is_default` boolean NOT NULL DEFAULT false,
	`archived_at` datetime(3),
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	`created_by` char(26) character set ascii collate ascii_bin,
	`updated_by` char(26) character set ascii collate ascii_bin,
	CONSTRAINT `billing_profiles_id` PRIMARY KEY(`id`),
	CONSTRAINT `billing_profiles_one_owner` CHECK((`billing_profiles`.`customer_id` is null) <> (`billing_profiles`.`organization_id` is null))
);
--> statement-breakpoint
CREATE TABLE `organizations` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`name` varchar(150) NOT NULL,
	`kind` varchar(30) NOT NULL,
	`tax_id` varchar(11),
	`contact_name` varchar(150),
	`contact_email` varchar(190),
	`contact_phone` varchar(40),
	`responsible_customer_id` char(26) character set ascii collate ascii_bin,
	`notes` text,
	`archived_at` datetime(3),
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	`created_by` char(26) character set ascii collate ascii_bin,
	`updated_by` char(26) character set ascii collate ascii_bin,
	CONSTRAINT `organizations_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `billing_profiles` ADD CONSTRAINT `billing_profiles_customer_id_customers_id_fk` FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `billing_profiles` ADD CONSTRAINT `billing_profiles_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `organizations` ADD CONSTRAINT `organizations_responsible_customer_id_customers_id_fk` FOREIGN KEY (`responsible_customer_id`) REFERENCES `customers`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `billing_profiles_customer_idx` ON `billing_profiles` (`customer_id`);--> statement-breakpoint
CREATE INDEX `billing_profiles_organization_idx` ON `billing_profiles` (`organization_id`);--> statement-breakpoint
CREATE INDEX `organizations_name_idx` ON `organizations` (`name`);