CREATE TABLE `permission_defaults_applied` (
	`permission` varchar(80) NOT NULL,
	`applied_at` datetime(3) NOT NULL,
	CONSTRAINT `permission_defaults_applied_permission` PRIMARY KEY(`permission`)
);
--> statement-breakpoint
CREATE TABLE `role_permissions` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`role_id` char(26) character set ascii collate ascii_bin NOT NULL,
	`permission` varchar(80) NOT NULL,
	`value` decimal(12,2),
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	`created_by` char(26) character set ascii collate ascii_bin,
	`updated_by` char(26) character set ascii collate ascii_bin,
	CONSTRAINT `role_permissions_id` PRIMARY KEY(`id`),
	CONSTRAINT `role_permissions_role_permission_unique` UNIQUE(`role_id`,`permission`)
);
--> statement-breakpoint
CREATE TABLE `roles` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`key` varchar(40) NOT NULL,
	`name` varchar(80) NOT NULL,
	`description` text,
	`level` int NOT NULL,
	`is_system` boolean NOT NULL DEFAULT false,
	`archived_at` datetime(3),
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	`created_by` char(26) character set ascii collate ascii_bin,
	`updated_by` char(26) character set ascii collate ascii_bin,
	CONSTRAINT `roles_id` PRIMARY KEY(`id`),
	CONSTRAINT `roles_key_unique` UNIQUE(`key`)
);
--> statement-breakpoint
CREATE TABLE `staff_member_locations` (
	`staff_member_id` char(26) character set ascii collate ascii_bin NOT NULL,
	`location_id` char(26) character set ascii collate ascii_bin NOT NULL,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	`created_by` char(26) character set ascii collate ascii_bin,
	`updated_by` char(26) character set ascii collate ascii_bin,
	CONSTRAINT `staff_member_locations_staff_member_id_location_id_pk` PRIMARY KEY(`staff_member_id`,`location_id`)
);
--> statement-breakpoint
CREATE TABLE `staff_members` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`user_id` char(26) character set ascii collate ascii_bin,
	`first_name` varchar(80) NOT NULL,
	`last_name` varchar(80) NOT NULL,
	`email` varchar(190),
	`phone` varchar(40),
	`role_id` char(26) character set ascii collate ascii_bin NOT NULL,
	`pin_hash` varchar(255),
	`pin_failed_attempts` int NOT NULL DEFAULT 0,
	`pin_locked_until` datetime(3),
	`is_active` boolean NOT NULL DEFAULT true,
	`archived_at` datetime(3),
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	`created_by` char(26) character set ascii collate ascii_bin,
	`updated_by` char(26) character set ascii collate ascii_bin,
	CONSTRAINT `staff_members_id` PRIMARY KEY(`id`),
	CONSTRAINT `staff_members_user_id_unique` UNIQUE(`user_id`)
);
--> statement-breakpoint
CREATE TABLE `staff_permission_grants` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`staff_member_id` char(26) character set ascii collate ascii_bin NOT NULL,
	`permission` varchar(80) NOT NULL,
	`value` decimal(12,2),
	`reason` varchar(255) NOT NULL,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	`created_by` char(26) character set ascii collate ascii_bin,
	`updated_by` char(26) character set ascii collate ascii_bin,
	CONSTRAINT `staff_permission_grants_id` PRIMARY KEY(`id`),
	CONSTRAINT `staff_permission_grants_member_permission_unique` UNIQUE(`staff_member_id`,`permission`)
);
--> statement-breakpoint
ALTER TABLE `role_permissions` ADD CONSTRAINT `role_permissions_role_id_roles_id_fk` FOREIGN KEY (`role_id`) REFERENCES `roles`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `staff_member_locations` ADD CONSTRAINT `staff_member_locations_staff_member_id_staff_members_id_fk` FOREIGN KEY (`staff_member_id`) REFERENCES `staff_members`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `staff_member_locations` ADD CONSTRAINT `staff_member_locations_location_id_locations_id_fk` FOREIGN KEY (`location_id`) REFERENCES `locations`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `staff_members` ADD CONSTRAINT `staff_members_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `staff_members` ADD CONSTRAINT `staff_members_role_id_roles_id_fk` FOREIGN KEY (`role_id`) REFERENCES `roles`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `staff_permission_grants` ADD CONSTRAINT `staff_permission_grants_staff_member_id_staff_members_id_fk` FOREIGN KEY (`staff_member_id`) REFERENCES `staff_members`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `staff_member_locations_location_idx` ON `staff_member_locations` (`location_id`);--> statement-breakpoint
CREATE INDEX `staff_members_role_id_idx` ON `staff_members` (`role_id`);