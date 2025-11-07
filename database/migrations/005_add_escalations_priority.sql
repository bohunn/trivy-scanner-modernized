-- Migration: Add priority column to escalations table
-- This migration adds the priority column to the escalations table if it doesn't exist

-- Add priority column if it doesn't exist
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_name = 'escalations'
        AND column_name = 'priority'
    ) THEN
        ALTER TABLE escalations
        ADD COLUMN priority VARCHAR(50) DEFAULT 'medium';

        -- Create index for priority column
        CREATE INDEX IF NOT EXISTS idx_escalations_priority ON escalations(priority);

        RAISE NOTICE 'Added priority column to escalations table';
    ELSE
        RAISE NOTICE 'Priority column already exists in escalations table';
    END IF;
END $$;
