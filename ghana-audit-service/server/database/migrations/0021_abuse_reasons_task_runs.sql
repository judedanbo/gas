-- Abuse tab: keep the detector's reasons for each visitor's score
-- (bot_signatures.reasons), and record scheduled analytics task runs
-- (analytics_task_runs: when the detector last ran; how far the alert email
-- task has got). Both are additive; nothing existing changes.
CREATE TABLE `analytics_task_runs` (
	`task` varchar(64) NOT NULL,
	`last_run_at` datetime(3) NOT NULL,
	`cursor_id` bigint unsigned,
	`result` json,
	CONSTRAINT `analytics_task_runs_task` PRIMARY KEY(`task`)
);
--> statement-breakpoint
ALTER TABLE `bot_signatures` ADD `reasons` json;