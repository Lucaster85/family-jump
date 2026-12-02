CREATE TABLE `legal_document_versions` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`legal_document_id` char(26) character set ascii collate ascii_bin NOT NULL,
	`version_number` int NOT NULL,
	`content` mediumtext NOT NULL,
	`content_hash` varchar(64),
	`status` varchar(30) NOT NULL,
	`requires_resign` boolean NOT NULL DEFAULT true,
	`change_note` varchar(300),
	`published_at` datetime(3),
	`published_by` char(26) character set ascii collate ascii_bin,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	`created_by` char(26) character set ascii collate ascii_bin,
	`updated_by` char(26) character set ascii collate ascii_bin,
	CONSTRAINT `legal_document_versions_id` PRIMARY KEY(`id`),
	CONSTRAINT `legal_document_versions_number_unique` UNIQUE(`legal_document_id`,`version_number`)
);
--> statement-breakpoint
CREATE TABLE `legal_documents` (
	`id` char(26) character set ascii collate ascii_bin NOT NULL,
	`kind` varchar(30) NOT NULL,
	`name` varchar(120) NOT NULL,
	`requires_signature` boolean NOT NULL,
	`validity_days` int,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	`created_by` char(26) character set ascii collate ascii_bin,
	`updated_by` char(26) character set ascii collate ascii_bin,
	CONSTRAINT `legal_documents_id` PRIMARY KEY(`id`),
	CONSTRAINT `legal_documents_kind_unique` UNIQUE(`kind`)
);
--> statement-breakpoint
ALTER TABLE `legal_document_versions` ADD CONSTRAINT `legal_document_versions_legal_document_id_legal_documents_id_fk` FOREIGN KEY (`legal_document_id`) REFERENCES `legal_documents`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `legal_document_versions_status_idx` ON `legal_document_versions` (`legal_document_id`,`status`);