CREATE TABLE `faq_items` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`faq_section_id` char(26) character set ascii collate ascii_bin NOT NULL,
	`system_key` varchar(80),
	`question` varchar(300),
	`answer` text,
	`sort_order` int NOT NULL DEFAULT 0,
	`visible` boolean NOT NULL DEFAULT true,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	`created_by` char(26) character set ascii collate ascii_bin,
	`updated_by` char(26) character set ascii collate ascii_bin,
	CONSTRAINT `faq_items_id` PRIMARY KEY(`id`),
	CONSTRAINT `faq_items_system_key_unique` UNIQUE(`system_key`)
);
--> statement-breakpoint
CREATE TABLE `faq_sections` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`system_key` varchar(40),
	`name` varchar(120) NOT NULL,
	`sort_order` int NOT NULL DEFAULT 0,
	`visible` boolean NOT NULL DEFAULT true,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	`created_by` char(26) character set ascii collate ascii_bin,
	`updated_by` char(26) character set ascii collate ascii_bin,
	CONSTRAINT `faq_sections_id` PRIMARY KEY(`id`),
	CONSTRAINT `faq_sections_system_key_unique` UNIQUE(`system_key`)
);
--> statement-breakpoint
ALTER TABLE `faq_items` ADD CONSTRAINT `faq_items_faq_section_id_faq_sections_id_fk` FOREIGN KEY (`faq_section_id`) REFERENCES `faq_sections`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `faq_items_section_idx` ON `faq_items` (`faq_section_id`,`sort_order`);