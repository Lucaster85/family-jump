CREATE TABLE `action_approvals` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`token_hash` varchar(64) NOT NULL,
	`action` varchar(80) NOT NULL,
	`payload_hash` varchar(64) NOT NULL,
	`kind` varchar(20) NOT NULL,
	`operator_staff_member_id` char(26) character set ascii collate ascii_bin,
	`approver_staff_member_id` char(26) character set ascii collate ascii_bin NOT NULL,
	`device_id` char(26) character set ascii collate ascii_bin,
	`expires_at` datetime(3) NOT NULL,
	`used_at` datetime(3),
	`created_at` datetime(3) NOT NULL,
	CONSTRAINT `action_approvals_id` PRIMARY KEY(`id`),
	CONSTRAINT `action_approvals_token_hash_unique` UNIQUE(`token_hash`)
);
--> statement-breakpoint
CREATE TABLE `enrolled_devices` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`location_id` char(26) character set ascii collate ascii_bin NOT NULL,
	`name` varchar(80) NOT NULL,
	`token_hash` varchar(64) NOT NULL,
	`last_used_at` datetime(3),
	`failed_attempts` int NOT NULL DEFAULT 0,
	`locked_until` datetime(3),
	`revoked_at` datetime(3),
	`revoked_by` char(26) character set ascii collate ascii_bin,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	`created_by` char(26) character set ascii collate ascii_bin,
	`updated_by` char(26) character set ascii collate ascii_bin,
	CONSTRAINT `enrolled_devices_id` PRIMARY KEY(`id`),
	CONSTRAINT `enrolled_devices_token_hash_unique` UNIQUE(`token_hash`)
);
--> statement-breakpoint
CREATE TABLE `staff_sessions` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`token_hash` varchar(64) NOT NULL,
	`staff_member_id` char(26) character set ascii collate ascii_bin,
	`user_id` char(26) character set ascii collate ascii_bin,
	`method` varchar(20) NOT NULL,
	`device_id` char(26) character set ascii collate ascii_bin,
	`ip` varchar(64),
	`user_agent` varchar(500),
	`last_activity_at` datetime(3) NOT NULL,
	`expires_at` datetime(3) NOT NULL,
	`ended_at` datetime(3),
	`created_at` datetime(3) NOT NULL,
	CONSTRAINT `staff_sessions_id` PRIMARY KEY(`id`),
	CONSTRAINT `staff_sessions_token_hash_unique` UNIQUE(`token_hash`)
);
--> statement-breakpoint
CREATE TABLE `two_factors` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`user_id` char(26) character set ascii collate ascii_bin NOT NULL,
	`secret_encrypted` text NOT NULL,
	`last_used_step` bigint,
	`enabled_at` datetime(3),
	`backup_code_hashes` json NOT NULL,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	CONSTRAINT `two_factors_id` PRIMARY KEY(`id`),
	CONSTRAINT `two_factors_user_id_unique` UNIQUE(`user_id`)
);
--> statement-breakpoint
ALTER TABLE `staff_members` ADD `must_change_password` boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `enrolled_devices` ADD CONSTRAINT `enrolled_devices_location_id_locations_id_fk` FOREIGN KEY (`location_id`) REFERENCES `locations`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `staff_sessions` ADD CONSTRAINT `staff_sessions_staff_member_id_staff_members_id_fk` FOREIGN KEY (`staff_member_id`) REFERENCES `staff_members`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `staff_sessions` ADD CONSTRAINT `staff_sessions_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `staff_sessions` ADD CONSTRAINT `staff_sessions_device_id_enrolled_devices_id_fk` FOREIGN KEY (`device_id`) REFERENCES `enrolled_devices`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `two_factors` ADD CONSTRAINT `two_factors_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `staff_sessions_staff_idx` ON `staff_sessions` (`staff_member_id`);--> statement-breakpoint
CREATE INDEX `staff_sessions_device_idx` ON `staff_sessions` (`device_id`);