/* =========================================================
   TAHAP 5: 2.2 REKAP PRESENSI, PORTAL KEPSEK & PORTAL SISWA
   ========================================================= */

// =========================================================
// 2.2 HALAMAN REKAP PRESENSI (#/guru/intrakurikuler/rekap-presensi)
// =========================================================
function renderRekapPresensiPage(params = {}) {
    const tanggalDipilih = (params.tanggal && /^\d{4}-\d{2}-\d{2}$/.test(params.tanggal))
        ? params.tanggal
        : null;

    if (tanggalDipilih) {
        renderDetailRekapTanggal(tanggalDipilih);
    } else {
        renderDaftarRekapPresensi();
    }
}

// Komponen Pemilih Tanggal Masa Lampau (Selalu muncul di bagian atas Rekap Presensi)
function buatKartuPilihTanggalRekap(defaultTanggal, sedangDiDetail = false) {
    return `
        <section class="panel-card rekap-filter-card">
            <div class="rekap-filter-inner">
                <div class="rekap-filter-info">
                    <h2>Atur Tanggal Rekap Presensi</h2>
                    <p>Pilih tanggal hari ini atau tanggal masa lampau, lalu klik <strong>Rekap Tanggal Ini</strong> untuk membuka halamannya.</p>
                </div>

                <div class="rekap-filter-controls">
                    <input type="date"
                        id="rekap-pilih-tanggal"
                        class="form-control"
                        value="${defaultTanggal}">
                    <button type="button" class="btn btn-primary" onclick="bukaRekapTanggalTerpilih()">
                        Rekap Tanggal Ini
                    </button>
                    ${sedangDiDetail ? `
                        <button type="button" class="btn btn-secondary" onclick="navigateTo('/guru/intrakurikuler/rekap-presensi')">
                            Semua Riwayat
                        </button>
                    ` : ''}
                </div>
            </div>
        </section>
    `;
}

