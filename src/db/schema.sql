-- =============================================================================
-- Smart Parking Lot System — Reference Database Schema (PostgreSQL)
-- =============================================================================
-- This schema is provided as a reference for a production SQL implementation.
-- The running system uses an in-memory store (InMemoryStore.ts).
-- =============================================================================

-- ── Enum-like constraint domains ─────────────────────────────────────────────

-- Vehicle types that the system supports
-- MOTORCYCLE → prefers SMALL spots
-- CAR        → prefers MEDIUM spots
-- BUS        → requires LARGE spots

-- Spot types that physically exist in the lot
-- SMALL  : motorcycle bays
-- MEDIUM : standard car spaces
-- LARGE  : oversized / bus bays

-- ── Tables ───────────────────────────────────────────────────────────────────

CREATE TABLE parking_floors (
    floor_id     SERIAL        PRIMARY KEY,
    floor_number INT           NOT NULL UNIQUE,
    description  VARCHAR(100),
    created_at   TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

CREATE TABLE parking_spots (
    spot_id      VARCHAR(20)   PRIMARY KEY,
    floor_id     INT           NOT NULL REFERENCES parking_floors (floor_id) ON DELETE RESTRICT,
    floor_number INT           NOT NULL,
    spot_number  INT           NOT NULL,
    spot_type    VARCHAR(10)   NOT NULL CHECK (spot_type IN ('SMALL', 'MEDIUM', 'LARGE')),
    is_occupied  BOOLEAN       NOT NULL DEFAULT FALSE,
    vehicle_plate VARCHAR(20),
    created_at   TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    updated_at   TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    UNIQUE (floor_number, spot_type, spot_number)
);

CREATE TABLE vehicles (
    plate_number  VARCHAR(20)  PRIMARY KEY,
    vehicle_type  VARCHAR(15)  NOT NULL CHECK (vehicle_type IN ('MOTORCYCLE', 'CAR', 'BUS')),
    first_seen_at TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE parking_tickets (
    ticket_id     VARCHAR(50)   PRIMARY KEY,
    plate_number  VARCHAR(20)   NOT NULL REFERENCES vehicles (plate_number),
    spot_id       VARCHAR(20)   NOT NULL REFERENCES parking_spots (spot_id),
    entry_time    TIMESTAMPTZ   NOT NULL,
    exit_time     TIMESTAMPTZ,
    fee           NUMERIC(10,2),
    status        VARCHAR(20)   NOT NULL DEFAULT 'ACTIVE'
                                CHECK (status IN ('ACTIVE', 'COMPLETED')),
    created_at    TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

-- ── Indexes ───────────────────────────────────────────────────────────────────

-- Fast lookup of available spots by type (used by allocation algorithm)
CREATE INDEX idx_spots_type_occupied  ON parking_spots (spot_type, is_occupied);
-- Fast lookup of spots on a specific floor
CREATE INDEX idx_spots_floor          ON parking_spots (floor_number);
-- Fast lookup of an active ticket for a given plate
CREATE INDEX idx_tickets_plate_status ON parking_tickets (plate_number, status);
-- Support range queries on entry_time (e.g., daily revenue reports)
CREATE INDEX idx_tickets_entry_time   ON parking_tickets (entry_time);

-- ── Trigger: keep updated_at current ─────────────────────────────────────────

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_spots_updated_at
    BEFORE UPDATE ON parking_spots
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER trg_tickets_updated_at
    BEFORE UPDATE ON parking_tickets
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ── Views ─────────────────────────────────────────────────────────────────────

-- Real-time availability per floor and spot type
CREATE VIEW available_spots_summary AS
SELECT
    floor_number,
    spot_type,
    COUNT(*)                                     AS total_spots,
    COUNT(*) FILTER (WHERE NOT is_occupied)      AS available_spots,
    COUNT(*) FILTER (WHERE is_occupied)          AS occupied_spots
FROM  parking_spots
GROUP BY floor_number, spot_type
ORDER BY floor_number, spot_type;

-- All currently active parking sessions with elapsed time
CREATE VIEW active_parking_sessions AS
SELECT
    t.ticket_id,
    t.plate_number,
    v.vehicle_type,
    t.spot_id,
    s.floor_number,
    s.spot_type,
    t.entry_time,
    EXTRACT(EPOCH FROM (NOW() - t.entry_time)) / 60  AS minutes_parked
FROM  parking_tickets t
JOIN  vehicles        v ON t.plate_number = v.plate_number
JOIN  parking_spots   s ON t.spot_id       = s.spot_id
WHERE t.status = 'ACTIVE';

-- Daily revenue summary
CREATE VIEW daily_revenue AS
SELECT
    DATE(exit_time)     AS parking_date,
    v.vehicle_type,
    COUNT(*)            AS total_sessions,
    SUM(t.fee)          AS total_revenue
FROM  parking_tickets t
JOIN  vehicles        v ON t.plate_number = v.plate_number
WHERE t.status = 'COMPLETED'
GROUP BY DATE(exit_time), v.vehicle_type
ORDER BY parking_date DESC, v.vehicle_type;
