CREATE TABLE `page_content` (
	`id` int AUTO_INCREMENT NOT NULL,
	`page_key` varchar(60) NOT NULL,
	`locale` enum('en','ak') NOT NULL,
	`content` json NOT NULL,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
	`updated_by` int,
	CONSTRAINT `page_content_id` PRIMARY KEY(`id`),
	CONSTRAINT `idx_page_content_page_locale` UNIQUE(`page_key`,`locale`)
);
--> statement-breakpoint
ALTER TABLE `page_content` ADD CONSTRAINT `page_content_updated_by_users_id_fk` FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;