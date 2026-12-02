CREATE TABLE `candidate_accounts` (
	`email` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`password_hash` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `candidate_sessions` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`account_email` text NOT NULL,
	`expires_at` integer NOT NULL,
	FOREIGN KEY (`account_email`) REFERENCES `candidate_accounts`(`email`) ON UPDATE no action ON DELETE cascade
);
