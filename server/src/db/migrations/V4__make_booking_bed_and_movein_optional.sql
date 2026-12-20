-- PG CRM V4 Migration: Allow optional bed and optional move-in date on bookings

ALTER TABLE bookings
    MODIFY COLUMN bed_id BIGINT NULL,
    MODIFY COLUMN expected_move_in_date DATE NULL,
    MODIFY COLUMN hold_until_date DATE NULL,
    MODIFY COLUMN monthly_rent DECIMAL(15,2) NULL;
