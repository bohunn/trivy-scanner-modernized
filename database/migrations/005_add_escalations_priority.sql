-- Migration: Add missing columns to escalations table
-- This migration adds priority and due_date columns to the escalations table if they don't exist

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

        RAISE NOTICE 'Added priority column to escalations table';
    ELSE
        RAISE NOTICE 'Priority column already exists in escalations table';
    END IF;
END $$;

-- Add due_date column if it doesn't exist
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_name = 'escalations'
        AND column_name = 'due_date'
    ) THEN
        ALTER TABLE escalations
        ADD COLUMN due_date TIMESTAMP WITH TIME ZONE;

        RAISE NOTICE 'Added due_date column to escalations table';
    ELSE
        RAISE NOTICE 'Due_date column already exists in escalations table';
    END IF;
END $$;

-- Create indexes for new columns if they don't exist
CREATE INDEX IF NOT EXISTS idx_escalations_priority ON escalations(priority);
CREATE INDEX IF NOT EXISTS idx_escalations_due_date ON escalations(due_date);
