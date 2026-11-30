ALTER TABLE `report_upload_jobs` ADD `kind` enum('report','publication') DEFAULT 'report' NOT NULL;--> statement-breakpoint
ALTER TABLE `report_upload_jobs` ADD `publication_id` int;--> statement-breakpoint
ALTER TABLE `report_upload_jobs` ADD CONSTRAINT `report_upload_jobs_publication_id_publications_id_fk` FOREIGN KEY (`publication_id`) REFERENCES `publications`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `idx_report_upload_jobs_publication` ON `report_upload_jobs` (`publication_id`);