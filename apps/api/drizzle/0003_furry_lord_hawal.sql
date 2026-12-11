CREATE TABLE `dispatches` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`ticket_id` integer NOT NULL,
	`engineer_id` text NOT NULL,
	`status` text DEFAULT 'assigned' NOT NULL,
	`eta_minutes` integer NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`ticket_id`) REFERENCES `tickets`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`engineer_id`) REFERENCES `engineers`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `dispatches_ticket_idx` ON `dispatches` (`ticket_id`,`status`);--> statement-breakpoint
CREATE UNIQUE INDEX `dispatches_one_active_per_ticket` ON `dispatches` (`ticket_id`) WHERE "dispatches"."status" <> 'done';