-- Migration: Add atomic rate limiting table and RPC for server-side API routes
-- Run this SQL in your Supabase SQL editor before enabling production API rate limiting.

CREATE TABLE IF NOT EXISTS rate_limits (
    key TEXT PRIMARY KEY,
    count INTEGER NOT NULL DEFAULT 0 CHECK (count >= 0),
    window_start TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Enable Row Level Security with NO public policies.
-- Only service_role (server-side) can read/write this table.
ALTER TABLE rate_limits ENABLE ROW LEVEL SECURITY;

-- Atomic fixed-window rate limit consumer.
-- Uses a single INSERT ... ON CONFLICT DO UPDATE statement to prevent race conditions.
CREATE OR REPLACE FUNCTION consume_rate_limit(
    p_key TEXT,
    p_limit INTEGER,
    p_window_seconds INTEGER
)
RETURNS TABLE (
    allowed BOOLEAN,
    remaining INTEGER,
    reset_at TIMESTAMP WITH TIME ZONE,
    current_count INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_now TIMESTAMP WITH TIME ZONE := NOW();
    v_window INTERVAL := make_interval(secs => p_window_seconds);
    v_count INTEGER;
    v_window_start TIMESTAMP WITH TIME ZONE;
BEGIN
    IF p_key IS NULL OR length(trim(p_key)) = 0 THEN
        RAISE EXCEPTION 'Rate limit key must not be empty';
    END IF;

    IF p_limit <= 0 OR p_window_seconds <= 0 THEN
        RAISE EXCEPTION 'Rate limit parameters must be positive';
    END IF;

    INSERT INTO rate_limits (key, count, window_start, updated_at)
    VALUES (p_key, 1, v_now, v_now)
    ON CONFLICT (key) DO UPDATE
    SET
        count = CASE
            WHEN rate_limits.window_start + v_window <= v_now THEN 1
            ELSE LEAST(rate_limits.count + 1, p_limit + 1)
        END,
        window_start = CASE
            WHEN rate_limits.window_start + v_window <= v_now THEN v_now
            ELSE rate_limits.window_start
        END,
        updated_at = v_now
    RETURNING rate_limits.count, rate_limits.window_start
    INTO v_count, v_window_start;

    allowed := v_count <= p_limit;
    remaining := GREATEST(p_limit - v_count, 0);
    reset_at := v_window_start + v_window;
    current_count := LEAST(v_count, p_limit);
    RETURN NEXT;
END;
$$;

REVOKE ALL ON FUNCTION consume_rate_limit(TEXT, INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION consume_rate_limit(TEXT, INTEGER, INTEGER) TO service_role;
