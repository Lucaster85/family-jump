CREATE TABLE `banners` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`title` varchar(80) NOT NULL,
	`placement` varchar(20) NOT NULL,
	`image_desktop_id` char(26) character set ascii collate ascii_bin,
	`image_mobile_id` char(26) character set ascii collate ascii_bin,
	`text` varchar(120),
	`button_text` varchar(30),
	`button_target` varchar(300),
	`starts_at` datetime(3),
	`ends_at` datetime(3),
	`priority` int NOT NULL DEFAULT 0,
	`active` boolean NOT NULL DEFAULT true,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	`created_by` char(26) character set ascii collate ascii_bin,
	`updated_by` char(26) character set ascii collate ascii_bin,
	CONSTRAINT `banners_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `banners_placement_idx` ON `banners` (`placement`,`active`);