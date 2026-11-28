CREATE TABLE `settings` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`scope` varchar(20) NOT NULL,
	`key` varchar(100) NOT NULL,
	`value` json NOT NULL,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	`created_by` char(26) character set ascii collate ascii_bin,
	`updated_by` char(26) character set ascii collate ascii_bin,
	CONSTRAINT `settings_id` PRIMARY KEY(`id`),
	CONSTRAINT `settings_scope_key_unique` UNIQUE(`scope`,`key`)
);
