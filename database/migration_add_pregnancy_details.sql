-- Migration: Add pregnancy information settings columns to users table
-- Run this SQL in your Supabase SQL editor if the users table already exists

ALTER TABLE users
ADD COLUMN IF NOT EXISTS pregnancy_number TEXT,
ADD COLUMN IF NOT EXISTS living_children INTEGER CHECK (living_children >= 0),
ADD COLUMN IF NOT EXISTS pregnancy_type TEXT CHECK (pregnancy_type IN ('single', 'twins', 'triplets')),
ADD COLUMN IF NOT EXISTS high_risk BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS obgyn_name TEXT,
ADD COLUMN IF NOT EXISTS hospital_name TEXT,
ADD COLUMN IF NOT EXISTS doctor_phone TEXT,
ADD COLUMN IF NOT EXISTS next_appointment DATE,
ADD COLUMN IF NOT EXISTS pre_existing_conditions JSONB DEFAULT '{}'::jsonb,
ADD COLUMN IF NOT EXISTS pregnancy_complications JSONB DEFAULT '{}'::jsonb,
ADD COLUMN IF NOT EXISTS allergies TEXT;
