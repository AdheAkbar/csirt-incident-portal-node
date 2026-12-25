CREATE TABLE IF NOT EXISTS otp_limits (
    bucket_key CHAR(64) CHARACTER SET ascii PRIMARY KEY,
    attempts INT UNSIGNED NOT NULL,
    window_end DATETIME NOT NULL,
    INDEX (window_end)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
