CREATE TABLE `seasonal_theme` (
	`id` int NOT NULL,
	`is_enabled` boolean NOT NULL DEFAULT false,
	`theme` varchar(40) NOT NULL DEFAULT 'christmas',
	`starts_at` datetime,
	`ends_at` datetime,
	`effects` json NOT NULL,
	`greeting_en` varchar(120),
	`greeting_ak` varchar(120),
	`greeting_link_url` varchar(500),
	`updated_by` int,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `seasonal_theme_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `seasonal_theme` ADD CONSTRAINT `seasonal_theme_updated_by_users_id_fk` FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;