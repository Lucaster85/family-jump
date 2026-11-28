CREATE TABLE `notifications_log` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`channel` varchar(20) NOT NULL DEFAULT 'email',
	`template` varchar(60) NOT NULL,
	`recipient` varchar(190) NOT NULL,
	`original_recipient` varchar(190),
	`subject` varchar(200),
	`related_type` varchar(60),
	`related_id` char(26) character set ascii collate ascii_bin,
	`status` varchar(30) NOT NULL DEFAULT 'queued',
	`provider_message_id` varchar(120),
	`error` text,
	`sent_at` datetime(3),
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	CONSTRAINT `notifications_log_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `notifications_log_related_idx` ON `notifications_log` (`related_type`,`related_id`);--> statement-breakpoint
CREATE INDEX `notifications_log_created_at_idx` ON `notifications_log` (`created_at`);