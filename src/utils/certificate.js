'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const PDFDocument = require('pdfkit');
const config = require('../config/env');

const TEMPLATE_WIDTH = 1111;
const TEMPLATE_HEIGHT = 786;
const MAX_TEXT_WIDTH = 920;
const BASE_FONT_SIZE = 80;
const MIN_FONT_SIZE = 32;
// Posisi baseline di template.jpg ~410px (di antara "Diberikan Kepada" & garis horizontal)
const NAME_BASELINE_Y = 410;

/**
 * Generate sertifikat apresiasi PDF dari template.jpg + font GreatVibes.
 * Mengembalikan path relatif untuk disimpan di database (uploads/certificates/cert-xxx.pdf).
 */
async function generateCertificatePdf(incidentId, reporterName) {
    const safeName = String(reporterName || '').trim().slice(0, 120);
    if (!safeName) {
        throw new Error('Nama pelapor kosong.');
    }

    const templatePath = path.join(config.publicDir, 'assets', 'template.jpg');
    const fontPath = path.join(config.fontsDir, 'GreatVibes-Regular-webfont.ttf');

    if (!fs.existsSync(fontPath)) {
        throw new Error('Font GreatVibes-Regular-webfont.ttf tidak ditemukan di folder fonts/.');
    }
    if (!fs.existsSync(templatePath)) {
        throw new Error('Gambar template.jpg tidak ditemukan di folder public/assets/.');
    }

    await fs.promises.mkdir(config.certificatesDir, { recursive: true });

    const filename = `cert-${incidentId}-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}.pdf`;
    const outputPath = path.join(config.certificatesDir, filename);
    const dbPath = `uploads/certificates/${filename}`;

    await new Promise((resolve, reject) => {
        const doc = new PDFDocument({
            size: [TEMPLATE_WIDTH, TEMPLATE_HEIGHT],
            margin: 0,
            info: {
                Title: `Sertifikat Apresiasi - ${safeName}`,
                Author: 'CSIRT Diskominfotik Provinsi Lampung',
                Subject: 'Apresiasi Pelaporan Insiden Keamanan Siber',
            },
        });

        const stream = fs.createWriteStream(outputPath);
        stream.on('finish', resolve);
        stream.on('error', reject);
        doc.on('error', reject);

        doc.pipe(stream);

        // Background template sertifikat
        doc.image(templatePath, 0, 0, {
            width: TEMPLATE_WIDTH,
            height: TEMPLATE_HEIGHT,
        });

        // Font kaligrafi lokal
        doc.registerFont('GreatVibes', fontPath);
        doc.font('GreatVibes').fillColor('#000000');

        // Sesuaikan ukuran font jika nama sangat panjang
        let fontSize = BASE_FONT_SIZE;
        doc.fontSize(fontSize);
        while (doc.widthOfString(safeName) > MAX_TEXT_WIDTH && fontSize > MIN_FONT_SIZE) {
            fontSize -= 2;
            doc.fontSize(fontSize);
        }

        // Hitung posisi Y agar baseline berada tepat di NAME_BASELINE_Y
        const ascentPx = (doc._font.ascender / 1000) * fontSize;
        const textY = NAME_BASELINE_Y - ascentPx;

        doc.text(safeName, 0, textY, {
            width: TEMPLATE_WIDTH,
            align: 'center',
            lineBreak: false,
        });

        doc.end();
    });

    return dbPath;
}

module.exports = { generateCertificatePdf };
