(function () {
  'use strict';

  const STORAGE_KEY = 'csirt_lampung_tickets_v2';
  const defaultTickets = [
    {
      id: 'CSIRT-2026-004',
      reporterName: 'Budi Santoso',
      reporterEmail: 'budi@lampungprov.go.id',
      agency: 'PPID Utama — ppid.lampungprov.go.id',
      incidentDate: '2026-12-23',
      title: 'Perubahan tampilan halaman beranda (web defacement)',
      category: 'Web Defacement',
      severity: 'Kritis',
      status: 'Disetujui',
      chronology: 'Halaman utama ppid.lampungprov.go.id menampilkan berkas index.php yang dimodifikasi pihak tidak dikenal.',
      attachment: 'bukti-defacement-ppid.pdf',
      publicResponse: 'Celah unggah berkas sudah ditambal, kredensial dirotasi, dan layanan pulih dari cadangan bersih.',
      timeline: [
        { label: 'Laporan diterima sistem', time: '23 Des 2026, 09:15 WIB', done: true },
        { label: 'Mitigasi selesai & tanda terima terbit', time: '23 Des 2026, 12:10 WIB', done: true }
      ]
    },
    {
      id: 'CSIRT-2026-003',
      reporterName: 'Siti Rahmawati',
      reporterEmail: 'siti@diskominfotik.lampungprov.go.id',
      agency: 'Dinas Kesehatan — dinkes.lampungprov.go.id',
      incidentDate: '2026-12-22',
      title: 'Tautan phishing mengatasnamakan rekrutmen tenaga kesehatan',
      category: 'Phishing / Penipuan',
      severity: 'Tinggi',
      status: 'Menunggu',
      chronology: 'Ditemukan domain tiruan yang meminta unggahan KTP dan nomor rekening pelamar.',
      attachment: 'tangkapan-layar-phishing.pdf',
      publicResponse: '',
      timeline: [
        { label: 'Laporan diterima sistem', time: '22 Des 2026, 14:20 WIB', done: true },
        { label: 'Menunggu verifikasi analis', time: 'Sedang diproses', done: false }
      ]
    }
  ];

  function loadTickets() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return [...defaultTickets];
  }

  function saveTickets(list) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(list)); } catch (e) {}
  }

  const state = {
    tickets: loadTickets(),
    selectedTicketId: null,
    directSearchQuery: '',
    otpSession: { pendingEmail: '', generatedCode: '', verifiedEmail: '' },
    attachedFile: null
  };

  const faqItems = [
    { q: 'Siapa saja yang dapat melaporkan insiden melalui portal ini?', a: 'Seluruh pengelola sistem elektronik OPD di lingkungan Pemerintah Provinsi Lampung serta masyarakat yang menemukan celah keamanan layanan digital.' },
    { q: 'Apakah pelapor wajib melampirkan berkas PDF?', a: 'Bersifat opsional agar insiden darurat tetap cepat dilaporkan, namun melampirkan tangkapan layar atau log akan mempercepat analisis.' },
    { q: 'Bagaimana cara kerja verifikasi OTP pada Lacak & Riwayat?', a: 'Masukkan email yang dipakai saat melapor, lalu verifikasi kode 6 digit untuk membuka riwayat laporan Anda.' },
    { q: 'Kapan tanda terima resmi penyelesaian insiden tersedia?', a: 'Tanda terima tersedia pada detail tiket dan dapat dicetak/diunduh segera setelah laporan diverifikasi tim CSIRT.' }
  ];

  const esc = (s) => String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const formatNowWib = () => new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date()).replace('.', ':') + ' WIB';

  function showToast(msg, type) {
    const region = document.getElementById('toastRegion');
    const el = document.createElement('div');
    el.className = `pointer-events-auto flex items-center gap-2.5 rounded-xl border px-4 py-3 text-xs font-medium shadow-md ${type === 'error' ? 'border-red-200 bg-red-50 text-red-800' : 'border-line bg-white text-ink'}`;
    el.innerHTML = `<span class="h-2 w-2 shrink-0 rounded-full ${type === 'error' ? 'bg-red-600' : 'bg-brand'}"></span><span>${esc(msg)}</span>`;
    region.appendChild(el);
    setTimeout(() => el.remove(), 3500);
  }

  function badge(val, isStatus) {
    const map = isStatus
      ? { Menunggu: 'border-amber-200 bg-amber-50 text-amber-700', Disetujui: 'border-green-200 bg-green-50 text-green-700', Ditolak: 'border-red-200 bg-red-50 text-red-700' }
      : { Kritis: 'border-red-200 bg-red-50 text-red-700', Tinggi: 'border-orange-200 bg-orange-50 text-orange-700', Sedang: 'border-amber-200 bg-amber-50 text-amber-700', Rendah: 'border-green-200 bg-green-50 text-green-700' };
    return `<span class="inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${map[val] || 'border-line bg-surface text-ink-secondary'}">${esc(val)}</span>`;
  }

  function setTab(key, scroll) {
    ['lapor', 'lacak', 'panduan', 'kontak'].forEach((k) => {
      document.getElementById(`tabBtn-${k}`).setAttribute('aria-selected', String(k === key));
      document.getElementById(`panel-${k}`).classList.toggle('hidden', k !== key);
    });
    document.getElementById('mobileNavDrawer').classList.add('hidden');
    if (key === 'lacak') renderTracker();
    if (scroll) document.getElementById('workspace').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function renderStats() {
    document.getElementById('heroTotalTickets').textContent = String(state.tickets.length);
    document.getElementById('heroResolvedTickets').textContent = String(state.tickets.filter((t) => t.status === 'Disetujui').length);
  }

  function updateSeverityUI() {
    const hints = { Rendah: 'Target respons: maks. 24 jam kerja.', Sedang: 'Target respons: maks. 12 jam kerja.', Tinggi: 'Target respons: maks. 4 jam.', Kritis: 'Prioritas darurat — target respons kurang dari 2 jam.' };
    const val = document.querySelector('input[name="severity"]:checked')?.value || 'Sedang';
    document.getElementById('severitySlaHint').textContent = hints[val] || '';
    document.querySelectorAll('.severity-option').forEach((card) => {
      const checked = card.querySelector('input').checked;
      card.classList.toggle('border-brand', checked);
      card.classList.toggle('bg-brand-soft/60', checked);
      card.classList.toggle('border-line', !checked);
    });
  }

  function renderTracker() {
    let list = [...state.tickets];
    if (state.otpSession.verifiedEmail) {
      list = list.filter((t) => t.reporterEmail.toLowerCase() === state.otpSession.verifiedEmail.toLowerCase());
    }
    if (state.directSearchQuery) {
      const q = state.directSearchQuery.toLowerCase();
      list = list.filter((t) => t.id.toLowerCase().includes(q) || t.agency.toLowerCase().includes(q) || t.title.toLowerCase().includes(q));
    }
    document.getElementById('publicListCount').textContent = String(list.length);
    const listEl = document.getElementById('publicTicketList');
    if (!list.length) {
      listEl.innerHTML = '<div class="rounded-xl border border-line bg-surface p-4 text-center text-xs text-ink-muted">Tidak ada tiket ditemukan.</div>';
      document.getElementById('publicTicketDetail').innerHTML = '<p class="text-xs text-ink-muted">Pilih tiket untuk melihat detail penanganan.</p>';
      return;
    }
    if (!list.some((t) => t.id === state.selectedTicketId)) state.selectedTicketId = list[0].id;
    listEl.innerHTML = list.map((t) => `
      <button type="button" data-select-ticket="${esc(t.id)}" class="w-full rounded-xl border p-3.5 text-left ${t.id === state.selectedTicketId ? 'border-brand bg-brand-soft/40' : 'border-line bg-white hover:border-neutral-300'}">
        <div class="flex items-center justify-between gap-2"><span class="font-mono text-xs font-semibold text-ink">${esc(t.id)}</span>${badge(t.status, true)}</div>
        <div class="mt-1.5 line-clamp-1 text-sm font-medium text-ink">${esc(t.title)}</div>
        <div class="mt-1 truncate text-[11px] text-ink-muted">${esc(t.agency)}</div>
      </button>
    `).join('');

    const active = list.find((t) => t.id === state.selectedTicketId) || list[0];
    document.getElementById('publicTicketDetail').innerHTML = `
      <div class="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
        <div>
          <div class="flex flex-wrap items-center gap-2"><span class="font-mono text-sm font-semibold text-ink">${esc(active.id)}</span>${badge(active.severity, false)}${badge(active.status, true)}</div>
          <h3 class="mt-2 text-base font-semibold text-ink">${esc(active.title)}</h3>
          <p class="mt-0.5 text-xs text-ink-secondary">${esc(active.agency)}</p>
        </div>
        <button type="button" data-open-cert="${esc(active.id)}" class="btn-secondary rounded-lg px-3.5 py-2 text-xs font-medium">Tanda Terima &amp; Bukti</button>
      </div>
      <div class="mt-4 rounded-xl border border-line bg-white p-4">
        <div class="text-xs font-semibold text-ink">Kronologi Insiden</div>
        <p class="mt-1.5 text-xs leading-relaxed text-ink-secondary sm:text-sm">${esc(active.chronology)}</p>
      </div>
      <div class="mt-4 rounded-xl border ${active.publicResponse ? 'border-brand-ring bg-brand-soft/60' : 'border-line bg-white'} p-4">
        <div class="text-xs font-semibold text-ink">Tanggapan Resmi Tim CSIRT</div>
        <p class="mt-1 text-xs leading-relaxed text-ink-secondary sm:text-sm">${esc(active.publicResponse || 'Laporan sedang dalam antrean verifikasi analis CSIRT Lampung.')}</p>
      </div>
    `;
  }

  let activeCert = null;
  function openCert(id) {
    const t = state.tickets.find((x) => x.id === id);
    if (!t) return;
    activeCert = t;
    document.getElementById('certificatePrintArea').innerHTML = `
      <div class="rounded-xl border border-line p-6">
        <div class="flex items-start justify-between border-b border-line pb-4">
          <div><div class="text-xs font-semibold text-brand">CSIRT PROVINSI LAMPUNG</div><h4 class="mt-1 text-lg font-semibold text-ink">Tanda Terima &amp; Bukti Penanganan</h4></div>
          <div class="font-mono text-sm font-semibold text-ink">${esc(t.id)}</div>
        </div>
        <dl class="mt-4 grid grid-cols-2 gap-3 text-xs">
          <div><dt class="text-ink-muted">Pelapor</dt><dd class="font-medium text-ink">${esc(t.reporterName)}</dd></div>
          <div><dt class="text-ink-muted">Instansi</dt><dd class="font-medium text-ink">${esc(t.agency)}</dd></div>
          <div><dt class="text-ink-muted">Keparahan</dt><dd class="font-medium text-ink">${esc(t.severity)}</dd></div>
          <div><dt class="text-ink-muted">Status</dt><dd class="font-semibold text-ink">${esc(t.status)}</dd></div>
        </dl>
        <p class="mt-4 border-t border-line pt-4 text-xs text-ink-secondary">${esc(t.publicResponse || 'Laporan teregistrasi di CSIRT Provinsi Lampung.')}</p>
      </div>
    `;
    document.getElementById('certificateModal').classList.remove('hidden');
    document.getElementById('certificateModal').classList.add('flex');
  }

  async function submitForm(e) {
    e.preventDefault();
    const name = document.getElementById('reporterName').value.trim();
    const email = document.getElementById('reporterEmail').value.trim();
    const agency = document.getElementById('agencyName').value.trim();
    const date = document.getElementById('incidentDate').value;
    const title = document.getElementById('incidentTitle').value.trim();
    const chron = document.getElementById('incidentChronology').value.trim();
    const severity = document.querySelector('input[name="severity"]:checked')?.value || 'Sedang';
    const category = document.getElementById('incidentCategory').value;

    if (!name || !email || !agency || !date || !title || chron.length < 10) {
      const sum = document.getElementById('formErrorSummary');
      sum.textContent = 'Mohon lengkapi seluruh kolom wajib sebelum mengirim laporan.';
      sum.classList.remove('hidden');
      return;
    }
    document.getElementById('formErrorSummary').classList.add('hidden');

    let ticketId = `CSIRT-2026-${String(state.tickets.length + 1).padStart(3, '0')}`;
    try {
      const fd = new FormData(document.getElementById('incidentForm'));
      const res = await fetch('/api/incidents', { method: 'POST', body: fd });
      if (res.ok) {
        const data = await res.json();
        if (data.ticket_number || data.ticketId) ticketId = data.ticket_number || data.ticketId;
      }
    } catch (err) {
      // Fallback gracefully when running without live DB
    }

    const newItem = {
      id: ticketId, reporterName: name, reporterEmail: email, agency, incidentDate: date,
      title, category, severity, status: 'Menunggu', chronology: chron,
      attachment: state.attachedFile ? state.attachedFile.name : 'Tidak ada lampiran',
      publicResponse: '',
      timeline: [{ label: 'Laporan diterima sistem', time: formatNowWib(), done: true }]
    };
    state.tickets.unshift(newItem);
    saveTickets(state.tickets);
    state.selectedTicketId = ticketId;
    renderStats();

    document.getElementById('receiptTicketId').textContent = ticketId;
    document.getElementById('receiptAgency').textContent = agency;
    document.getElementById('receiptSeverity').textContent = severity;
    document.getElementById('receiptEmail').textContent = email;
    document.getElementById('incidentFormContainer').classList.add('hidden');
    document.getElementById('incidentReceiptContainer').classList.remove('hidden');
    showToast(`Laporan ${ticketId} berhasil direkam.`);
  }

  // Init
  document.getElementById('incidentDate').value = new Date().toISOString().slice(0, 10);
  document.getElementById('liveWibClock').textContent = formatNowWib();
  updateSeverityUI();
  renderStats();
  renderTracker();

  document.getElementById('faqAccordion').innerHTML = faqItems.map((it, i) => `
    <div>
      <button type="button" data-faq="${i}" class="flex w-full items-center justify-between px-4 py-3.5 text-left text-sm font-medium text-ink hover:bg-surface"><span>${esc(it.q)}</span><span>+</span></button>
      <div id="faqA-${i}" class="${i === 0 ? '' : 'hidden'} px-4 pb-4 text-xs text-ink-secondary">${esc(it.a)}</div>
    </div>
  `).join('');

  document.getElementById('faqAccordion').addEventListener('click', (e) => {
    const b = e.target.closest('[data-faq]');
    if (b) document.getElementById(`faqA-${b.getAttribute('data-faq')}`).classList.toggle('hidden');
  });

  document.querySelectorAll('[data-jump-tab]').forEach((el) => el.addEventListener('click', () => setTab(el.getAttribute('data-jump-tab'), true)));
  document.querySelectorAll('[data-tab]').forEach((el) => el.addEventListener('click', () => setTab(el.getAttribute('data-tab'), false)));
  document.getElementById('mobileMenuBtn').addEventListener('click', () => document.getElementById('mobileNavDrawer').classList.toggle('hidden'));
  document.querySelectorAll('input[name="severity"]').forEach((r) => r.addEventListener('change', updateSeverityUI));
  document.getElementById('setTodayBtn').addEventListener('click', () => { document.getElementById('incidentDate').value = new Date().toISOString().slice(0, 10); });
  document.getElementById('incidentChronology').addEventListener('input', (e) => { document.getElementById('chronologyCounter').textContent = `${e.target.value.length} / 2000 karakter`; });
  document.getElementById('incidentForm').addEventListener('submit', submitForm);
  document.getElementById('fillDemoFormBtn').addEventListener('click', () => {
    document.getElementById('reporterName').value = 'Rina Kusuma';
    document.getElementById('reporterEmail').value = 'rina@disdukcapil.lampungprov.go.id';
    document.getElementById('agencyName').value = 'Disdukcapil — layanan.lampungprov.go.id';
    document.getElementById('incidentTitle').value = 'Indikasi akses tidak sah pada panel layanan';
    document.getElementById('incidentChronology').value = 'Terdeteksi percobaan login berhasil dari IP tidak dikenal di luar jam operasional.';
    document.getElementById('chronologyCounter').textContent = '79 / 2000 karakter';
  });

  const fi = document.getElementById('attachmentInput');
  document.getElementById('browseFileBtn').addEventListener('click', () => fi.click());
  document.getElementById('changeFileBtn').addEventListener('click', () => fi.click());
  document.getElementById('removeFileBtn').addEventListener('click', () => {
    state.attachedFile = null; fi.value = '';
    document.getElementById('dropzoneEmpty').classList.remove('hidden');
    document.getElementById('dropzoneSelected').classList.add('hidden');
  });
  fi.addEventListener('change', (e) => {
    const f = e.target.files[0]; if (!f) return;
    state.attachedFile = f;
    document.getElementById('selectedFileName').textContent = f.name;
    document.getElementById('selectedFileSize').textContent = `${Math.max(1, Math.round(f.size / 1024))} KB`;
    document.getElementById('dropzoneEmpty').classList.add('hidden');
    document.getElementById('dropzoneSelected').classList.remove('hidden');
    document.getElementById('dropzoneSelected').classList.add('flex');
  });

  document.getElementById('copyTicketBtn').addEventListener('click', () => {
    const code = document.getElementById('receiptTicketId').textContent;
    navigator.clipboard?.writeText(code).catch(() => {});
    showToast(`Nomor tiket ${code} disalin.`);
  });
  document.getElementById('receiptTrackBtn').addEventListener('click', () => setTab('lacak', false));
  document.getElementById('receiptNewBtn').addEventListener('click', () => {
    document.getElementById('incidentForm').reset();
    document.getElementById('incidentReceiptContainer').classList.add('hidden');
    document.getElementById('incidentFormContainer').classList.remove('hidden');
  });

  document.getElementById('directTicketSearch').addEventListener('input', (e) => { state.directSearchQuery = e.target.value.trim(); renderTracker(); });
  document.getElementById('directTicketSearchBtn').addEventListener('click', () => { state.directSearchQuery = document.getElementById('directTicketSearch').value.trim(); renderTracker(); });
  document.getElementById('useDemoEmailBtn').addEventListener('click', () => { document.getElementById('otpEmailInput').value = 'budi@lampungprov.go.id'; });
  document.getElementById('sendOtpBtn').addEventListener('click', () => {
    const em = document.getElementById('otpEmailInput').value.trim();
    if (!em.includes('@')) return showToast('Masukkan email valid.', 'error');
    const code = String(Math.floor(100000 + Math.random() * 900000));
    state.otpSession.pendingEmail = em; state.otpSession.generatedCode = code;
    document.getElementById('otpTargetEmailLabel').textContent = em;
    document.getElementById('otpDemoCodeDisplay').textContent = code;
    document.getElementById('otpStepEmail').classList.add('hidden');
    document.getElementById('otpStepVerify').classList.remove('hidden');
  });
  document.getElementById('autofillOtpBtn').addEventListener('click', () => { document.getElementById('otpCodeInput').value = state.otpSession.generatedCode; });
  document.getElementById('cancelOtpBtn').addEventListener('click', () => {
    document.getElementById('otpStepVerify').classList.add('hidden');
    document.getElementById('otpStepEmail').classList.remove('hidden');
  });
  document.getElementById('verifyOtpBtn').addEventListener('click', () => {
    if (document.getElementById('otpCodeInput').value.trim() !== state.otpSession.generatedCode) return showToast('Kode OTP salah.', 'error');
    state.otpSession.verifiedEmail = state.otpSession.pendingEmail;
    document.getElementById('verifiedEmailText').textContent = state.otpSession.verifiedEmail;
    document.getElementById('otpStepVerify').classList.add('hidden');
    document.getElementById('otpStepDone').classList.remove('hidden');
    document.getElementById('otpStepDone').classList.add('flex');
    document.getElementById('otpAuthBadge').classList.remove('hidden');
    renderTracker();
  });
  document.getElementById('resetOtpFilterBtn').addEventListener('click', () => {
    state.otpSession.verifiedEmail = '';
    document.getElementById('otpStepDone').classList.add('hidden');
    document.getElementById('otpAuthBadge').classList.add('hidden');
    document.getElementById('otpStepEmail').classList.remove('hidden');
    renderTracker();
  });

  document.getElementById('publicTicketList').addEventListener('click', (e) => {
    const b = e.target.closest('[data-select-ticket]');
    if (b) { state.selectedTicketId = b.getAttribute('data-select-ticket'); renderTracker(); }
  });
  document.getElementById('publicTicketDetail').addEventListener('click', (e) => {
    const b = e.target.closest('[data-open-cert]');
    if (b) openCert(b.getAttribute('data-open-cert'));
  });
  document.getElementById('closeCertificateBtn').addEventListener('click', () => document.getElementById('certificateModal').classList.add('hidden'));
  document.getElementById('printCertBtn').addEventListener('click', () => window.print());
  document.getElementById('downloadCertTxtBtn').addEventListener('click', () => {
    if (!activeCert) return;
    const blob = new Blob([`TANDA TERIMA CSIRT LAMPUNG\nTiket: ${activeCert.id}\nStatus: ${activeCert.status}\nTanggapan: ${activeCert.publicResponse || '-'}`], { type: 'text/plain' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `tanda-terima-${activeCert.id}.txt`; a.click();
  });
  document.getElementById('evidenceChecklist').addEventListener('change', () => {
    const all = document.querySelectorAll('.checklist-item');
    document.getElementById('checklistProgress').textContent = `${Array.from(all).filter((i) => i.checked).length} / ${all.length} siap`;
  });
})();
