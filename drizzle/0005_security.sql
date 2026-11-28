CREATE TABLE `idempotency_keys` (
	`key` varchar(64) NOT NULL,
	`action` varchar(80) NOT NULL,
	`actor` char(26) character set ascii collate ascii_bin,
	`result` json,
	`created_at` datetime(3) NOT NULL,
	CONSTRAINT `idempotency_keys_key_action_pk` PRIMARY KEY(`key`,`action`)
);
--> statement-breakpoint
CREATE TABLE `rate_limit_counters` (
	`key` varchar(190) NOT NULL,
	`window_start` datetime(3) NOT NULL,
	`count` int NOT NULL DEFAULT 0,
	CONSTRAINT `rate_limit_counters_key_window_start_pk` PRIMARY KEY(`key`,`window_start`)
);
--> statement-breakpoint
CREATE INDEX `idempotency_keys_created_at_idx` ON `idempotency_keys` (`created_at`);--> statement-breakpoint
CREATE INDEX `rate_limit_counters_window_idx` ON `rate_limit_counters` (`window_start`);