CREATE TABLE `bookings` (
	`id` text PRIMARY KEY NOT NULL,
	`court_id` text NOT NULL,
	`user_id` text NOT NULL,
	`date` text NOT NULL,
	`hour` integer NOT NULL,
	`amount` integer NOT NULL,
	`status` text NOT NULL,
	`payment` text NOT NULL,
	`reason` text DEFAULT '' NOT NULL,
	`created` integer NOT NULL,
	`deadline` integer NOT NULL,
	FOREIGN KEY (`court_id`) REFERENCES `courts`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `one_active_booking` ON `bookings` (`court_id`,`date`,`hour`) WHERE "bookings"."status" in ('pending','confirmed');--> statement-breakpoint
CREATE TABLE `courts` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`name` text NOT NULL,
	`district` text NOT NULL,
	`address` text NOT NULL,
	`description` text NOT NULL,
	`price` integer NOT NULL,
	`opening` integer NOT NULL,
	`closing` integer NOT NULL,
	`capacity` integer NOT NULL,
	`amenities` text NOT NULL,
	`response_minutes` integer DEFAULT 15 NOT NULL,
	`active` integer DEFAULT 1 NOT NULL,
	`demo` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `sessions` (
	`token` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`expires` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`password` text NOT NULL,
	`role` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_unique` ON `users` (`email`);