const express = require('express');
const path = require('path');
const app = express();
app.set('view engine', 'ejs');
app.set('views', path.join(process.cwd(), 'src', 'views'));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(process.cwd(), 'public')));

let loggedIn = true;
const reports = [
  { id: 1, ticket_ref: 'CSIRT-2026-001', reported_at: new Date(), reporter_name: 'Budi Santoso', reporter_email: 'budi@lampungprov.go.id', agency_name: 'Diskominfotik Provinsi Lampung', incident_title: 'Percobaan SQL Injection pada Portal Layanan', description: 'Terdeteksi payload SQL injection berulang pada parameter pencarian.', severity_level: 'Critical', status: 'Pending', admin_notes: 'Menunggu verifikasi log WAF', admin_response: '', attachment_path: '', certificate_path: '' },
  { id: 2, ticket_ref: 'CSIRT-2026-002', reported_at: new Date(Date.now() - 3600000), reporter_name: 'Siti Aminah', reporter_email: 'siti@lampungprov.go.id', agency_name: 'Dinas Kesehatan', incident_title: 'Email Phishing Mengatasnamakan Admin', description: 'Pegawai menerima email tautan login palsu.', severity_level: 'High', status: 'Approved', admin_notes: 'Domain diblokir', admin_response: 'Domain pengirim telah diblokir dan imbauan disebarkan.', attachment_path: '', certificate_path: '' },
  { id: 3, ticket_ref: 'CSIRT-2026-003', reported_at: new Date(Date.now() - 86400000), reporter_name: 'Andi Wijaya', reporter_email: 'andi@lampungprov.go.id', agency_name: 'Bappeda Lampung', incident_title: 'Indikasi Defacement Subdomain', description: 'Halaman utama sempat berubah tampilan.', severity_level: 'Medium', status: 'Pending', admin_notes: '', admin_response: '', attachment_path: '', certificate_path: '' }
];

const viewData = (overrides = {}) => {
  const p = reports.filter(r => r.status === 'Pending').length;
  const a = reports.filter(r => r.status === 'Approved').length;
  const rej = reports.filter(r => r.status === 'Rejected').length;
  const c = reports.filter(r => r.severity_level === 'Critical').length;
  return {
    isLoggedIn: loggedIn, csrfToken: 'preview-csrf', loginError: null, statusFlash: null,
    statsSeverity: { critical: c, high: reports.filter(r=>r.severity_level==='High').length, medium: reports.filter(r=>r.severity_level==='Medium').length, low: reports.filter(r=>r.severity_level==='Low').length },
    statsStatus: { pending: p, approved: a, rejected: rej }, badgePending: p,
    availableYears: [2026, 2025], monthNames: ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'],
    formatDateTimeShort: (d) => new Date(d).toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }),
    formatDateTimeFull: (d) => new Date(d).toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) + ' WIB',
    formatTimeNow: () => new Date().toLocaleTimeString('id-ID', { hour12: false }),
    encryptId: (id) => String(id), filterYear: '', filterMonth: '', filterDate: '', hasActiveFilter: false, filterLabel: '',
    dashboardStats: { p, a, c }, recentReports: reports, listData: reports, incident: reports[0],
    agencies: [{ agency_name: 'Diskominfotik Provinsi Lampung', tot: 4 }, { agency_name: 'Dinas Kesehatan', tot: 3 }, { agency_name: 'Bappeda Lampung', tot: 2 }],
    todayTotal: reports.length, clientIp: '127.0.0.1', adminUsername: 'demo', ...overrides
  };
};

app.get(['/', '/lapor'], (req, res) => res.sendFile(path.join(process.cwd(), 'public', 'index.html')));
for (const f of ['plus-jakarta-sans','jetbrains-mono']) {
  app.get('/fonts/' + f + '.woff2', (_req, res) => res.sendFile(require.resolve('@fontsource-variable/' + f + '/files/' + f + '-latin-wght-normal.woff2')));
}
app.get('/api/portal', (_req, res) => res.json({ csrf_token: 'preview-csrf', site_key: '', authenticated: false, remaining_ms: 0 }));
app.get('/health/ready', (req, res) => res.json({ status: 'ok', ready: true }));
app.get('/masuk-admin', (req, res) => res.render('admin', viewData({ isLoggedIn: false, page: 'login' })));
app.post('/masuk-admin', (req, res) => { loggedIn = true; res.redirect('/admin?page=dashboard'); });
app.post('/admin/logout', (req, res) => { loggedIn = false; res.redirect('/masuk-admin'); });
app.get('/admin', (req, res) => {
  if (!loggedIn) return res.redirect('/masuk-admin');
  if (req.query.action === 'edit') {
    const inc = reports.find(r => String(r.id) === String(req.query.id)) || null;
    return res.render('admin', viewData({ page: 'edit', incident: inc }));
  }
  const page = req.query.page || 'dashboard';
  const listData = page === 'inbox' ? reports.filter(r => r.status === 'Pending') : page === 'archive' ? reports.filter(r => r.status !== 'Pending') : reports;
  res.render('admin', viewData({ page, listData, statusFlash: req.query.flash || null }));
});
app.post('/admin/incidents/update', (req, res) => {
  const inc = reports.find(r => String(r.id) === String(req.body.id));
  if (inc) { inc.status = req.body.status || inc.status; inc.admin_notes = req.body.admin_notes || ''; inc.admin_response = req.body.admin_response || ''; }
  res.redirect('/admin?page=inbox&flash=saved');
});

const port = Number(process.env.PREVIEW_PORT || 3100);
app.listen(port, '127.0.0.1', () => console.log('Server pratinjau aktif pada port ' + port + ' -> buka /lapor atau /masuk-admin'));
