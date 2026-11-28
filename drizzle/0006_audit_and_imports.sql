CREATE TABLE `audit_log` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`actor_type` varchar(20) NOT NULL,
	`actor_staff_member_id` char(26) character set ascii collate ascii_bin,
	`actor_user_id` char(26) character set ascii collate ascii_bin,
	`authorized_by_staff_member_id` char(26) character set ascii collate ascii_bin,
	`action` varchar(80) NOT NULL,
	`entity_type` varchar(60) NOT NULL,
	`entity_id` char(26) character set ascii collate ascii_bin,
	`before` json,
	`after` json,
	`reason` varchar(500),
	`location_id` char(26) character set ascii collate ascii_bin,
	`device_id` char(26) character set ascii collate ascii_bin,
	`ip` varchar(64),
	`created_at` datetime(3) NOT NULL,
	CONSTRAINT `audit_log_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `import_jobs` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`type` varchar(60) NOT NULL,
	`status` varchar(30) NOT NULL DEFAULT 'uploaded',
	`file_key` varchar(190),
	`original_filename` varchar(255) NOT NULL,
	`total_rows` int NOT NULL DEFAULT 0,
	`valid_rows` int NOT NULL DEFAULT 0,
	`error_rows` int NOT NULL DEFAULT 0,
	`error_report` json,
	`related_type` varchar(60),
	`related_id` char(26) character set ascii collate ascii_bin,
	`location_id` char(26) character set ascii collate ascii_bin,
	`finished_at` datetime(3),
	`note` text,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	`created_by` char(26) character set ascii collate ascii_bin,
	`updated_by` char(26) character set ascii collate ascii_bin,
	CONSTRAINT `import_jobs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `audit_log_entity_idx` ON `audit_log` (`entity_type`,`entity_id`);--> statement-breakpoint
CREATE INDEX `audit_log_created_at_idx` ON `audit_log` (`created_at`);--> statement-breakpoint
CREATE INDEX `audit_log_actor_staff_idx` ON `audit_log` (`actor_staff_member_id`);--> statement-breakpoint
CREATE INDEX `audit_log_actor_user_idx` ON `audit_log` (`actor_user_id`);--> statement-breakpoint
CREATE INDEX `import_jobs_created_at_idx` ON `import_jobs` (`created_at`);