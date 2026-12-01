CREATE TABLE `page_versions` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`page_id` char(26) character set ascii collate ascii_bin NOT NULL,
	`blocks` json NOT NULL,
	`note` varchar(200),
	`published_at` datetime(3),
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	`created_by` char(26) character set ascii collate ascii_bin,
	`updated_by` char(26) character set ascii collate ascii_bin,
	CONSTRAINT `page_versions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `pages` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`slug` varchar(80) NOT NULL,
	`title` varchar(150) NOT NULL,
	`is_home` boolean NOT NULL DEFAULT false,
	`status` varchar(20) NOT NULL DEFAULT 'draft',
	`seo_title` varchar(150),
	`seo_description` varchar(300),
	`seo_image_id` char(26) character set ascii collate ascii_bin,
	`published_version_id` char(26) character set ascii collate ascii_bin,
	`draft_version_id` char(26) character set ascii collate ascii_bin,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	`created_by` char(26) character set ascii collate ascii_bin,
	`updated_by` char(26) character set ascii collate ascii_bin,
	CONSTRAINT `pages_id` PRIMARY KEY(`id`),
	CONSTRAINT `pages_slug_unique` UNIQUE(`slug`)
);
--> statement-breakpoint
ALTER TABLE `page_versions` ADD CONSTRAINT `page_versions_page_id_pages_id_fk` FOREIGN KEY (`page_id`) REFERENCES `pages`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `page_versions_page_idx` ON `page_versions` (`page_id`,`id`);