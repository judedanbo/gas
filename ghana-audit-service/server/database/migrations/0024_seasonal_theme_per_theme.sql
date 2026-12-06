UPDATE `seasonal_theme` SET `id` = 2 WHERE `id` = 1 AND `theme` = 'launch';
--> statement-breakpoint
ALTER TABLE `seasonal_theme` ADD CONSTRAINT `idx_seasonal_theme_theme` UNIQUE(`theme`);