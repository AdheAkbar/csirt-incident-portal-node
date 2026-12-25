-- Jalankan melalui scripts/migrate.js. Tipe FK diambil dari PK incidents.
CREATE TABLE IF NOT EXISTS reporters (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    email_normalized VARCHAR(254) COLLATE utf8mb4_bin NOT NULL UNIQUE,
    last_verified_at DATETIME NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS email_challenges (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    reporter_id BIGINT UNSIGNED NOT NULL,
    challenge_ref VARCHAR(128) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
    code_digest VARCHAR(255) NOT NULL,
    attempts INT UNSIGNED NOT NULL DEFAULT 0,
    expires_at DATETIME NOT NULL,
    consumed_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (reporter_id) REFERENCES reporters(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS admins (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(150) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role ENUM('coordinator','officer','auditor') NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT 1,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Kolom dapat kosong selama rute lama tetap menulis.
ALTER TABLE incidents ADD COLUMN ticket_ref VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NULL;
ALTER TABLE incidents ADD COLUMN submission_key VARCHAR(128) CHARACTER SET ascii COLLATE ascii_bin NULL;
ALTER TABLE incidents ADD COLUMN submission_payload_hash CHAR(64) CHARACTER SET ascii NULL;
ALTER TABLE incidents ADD COLUMN reporter_id BIGINT UNSIGNED NULL;
ALTER TABLE incidents ADD COLUMN incident_date DATE NULL;
ALTER TABLE incidents ADD COLUMN review_status ENUM('PENDING','ACCEPTED','REJECTED') NULL;
ALTER TABLE incidents ADD COLUMN handling_status VARCHAR(32) NULL;
ALTER TABLE incidents ADD COLUMN approval_version INT NOT NULL DEFAULT 0;
ALTER TABLE incidents ADD COLUMN row_version INT NOT NULL DEFAULT 1;
ALTER TABLE incidents ADD COLUMN reviewed_at DATETIME NULL;
ALTER TABLE incidents ADD COLUMN archived_at DATETIME NULL;
CREATE UNIQUE INDEX r1_ticket ON incidents(ticket_ref);
CREATE UNIQUE INDEX r1_submission ON incidents(submission_key);
CREATE INDEX r1_reporter ON incidents(reporter_id, reported_at, id);
CREATE INDEX r1_review ON incidents(review_status, reported_at, id);
CREATE INDEX r1_reported ON incidents(reported_at);
ALTER TABLE incidents ADD CONSTRAINT r1_reporter_fk FOREIGN KEY (reporter_id) REFERENCES reporters(id) ON DELETE RESTRICT;

CREATE TABLE IF NOT EXISTS attachments (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    incident_id {{INCIDENT_ID}} NOT NULL,
    storage_key VARCHAR(160) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
    size_bytes BIGINT UNSIGNED NOT NULL,
    inspection_status ENUM('QUARANTINED','READY','BLOCKED','REMOVED') NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    removed_at DATETIME NULL,
    FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS certificates (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    incident_id {{INCIDENT_ID}} NOT NULL,
    approval_version INT NOT NULL,
    state ENUM('QUEUED','ISSUED','FAILED','REVOKED') NOT NULL,
    storage_key VARCHAR(160) CHARACTER SET ascii COLLATE ascii_bin NULL UNIQUE,
    issued_at DATETIME NULL,
    revoked_at DATETIME NULL,
    failure_code VARCHAR(64) NULL,
    UNIQUE (incident_id, approval_version),
    FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS incident_events (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    incident_id {{INCIDENT_ID}} NOT NULL,
    admin_id BIGINT UNSIGNED NULL,
    event_type VARCHAR(64) NOT NULL,
    from_state VARCHAR(32) NULL,
    to_state VARCHAR(32) NULL,
    internal_note LONGTEXT NULL,
    public_message LONGTEXT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX (incident_id, created_at, id),
    INDEX (event_type, created_at),
    FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE RESTRICT,
    FOREIGN KEY (admin_id) REFERENCES admins(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS audit_logs (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    admin_id BIGINT UNSIGNED NULL,
    incident_id {{INCIDENT_ID}} NULL,
    actor_type VARCHAR(32) NOT NULL,
    action VARCHAR(80) NOT NULL,
    outcome VARCHAR(32) NOT NULL,
    request_ref VARCHAR(128) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX (created_at, id),
    FOREIGN KEY (admin_id) REFERENCES admins(id) ON DELETE RESTRICT,
    FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS jobs (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    incident_id {{INCIDENT_ID}} NULL,
    dedupe_key VARCHAR(180) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
    kind VARCHAR(64) NOT NULL,
    state ENUM('QUEUED','RUNNING','SUCCEEDED','FAILED') NOT NULL,
    attempts INT UNSIGNED NOT NULL DEFAULT 0,
    available_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    locked_at DATETIME NULL,
    finished_at DATETIME NULL,
    failure_code VARCHAR(64) NULL,
    INDEX (state, available_at),
    FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS app_sessions (
    session_id VARCHAR(160) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
    namespace ENUM('admin','reporter') NOT NULL,
    expires_at DATETIME(3) NOT NULL,
    data MEDIUMTEXT NOT NULL,
    INDEX (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