function bukaRekapTanggalTerpilih() {
    const input = document.getElementById('rekap-pilih-tanggal');
    const tgl = input ? input.value : '';

    if (!tgl) {
        showToast('Silakan pilih tanggal terlebih dahulu.', 'warning');
        return;
    }

    const targetPath = `/guru/intrakurikuler/rekap-presensi?tanggal=${tgl}`;
    const currentHash = window.location.hash.replace(/^#/, '');

    if (currentHash === targetPath) {
        renderDetailRekapTanggal(tgl);
    } else {
        navigateTo(targetPath);
    }
}

// Tampilan A: Daftar Semua Rekapan Presensi Tersimpan
function renderDaftarRekapPresensi() {
    const semuaPresensi = EduDB.get('presensi', {});
    const daftarTanggal = Object.keys(semuaPresensi).sort((a, b) => b.localeCompare(a));

    // Hitung akumulasi total kehadiran dari seluruh riwayat
    let akumulasi = { Hadir: 0, Sakit: 0, Izin: 0, Alpa: 0 };
    daftarTanggal.forEach(tgl => {
        const rec = semuaPresensi[tgl]?.records || [];
        const r = hitungRingkasanPresensi(rec);
        akumulasi.Hadir += r.Hadir;
        akumulasi.Sakit += r.Sakit;
        akumulasi.Izin += r.Izin;
        akumulasi.Alpa += r.Alpa;
    });

    const rowsHTML = daftarTanggal.length === 0
        ? `
            <tr>
                <td colspan="6" class="table-empty">
                    Belum ada rekapan presensi yang tersimpan. Lakukan pencatatan di menu <strong>2.1 Presensi Harian</strong>
                    atau pilih tanggal di atas untuk memulai rekap masa lampau.
                </td>
            </tr>
        `
        : daftarTanggal.map((tgl, index) => {
            const item = semuaPresensi[tgl];
            const ringkasan = hitungRingkasanPresensi(item.records || []);
            const jamSimpan = formatJamSimpan(item.savedAt);

            return `
                <tr>
                    <td class="col-center">${index + 1}</td>
                    <td>
                        <div class="siswa-cell-name">${formatTanggalIndo(tgl)}</div>
                        <div class="siswa-cell-sub">Kode Tanggal: ${tgl}</div>
                    </td>
                    <td>
                        <span class="saved-mini-tag">✓ ${jamSimpan ? 'Pukul ' + jamSimpan : 'Tersimpan'}</span>
                    </td>
                    <td>
                        <div class="mini-rekap-pills">
                            <span class="mini-pill st-hadir">H: ${ringkasan.Hadir}</span>
                            <span class="mini-pill st-sakit">S: ${ringkasan.Sakit}</span>
                            <span class="mini-pill st-izin">I: ${ringkasan.Izin}</span>
                            <span class="mini-pill st-alpa">A: ${ringkasan.Alpa}</span>
                        </div>
                    </td>
                    <td class="col-center"><strong>${ringkasan.total}</strong></td>
                    <td>
                        <div class="action-group">
                            <button type="button" class="btn-sm btn-soft-primary" onclick="navigateTo('/guru/intrakurikuler/rekap-presensi?tanggal=${tgl}')">
                                Lihat Rekap
                            </button>
                            <button type="button" class="btn-sm btn-soft-neutral" onclick="navigateTo('/guru/intrakurikuler/presensi?tanggal=${tgl}')">
                                Edit
                            </button>
                            <button type="button" class="btn-sm btn-soft-danger" onclick="hapusRekapPresensi('${tgl}', false)">
                                Hapus
                            </button>
                        </div>
                    </td>
                </tr>
            `;
        }).join('');

    const content = `
        ${buatKartuPilihTanggalRekap(getTodayDateString(), false)}

        <!-- Ringkasan Akumulasi Semua Rekapan -->
        <section class="stats-strip">
            <div class="stat-box">
                <span class="stat-label">Total Hari Terekap</span>
                <strong class="stat-value">${daftarTanggal.length} Hari</strong>
            </div>
            <div class="stat-box">
                <span class="stat-label">Akumulasi Hadir</span>
                <strong class="stat-value" style="color: #166534;">${akumulasi.Hadir}</strong>
            </div>
            <div class="stat-box">
                <span class="stat-label">Akumulasi Sakit / Izin</span>
                <strong class="stat-value" style="color: #1e40af;">${akumulasi.Sakit} / ${akumulasi.Izin}</strong>
            </div>
            <div class="stat-box">
                <span class="stat-label">Akumulasi Alpa</span>
                <strong class="stat-value" style="color: #991b1b;">${akumulasi.Alpa}</strong>
            </div>
        </section>

        <!-- Tabel Riwayat Rekapan Presensi -->
        <section class="panel-card">
            <div class="panel-header panel-header-flex">
                <div>
                    <h2>Wadah Riwayat Presensi Tersimpan</h2>
                    <p>Seluruh presensi harian yang telah disimpan otomatis masuk dan terarsip rapi di sini.</p>
                </div>
                <button type="button" class="btn btn-secondary" onclick="navigateTo('/guru/intrakurikuler/presensi')">
                    + Isi Presensi Hari Ini
                </button>
            </div>

            <div class="table-responsive">
                <table class="data-table">
                    <thead>
                        <tr>
                            <th style="width: 54px;" class="col-center">No</th>
                            <th>Tanggal Presensi</th>
                            <th style="width: 150px;">Status Simpan</th>
                            <th style="min-width: 240px;">Ringkasan Kehadiran</th>
                            <th style="width: 90px;" class="col-center">Siswa</th>
                            <th style="width: 235px;">Aksi</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${rowsHTML}
                    </tbody>
                </table>
            </div>
        </section>
    `;

    renderGuruLayout({
        title: '2.2 Rekap Presensi',
        subtitle: 'Arsip presensi harian, rekap tanggal masa lampau, dan pengelolaan data kehadiran.',
        backUrl: '/guru/intrakurikuler',
        backLabel: 'Kembali ke Intrakurikuler',
        breadcrumbs: [
            { label: 'Dashboard Guru', url: '/guru/dashboard' },
            { label: 'Intrakurikuler', url: '/guru/intrakurikuler' },
            { label: 'Rekap Presensi' }
        ],
        content
    });
}

// Tampilan B: Halaman Detail Rekap untuk Tanggal yang Dipilih (?tanggal=YYYY-MM-DD)
function renderDetailRekapTanggal(tanggal) {
    const semuaPresensi = EduDB.get('presensi', {});
    const dataTanggal = semuaPresensi[tanggal] || null;
    const tanggalLabel = formatTanggalIndo(tanggal);

    let detailBodyHTML = '';

    if (!dataTanggal || !Array.isArray(dataTanggal.records) || dataTanggal.records.length === 0) {
        // Jika pada tanggal masa lampau tersebut belum ada rekapan tersimpan
        detailBodyHTML = `
            <section class="empty-page-card">
                <div class="empty-icon">
                    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                        <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                        <line x1="16" y1="2" x2="16" y2="6"></line>
                        <line x1="8" y1="2" x2="8" y2="6"></line>
                        <line x1="3" y1="10" x2="21" y2="10"></line>
                    </svg>
                </div>
                <h2>Belum Ada Rekapan pada Tanggal Ini</h2>
                <p>
                    Tidak ditemukan catatan presensi untuk <strong>${tanggalLabel}</strong> (${tanggal}).
                    Anda dapat langsung membuat atau melengkapi presensi untuk tanggal tersebut sekarang.
                </p>
                <div class="empty-actions">
                    <button type="button" class="btn btn-primary" onclick="navigateTo('/guru/intrakurikuler/presensi?tanggal=${tanggal}')">
                        Isi Presensi Tanggal Ini →
                    </button>
                    <button type="button" class="btn btn-secondary" onclick="navigateTo('/guru/intrakurikuler/rekap-presensi')">
                        Kembali ke Semua Riwayat
                    </button>
                </div>
            </section>
        `;
    } else {
        const ringkasan = hitungRingkasanPresensi(dataTanggal.records);
        const jamSimpan = formatJamSimpan(dataTanggal.savedAt);

        const rowsHTML = dataTanggal.records.map((rec, idx) => `
            <tr>
                <td class="col-center">${idx + 1}</td>
                <td><strong>${escapeHtml(rec.nisn || '-')}</strong></td>
                <td><strong>${escapeHtml(rec.nama)}</strong></td>
                <td class="col-center">${rec.jk === 'L' ? 'Laki-laki' : 'Perempuan'}</td>
                <td class="col-center">
                    <span class="status-badge-solid ${getStatusClass(rec.status)}">
                        ${escapeHtml(rec.status)}
                    </span>
                </td>
                <td>${escapeHtml(rec.catatan || '-')}</td>
            </tr>
        `).join('');

        detailBodyHTML = `
            <!-- Ringkasan Warna Tanggal Terpilih -->
            <section class="presensi-summary-grid">
                <div class="summary-card st-hadir">
                    <span>Hadir</span>
                    <strong>${ringkasan.Hadir}</strong>
                </div>
                <div class="summary-card st-sakit">
                    <span>Sakit</span>
                    <strong>${ringkasan.Sakit}</strong>
                </div>
                <div class="summary-card st-izin">
                    <span>Izin</span>
                    <strong>${ringkasan.Izin}</strong>
                </div>
                <div class="summary-card st-alpa">
                    <span>Alpa</span>
                    <strong>${ringkasan.Alpa}</strong>
                </div>
            </section>

            <!-- Tabel Detail Kehadiran -->
            <section class="panel-card">
                <div class="panel-header panel-header-flex">
                    <div>
                        <h2>Detail Rekap: ${tanggalLabel}</h2>
                        <p>
                            Total tercatat: <strong>${ringkasan.total} siswa</strong>
                            ${jamSimpan ? ` • Terakhir disimpan pukul <strong>${jamSimpan}</strong>` : ''}
                        </p>
                    </div>
                    <div class="action-group">
                        <button type="button" class="btn btn-secondary" onclick="navigateTo('/guru/intrakurikuler/presensi?tanggal=${tanggal}')">
                            Ubah Presensi Tanggal Ini
                        </button>
                        <button type="button" class="btn btn-danger-outline" onclick="hapusRekapPresensi('${tanggal}', true)">
                            Hapus Rekapan Ini
                        </button>
                    </div>
                </div>

                <div class="table-responsive">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th style="width: 54px;" class="col-center">No</th>
                                <th style="width: 140px;">NIS / NISN</th>
                                <th>Nama Siswa</th>
                                <th style="width: 120px;" class="col-center">L / P</th>
                                <th style="width: 125px;" class="col-center">Keterangan</th>
                                <th>Catatan</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${rowsHTML}
                        </tbody>
                    </table>
                </div>
            </section>
        `;
    }

    const content = `
        ${buatKartuPilihTanggalRekap(tanggal, true)}
        ${detailBodyHTML}
    `;

    renderGuruLayout({
        title: `Rekap Presensi — ${tanggalLabel}`,
        subtitle: `Menampilkan arsip kehadiran untuk kode tanggal ${tanggal}.`,
        backUrl: '/guru/intrakurikuler/rekap-presensi',
        backLabel: 'Kembali ke Daftar Rekap Presensi',
        breadcrumbs: [
            { label: 'Dashboard Guru', url: '/guru/dashboard' },
            { label: 'Intrakurikuler', url: '/guru/intrakurikuler' },
            { label: 'Rekap Presensi', url: '/guru/intrakurikuler/rekap-presensi' },
            { label: tanggal }
        ],
        content
    });
}

function hapusRekapPresensi(tanggal, kembaliKeDaftar) {
    const semuaPresensi = EduDB.get('presensi', {});
    if (!semuaPresensi[tanggal]) return;

    if (!confirm(`Hapus rekapan presensi tanggal ${formatTanggalIndo(tanggal)} (${tanggal}) secara permanen?`)) {
        return;
    }

    delete semuaPresensi[tanggal];
    EduDB.set('presensi', semuaPresensi);
    showToast(`Rekapan presensi tanggal ${tanggal} berhasil dihapus.`, 'info');

    if (kembaliKeDaftar) {
        navigateTo('/guru/intrakurikuler/rekap-presensi');
    } else {
        renderDaftarRekapPresensi();
    }
}

// =========================================================
// PORTAL KEPALA SEKOLAH (#/kepsek/dashboard)
// =========================================================
function renderKepsekDashboard() {
    const app = document.getElementById('app');
    const session = EduDB.getSession();

    const daftarSiswa = EduDB.get('siswa', []);
    const daftarJadwal = EduDB.get('jadwal', []);
    const daftarEkskul = EduDB.get('ekskul', []);
    const semuaPresensi = EduDB.get('presensi', {});
    const daftarTanggal = Object.keys(semuaPresensi).sort((a, b) => b.localeCompare(a));

    const recentPresensiHTML = daftarTanggal.length === 0
        ? `<tr><td colspan="4" class="table-empty">Belum ada laporan presensi yang dikirim guru.</td></tr>`
        : daftarTanggal.slice(0, 5).map(tgl => {
            const r = hitungRingkasanPresensi(semuaPresensi[tgl].records || []);
            return `
                <tr>
                    <td><strong>${formatTanggalIndo(tgl)}</strong></td>
                    <td class="col-center">${r.total} Siswa</td>
                    <td>
                        <div class="mini-rekap-pills">
                            <span class="mini-pill st-hadir">H: ${r.Hadir}</span>
                            <span class="mini-pill st-sakit">S: ${r.Sakit}</span>
                            <span class="mini-pill st-izin">I: ${r.Izin}</span>
                            <span class="mini-pill st-alpa">A: ${r.Alpa}</span>
                        </div>
                    </td>
                    <td><span class="saved-mini-tag">✓ Tercatat</span></td>
                </tr>
            `;
        }).join('');

    app.innerHTML = `
        <div class="portal-shell">
            <header class="portal-topbar">
                <div class="topbar-inner">
                    <div class="topbar-brand">
                        <div class="topbar-logo">EA</div>
                        <div>
                            <div class="topbar-title">EduAdmin & Asesmen</div>
                            <div class="topbar-sub">Portal Kepala Sekolah</div>
                        </div>
                    </div>

                    <div class="topbar-user">
                        <div class="user-chip">
                            <span class="user-avatar">K</span>
                            <div class="user-meta">
                                <strong>${escapeHtml(session.name)}</strong>
                                <span>Pimpinan</span>
                            </div>
                        </div>
                        <button type="button" class="btn-logout" onclick="logout()">Keluar</button>
                    </div>
                </div>
            </header>

            <main class="portal-main">
                <div class="page-head">
                    <h1 class="page-title">Dashboard Monitoring Kepala Sekolah</h1>
                    <p class="page-subtitle">Ringkasan administrasi kelas, kehadiran siswa, dan kesiapan asesmen satuan pendidikan.</p>
                </div>

                <section class="stats-strip">
                    <div class="stat-box">
                        <span class="stat-label">Total Siswa Terdata</span>
                        <strong class="stat-value">${daftarSiswa.length}</strong>
                    </div>
                    <div class="stat-box">
                        <span class="stat-label">Sesi Jadwal Pelajaran</span>
                        <strong class="stat-value">${daftarJadwal.length}</strong>
                    </div>
                    <div class="stat-box">
                        <span class="stat-label">Kegiatan Ekstrakurikuler</span>
                        <strong class="stat-value">${daftarEkskul.length}</strong>
                    </div>
                    <div class="stat-box">
                        <span class="stat-label">Hari Presensi Terekap</span>
                        <strong class="stat-value">${daftarTanggal.length} Hari</strong>
                    </div>
                </section>

                <section class="panel-card">
                    <div class="panel-header panel-header-flex">
                        <div>
                            <h2>Laporan Presensi Terbaru</h2>
                            <p>5 catatan kehadiran terbaru yang tersimpan oleh guru kelas.</p>
                        </div>
                        <div class="action-group">
                            <button type="button" class="btn btn-secondary" onclick="notifBelumBerfungsi('Monitoring Penilaian Akademik')">
                                Cek Penilaian Akademik
                            </button>
                            <button type="button" class="btn btn-secondary" onclick="notifBelumBerfungsi('Laporan Analisis Raport')">
                                Cek Analisis Raport
                            </button>
                        </div>
                    </div>

                    <div class="table-responsive">
                        <table class="data-table">
                            <thead>
                                <tr>
                                    <th>Tanggal</th>
                                    <th class="col-center">Jumlah Siswa</th>
                                    <th>Ringkasan Kehadiran</th>
                                    <th>Status</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${recentPresensiHTML}
                            </tbody>
                        </table>
                    </div>
                </section>
                ${typeof buatSectionEvaluasiKokurikulerKepsek === 'function' ? buatSectionEvaluasiKokurikulerKepsek() : ''}
                ${typeof buatSectionMonitoringEkskulKepsek === 'function' ? buatSectionMonitoringEkskulKepsek() : ''}
            </main>
        </div>
    `;
}

// =========================================================
// PORTAL SISWA (#/siswa/dashboard)
// =========================================================
function renderSiswaDashboard() {
    const app = document.getElementById('app');
    const session = EduDB.getSession();

    const daftarSiswa = EduDB.get('siswa', []);
    const siswaAktif = daftarSiswa.find(s => s.account && s.account.username === session.username);
    const semuaJadwal = EduDB.get('jadwal', []);
    const daftarEkskul = EduDB.get('ekskul', []);
    const semuaPresensi = EduDB.get('presensi', {});

    // Hitung rekap kehadiran pribadi siswa
    if (siswaAktif && typeof renderPortalSiswaModern === 'function') {
        renderPortalSiswaModern(siswaAktif);
        return;
    }
    const hadirPribadi = { Hadir: 0, Sakit: 0, Izin: 0, Alpa: 0 };
    if (siswaAktif) {
        Object.values(semuaPresensi).forEach(hari => {
            const match = (hari.records || []).find(r => r.siswaId === siswaAktif.id);
            if (match && hadirPribadi[match.status] !== undefined) {
                hadirPribadi[match.status]++;
            }
        });
    }

    const jadwalTerurut = [...semuaJadwal].sort((a, b) => {
        const diff = URUTAN_HARI.indexOf(a.hari) - URUTAN_HARI.indexOf(b.hari);
        return diff !== 0 ? diff : a.jamMulai.localeCompare(b.jamMulai);
    });

    const jadwalRowsHTML = jadwalTerurut.length === 0
        ? `<tr><td colspan="3" class="table-empty">Jadwal pelajaran belum diatur oleh guru kelas.</td></tr>`
        : jadwalTerurut.map(j => `
            <tr>
                <td><span class="day-badge">${escapeHtml(j.hari)}</span></td>
                <td><strong>${escapeHtml(j.jamMulai)} – ${escapeHtml(j.jamSelesai)}</strong></td>
                <td><strong>${escapeHtml(j.mapel)}</strong></td>
            </tr>
        `).join('');

    const ekskulRowsHTML = daftarEkskul.length === 0
        ? `<div class="table-empty-box">Belum ada jadwal ekstrakurikuler yang tersedia.</div>`
        : `<div class="ekskul-grid">
            ${daftarEkskul.map(e => `
                <article class="ekskul-card">
                    <div class="ekskul-card-head">
                        <h3>${escapeHtml(e.nama)}</h3>
                        <span class="day-badge">${escapeHtml(e.hari || '-')}</span>
                    </div>
                    <div class="ekskul-meta">
                        <div><span>Waktu</span><strong>${escapeHtml(e.jamMulai)} – ${escapeHtml(e.jamSelesai)}</strong></div>
                        <div><span>Pembina</span><strong>${escapeHtml(e.pembina || '-')}</strong></div>
                        <div><span>Lokasi</span><strong>${escapeHtml(e.lokasi || '-')}</strong></div>
                    </div>
                </article>
            `).join('')}
        </div>`;

    app.innerHTML = `
        <div class="portal-shell">
            <header class="portal-topbar">
                <div class="topbar-inner">
                    <div class="topbar-brand">
                        <div class="topbar-logo">EA</div>
                        <div>
                            <div class="topbar-title">EduAdmin & Asesmen</div>
                            <div class="topbar-sub">Portal Siswa</div>
                        </div>
                    </div>

                    <div class="topbar-user">
                        <div class="user-chip">
                            <span class="user-avatar">${escapeHtml(session.name.charAt(0).toUpperCase())}</span>
                            <div class="user-meta">
                                <strong>${escapeHtml(session.name)}</strong>
                                <span>NISN: ${escapeHtml(siswaAktif ? siswaAktif.nisn : '-')}</span>
                            </div>
                        </div>
                        <button type="button" class="btn-logout" onclick="logout()">Keluar</button>
                    </div>
                </div>
            </header>

            <main class="portal-main">
                <div class="page-head">
                    <h1 class="page-title">Halo, ${escapeHtml(session.name)}</h1>
                    <p class="page-subtitle">Akses asesmen pembelajaran, catatan kehadiran pribadi, serta jadwal kelas Anda.</p>
                </div>

                <!-- Rekap Kehadiran Pribadi -->
                <section class="presensi-summary-grid">
                    <div class="summary-card st-hadir">
                        <span>Hadir</span>
                        <strong>${hadirPribadi.Hadir}</strong>
                    </div>
                    <div class="summary-card st-sakit">
                        <span>Sakit</span>
                        <strong>${hadirPribadi.Sakit}</strong>
                    </div>
                    <div class="summary-card st-izin">
                        <span>Izin</span>
                        <strong>${hadirPribadi.Izin}</strong>
                    </div>
                    <div class="summary-card st-alpa">
                        <span>Alpa</span>
                        <strong>${hadirPribadi.Alpa}</strong>
                    </div>
                </section>

                <!-- Wadah Asesmen Siswa -->
                <section class="panel-card">
                    <div class="panel-header">
                        <h2>Wadah Asesmen Siswa</h2>
                        <p>Pilih jenis asesmen yang sedang dijadwalkan oleh guru Anda.</p>
                    </div>

                    <div class="menu-grid">
                        <article class="menu-card menu-card-muted" onclick="notifBelumBerfungsi('Asesmen Formatif Siswa')">
                            <div class="menu-card-top">
                                <span class="menu-number">AF</span>
                                <span class="menu-badge badge-dev">Belum Berfungsi</span>
                            </div>
                            <h3>Asesmen Formatif</h3>
                            <p>Latihan pemahaman harian dan umpan balik materi pembelajaran.</p>
                            <div class="menu-card-foot">Buka Asesmen Formatif →</div>
                        </article>

                        <article class="menu-card menu-card-muted" onclick="notifBelumBerfungsi('Asesmen Sumatif Siswa')">
                            <div class="menu-card-top">
                                <span class="menu-number">AS</span>
                                <span class="menu-badge badge-dev">Belum Berfungsi</span>
                            </div>
                            <h3>Asesmen Sumatif</h3>
                            <p>Evaluasi pencapaian tujuan pembelajaran per lingkup materi.</p>
                            <div class="menu-card-foot">Buka Asesmen Sumatif →</div>
                        </article>

                        <article class="menu-card menu-card-muted" onclick="notifBelumBerfungsi('Asesmen Sumatif Akhir Semester')">
                            <div class="menu-card-top">
                                <span class="menu-number">SAS</span>
                                <span class="menu-badge badge-dev">Belum Berfungsi</span>
                            </div>
                            <h3>Sumatif Akhir Semester</h3>
                            <p>Ujian evaluasi menyeluruh capaian pembelajaran akhir semester.</p>
                            <div class="menu-card-foot">Buka Asesmen SAS →</div>
                        </article>
                    </div>
                </section>

                <!-- Jurnal 7KAIH Kokurikuler (Otomatis Muncul Jika Ada Program G7KAIH) -->
                ${typeof buatSectionJurnal7KaihSiswa === 'function' ? buatSectionJurnal7KaihSiswa(siswaAktif) : ''}
                <!-- Jadwal Pelajaran Kelas -->
                <section class="panel-card">
                    <div class="panel-header">
                    ${typeof buatSectionNilaiKokurikulerPortalSiswa === 'function' ? buatSectionNilaiKokurikulerPortalSiswa(siswaAktif) : ''}
                    ${typeof buatSectionEkskulPortalSiswa === 'function' ? buatSectionEkskulPortalSiswa(siswaAktif) : ''}
                        <h2>Jadwal Pelajaran Kelas</h2>
                        <p>Jadwal mata pelajaran terbaru yang disusun oleh guru kelas Anda.</p>
                    </div>
                    <div class="table-responsive">
                        <table class="data-table">
                            <thead>
                                <tr>
                                    <th style="width: 130px;">Hari</th>
                                    <th style="width: 170px;">Waktu</th>
                                    <th>Mata Pelajaran</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${jadwalRowsHTML}
                            </tbody>
                        </table>
                    </div>
                </section>

                <!-- Jadwal Ekstrakurikuler -->
                <section class="panel-card">
                    <div class="panel-header">
                        <h2>Jadwal Ekstrakurikuler</h2>
                        <p>Daftar kegiatan pengembangan diri dan jadwal pelaksanaannya.</p>
                    </div>
                    ${ekskulRowsHTML}
                </section>
            </main>
        </div>
    `;
}