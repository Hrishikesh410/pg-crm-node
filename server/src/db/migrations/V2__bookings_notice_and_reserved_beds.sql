-- PG CRM V2 Migration: Bookings, Token Ledger, Reserved Beds & Move-Out Notice

ALTER TABLE stays
    ADD COLUMN expected_move_out_date DATE NULL AFTER move_in_date;

CREATE TABLE bookings (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    booking_number VARCHAR(40) NOT NULL UNIQUE,
    resident_id BIGINT NOT NULL,
    bed_id BIGINT NOT NULL,
    active_booking_bed_id BIGINT NULL,
    booked_on DATE NOT NULL,
    expected_move_in_date DATE NOT NULL,
    hold_until_date DATE NOT NULL,
    monthly_rent DECIMAL(15,2) NOT NULL,
    expected_deposit DECIMAL(15,2) NOT NULL DEFAULT 0.00,
    token_amount DECIMAL(15,2) NOT NULL DEFAULT 0.00,
    token_method VARCHAR(30),
    source VARCHAR(80),
    notes TEXT,
    status VARCHAR(25) NOT NULL DEFAULT 'BOOKED',
    overdue_arrival BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_bookings_resident FOREIGN KEY (resident_id) REFERENCES residents(id),
    CONSTRAINT fk_bookings_bed FOREIGN KEY (bed_id) REFERENCES beds(id),
    CONSTRAINT uk_bookings_one_active_per_bed UNIQUE (active_booking_bed_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE booking_status_history (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    booking_id BIGINT NOT NULL,
    from_status VARCHAR(25),
    to_status VARCHAR(25) NOT NULL,
    remarks VARCHAR(400),
    changed_by VARCHAR(120),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_booking_hist_booking FOREIGN KEY (booking_id) REFERENCES bookings(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE token_transactions (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    booking_id BIGINT NOT NULL,
    resident_id BIGINT NOT NULL,
    transaction_type VARCHAR(25) NOT NULL,
    amount DECIMAL(15,2) NOT NULL,
    transaction_date DATE NOT NULL,
    payment_method VARCHAR(30),
    reference_number VARCHAR(100),
    reason VARCHAR(300),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_token_tx_booking FOREIGN KEY (booking_id) REFERENCES bookings(id),
    CONSTRAINT fk_token_tx_resident FOREIGN KEY (resident_id) REFERENCES residents(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE INDEX idx_bookings_status ON bookings(status);
CREATE INDEX idx_bookings_move_in ON bookings(expected_move_in_date);
CREATE INDEX idx_bookings_hold_until ON bookings(hold_until_date);
CREATE INDEX idx_token_tx_booking ON token_transactions(booking_id);
