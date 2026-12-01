CREATE TABLE `navigation_items` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`location` varchar(10) NOT NULL,
	`label` varchar(40) NOT NULL,
	`page_id` char(26) character set ascii collate ascii_bin,
	`url` varchar(300),
	`sort_order` int NOT NULL DEFAULT 0,
	`visible` boolean NOT NULL DEFAULT true,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	`created_by` char(26) character set ascii collate ascii_bin,
	`updated_by` char(26) character set ascii collate ascii_bin,
	CONSTRAINT `navigation_items_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `navigation_items_location_idx` ON `navigation_items` (`location`,`sort_order`);