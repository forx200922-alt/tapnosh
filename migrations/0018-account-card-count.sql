ALTER TABLE accounts ADD COLUMN cards_planned INTEGER NOT NULL DEFAULT 1 CHECK (cards_planned >= 1);
--> statement-breakpoint
UPDATE accounts SET price_per_card_snapshot = 600 WHERE price_per_card_snapshot IS NULL;
