CREATE TABLE `media_assets` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`kind` varchar(20) NOT NULL,
	`variants` json,
	`mime` varchar(60),
	`size_bytes` int,
	`width` int,
	`height` int,
	`external_provider` varchar(20),
	`external_id` varchar(40),
	`alt_text` varchar(300) NOT NULL DEFAULT '',
	`tags` json NOT NULL,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	`created_by` char(26) character set ascii collate ascii_bin,
	`updated_by` char(26) character set ascii collate ascii_bin,
	CONSTRAINT `media_assets_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `media_assets_kind_idx` ON `media_assets` (`kind`);