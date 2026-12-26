-- Migration: Add diastolic blood pressure to vital_signs
-- Run this SQL in your Supabase SQL editor if the vital_signs table already exists

-- For blood_pressure rows, value stays the systolic number.
-- Nullable: older rows have no diastolic value, and other vital types never do.
ALTER TABLE vital_signs
ADD COLUMN IF NOT EXISTS diastolic DECIMAL(10,2);
