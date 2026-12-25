-- Hanya untuk profil lokal terisolasi. Semua identitas dan kejadian fiktif.
CREATE TABLE IF NOT EXISTS incidents (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    reporter_name VARCHAR(150) NOT NULL,
    reporter_email VARCHAR(254) NOT NULL,
    agency_name VARCHAR(200) NOT NULL,
    incident_title VARCHAR(255) NOT NULL,
    description TEXT NOT NULL,
    severity_level ENUM('Critical','High','Medium','Low') NOT NULL,
    attachment_path VARCHAR(255),
    status ENUM('Pending','Approved','Rejected') NOT NULL DEFAULT 'Pending',
    reported_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    admin_notes TEXT,
    admin_response TEXT,
    certificate_path VARCHAR(255)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO incidents (reporter_name, reporter_email, agency_name, incident_title, description, severity_level,
    attachment_path, status, reported_at, admin_notes, admin_response, certificate_path)
SELECT * FROM (
    SELECT 'Pelapor Demo A' n, 'demo-a@example.test' e, 'Instansi Contoh' a, 'Gangguan portal latihan' t,
        '[Waktu Kejadian: 2025-02-10] Portal latihan tidak tersedia.' d, 'High' s,
        'uploads/bukti-demo.pdf' b, 'Pending' st, '2025-02-10 09:30:00' w, NULL i, NULL p, NULL c
    UNION ALL SELECT 'Pelapor Demo B','demo-b@example.test','Unit Simulasi','Pemulihan layanan latihan',
        '[Waktu Kejadian: 2025-02-11] Layanan simulasi sudah pulih.','Critical',NULL,'Approved',
        '2025-02-11 11:30:00','Catatan khusus petugas demo','Laporan latihan diterima.','uploads/certificates/contoh.pdf'
    UNION ALL SELECT 'Pelapor Demo A',' DEMO-A@example.test ','Instansi Contoh','Laporan latihan ganda',
        '[Waktu Kejadian: 2025-02-12] Laporan duplikat.','Low',NULL,'Rejected',
        '2025-02-12 10:00:00','Contoh duplikasi','Laporan sudah tercatat.',NULL
) AS contoh WHERE NOT EXISTS (SELECT 1 FROM incidents);
