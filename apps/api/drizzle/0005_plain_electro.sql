CREATE TABLE `hr_sessions` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`account_email` text NOT NULL,
	`expires_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `hr_sessions_expires_at_idx` ON `hr_sessions` (`expires_at`);--> statement-breakpoint
ALTER TABLE `candidates` ADD `resume_storage_key` text;