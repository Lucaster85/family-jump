CREATE TABLE `consent_signature_participants` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`consent_signature_id` char(26) character set ascii collate ascii_bin NOT NULL,
	`participant_id` char(26) character set ascii collate ascii_bin NOT NULL,
	`participant_first_name` varchar(80) NOT NULL,
	`participant_last_name` varchar(80) NOT NULL,
	`participant_birth_date` date,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	`created_by` char(26) character set ascii collate ascii_bin,
	`updated_by` char(26) character set ascii collate ascii_bin,
	CONSTRAINT `consent_signature_participants_id` PRIMARY KEY(`id`),
	CONSTRAINT `consent_signature_participants_unique` UNIQUE(`consent_signature_id`,`participant_id`)
);
--> statement-breakpoint
CREATE TABLE `consent_signatures` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`legal_document_version_id` char(26) character set ascii collate ascii_bin NOT NULL,
	`legal_document_id` char(26) character set ascii collate ascii_bin NOT NULL,
	`customer_id` char(26) character set ascii collate ascii_bin NOT NULL,
	`signer_first_name` varchar(80) NOT NULL,
	`signer_last_name` varchar(80) NOT NULL,
	`signer_document_type` varchar(30),
	`signer_document_number` varchar(30),
	`organization_id` char(26) character set ascii collate ascii_bin,
	`booking_id` char(26) character set ascii collate ascii_bin,
	`anonymous_count` int NOT NULL DEFAULT 0,
	`channel` varchar(30) NOT NULL,
	`signature_data` mediumtext,
	`signature_key` varchar(200),
	`pdf_key` varchar(200),
	`pdf_status` varchar(30) NOT NULL,
	`emailed_at` datetime(3),
	`ip` varchar(64),
	`user_agent` varchar(500),
	`content_hash` varchar(64) NOT NULL,
	`signed_at` datetime(3) NOT NULL,
	`expires_at` datetime(3),
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	`created_by` char(26) character set ascii collate ascii_bin,
	`updated_by` char(26) character set ascii collate ascii_bin,
	CONSTRAINT `consent_signatures_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `consent_signature_participants` ADD CONSTRAINT `consent_signature_participants_participant_id_participants_id_fk` FOREIGN KEY (`participant_id`) REFERENCES `participants`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `consent_signature_participants` ADD CONSTRAINT `consent_signature_participants_signature_fk` FOREIGN KEY (`consent_signature_id`) REFERENCES `consent_signatures`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `consent_signatures` ADD CONSTRAINT `consent_signatures_legal_document_id_legal_documents_id_fk` FOREIGN KEY (`legal_document_id`) REFERENCES `legal_documents`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `consent_signatures` ADD CONSTRAINT `consent_signatures_customer_id_customers_id_fk` FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `consent_signatures` ADD CONSTRAINT `consent_signatures_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `consent_signatures` ADD CONSTRAINT `consent_signatures_version_fk` FOREIGN KEY (`legal_document_version_id`) REFERENCES `legal_document_versions`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `consent_signature_participants_participant_idx` ON `consent_signature_participants` (`participant_id`);--> statement-breakpoint
CREATE INDEX `consent_signatures_version_idx` ON `consent_signatures` (`legal_document_version_id`);--> statement-breakpoint
CREATE INDEX `consent_signatures_customer_idx` ON `consent_signatures` (`customer_id`);--> statement-breakpoint
CREATE INDEX `consent_signatures_document_idx` ON `consent_signatures` (`legal_document_id`,`signed_at`);--> statement-breakpoint
CREATE INDEX `consent_signatures_booking_idx` ON `consent_signatures` (`booking_id`);--> statement-breakpoint
CREATE INDEX `consent_signatures_organization_idx` ON `consent_signatures` (`organization_id`);