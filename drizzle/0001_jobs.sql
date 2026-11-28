CREATE TABLE `jobs` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`type` varchar(60) NOT NULL,
	`payload` json NOT NULL,
	`status` varchar(30) NOT NULL DEFAULT 'pending',
	`attempts` int NOT NULL DEFAULT 0,
	`max_attempts` int NOT NULL DEFAULT 5,
	`run_at` datetime(3) NOT NULL,
	`locked_at` datetime(3),
	`locked_by` varchar(60),
	`last_error` text,
	`dedupe_key` varchar(120),
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	CONSTRAINT `jobs_id` PRIMARY KEY(`id`),
	CONSTRAINT `jobs_dedupe_key_unique` UNIQUE(`dedupe_key`)
);
--> statement-breakpoint
CREATE INDEX `jobs_status_run_at_idx` ON `jobs` (`status`,`run_at`);