CREATE TABLE `service_heartbeats` (
	`service` varchar(40) NOT NULL,
	`last_seen_at` datetime(3) NOT NULL,
	CONSTRAINT `service_heartbeats_service` PRIMARY KEY(`service`)
);
