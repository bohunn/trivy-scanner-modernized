-- Migration: 009_remediation_comments
-- Description: Add remediation_comments table for append-only comment log

-- Create remediation_comments table
CREATE TABLE IF NOT EXISTS remediation_comments (
    id SERIAL PRIMARY KEY,
    remediation_id INTEGER NOT NULL REFERENCES remediations(id) ON DELETE CASCADE,
    author VARCHAR(255) NOT NULL DEFAULT 'system',
    comment TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create index for efficient lookups by remediation
CREATE INDEX IF NOT EXISTS idx_remediation_comments_remediation_id
    ON remediation_comments(remediation_id);

-- Create index for chronological ordering
CREATE INDEX IF NOT EXISTS idx_remediation_comments_created_at
    ON remediation_comments(created_at);

-- Add initial comment for existing remediations that have notes
INSERT INTO remediation_comments (remediation_id, author, comment, created_at)
SELECT id, 'system', notes, created_at
FROM remediations
WHERE notes IS NOT NULL AND notes != '';

COMMENT ON TABLE remediation_comments IS 'Append-only comment log for remediation tracking';
COMMENT ON COLUMN remediation_comments.author IS 'User or system that created the comment';
COMMENT ON COLUMN remediation_comments.comment IS 'Comment text';
